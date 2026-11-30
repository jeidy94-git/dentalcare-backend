/**
 * Servicio de Archivos clínicos (spec 009-historia-clinica · HU-74).
 * Reglas:
 *  FR-010 JPG, PNG o PDF de hasta 10 MB con tipo, descripción y fecha. Se verifica la FIRMA del contenido
 *         (bytes iniciales), no solo el Content-Type, para que un ejecutable renombrado no pase (422).
 *  FR-011 / RNF-PRI-04 Se guardan FUERA de la carpeta pública (ARCHIVOS_CLINICOS_DIR, por defecto
 *         BACKEND/almacenamiento/archivos-clinicos, ignorada por Git) con nombre aleatorio y permisos 0600, y
 *         solo se sirven por la API al especialista tratante o al Administrador (403 a los demás).
 * Carga sin dependencias nuevas: la ruta usa express.raw (research R-06).
 */

const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');
const archivoModel = require('../models/archivo-clinico.model');
const historiaService = require('./historia-clinica.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, limpio } = require('../utils/validacion');
const { ahoraBogota } = require('../utils/fechas');

const { ACCIONES } = historiaService;
const TIPOS = ['PERIAPICAL', 'PANORAMICA', 'BITE_WING', 'FOTO', 'OTRO'];
const MAX_BYTES = 10 * 1024 * 1024; // FR-010
const FORMATOS = Object.freeze({
    'image/jpeg': { extension: 'jpg', firma: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
    'image/png': { extension: 'png', firma: (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
    'application/pdf': { extension: 'pdf', firma: (b) => b.length > 5 && b.subarray(0, 5).toString('latin1') === '%PDF-' },
});

const directorio = () => path.resolve(process.env.ARCHIVOS_CLINICOS_DIR || path.join(__dirname, '..', '..', 'almacenamiento', 'archivos-clinicos'));
const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

/** Ruta absoluta dentro del directorio privado (defensa ante recorridos de ruta). */
function rutaAbsoluta(relativa) {
    const base = directorio();
    const absoluta = path.resolve(base, relativa);
    if (!absoluta.startsWith(base + path.sep)) throw new ErrorNegocio(404, 'ARCHIVO_NO_DISPONIBLE', 'El archivo no está disponible');
    return absoluta;
}

class ArchivoClinicoService {
    constructor() {
        this.ahora = () => new Date();
    }

    /**
     * POST /historias-clinicas/:id/archivos?tipo&descripcion&nombre (HU-74 esc. 1, 2).
     * contenido: Buffer del cuerpo; mime: Content-Type de la petición.
     */
    async subir(idHistoria, { contenido, mime, tipo, descripcion, nombre } = {}, actor) {
        const v = new Validador()
            .enLista('tipo', tipo, TIPOS)
            .texto('descripcion', descripcion, { obligatorio: false, max: 200 })
            .texto('nombre', nombre, { obligatorio: false, max: 150 });
        const tipoMime = texto(mime).split(';')[0].toLowerCase();
        const formato = FORMATOS[tipoMime];
        if (!formato) v.agregar('archivo', 'Formato no permitido: use JPG, PNG o PDF');
        else if (!Buffer.isBuffer(contenido) || contenido.length === 0) v.agregar('archivo', 'Adjunte el archivo en el cuerpo de la petición');
        else if (contenido.length > MAX_BYTES) v.agregar('archivo', 'El archivo supera 10 MB');
        else if (!formato.firma(contenido)) v.agregar('archivo', 'El contenido no corresponde al formato indicado');
        v.validar();

        await historiaService.acceder(idHistoria, actor);
        const rutaPrivada = `${idHistoria}/${randomUUID()}.${formato.extension}`;
        const absoluta = rutaAbsoluta(rutaPrivada);
        await fs.mkdir(path.dirname(absoluta), { recursive: true, mode: 0o700 });
        await fs.writeFile(absoluta, contenido, { flag: 'wx', mode: 0o600 });

        let idArchivo;
        try {
            idArchivo = await archivoModel.crear({
                idHistoria, tipo: texto(tipo).toUpperCase(), descripcion: limpio(descripcion), nombreOriginal: limpio(nombre),
                mime: tipoMime, tamanoBytes: contenido.length, rutaPrivada, fecha: ahoraBogota(this.ahora()).fecha, idSubidoPor: actor.idUsuario,
            });
        } catch (error) {
            await fs.unlink(absoluta).catch(() => {});
            throw error;
        }
        await historiaService.auditar(actor, ACCIONES.ADJUNTAR, idHistoria, `archivo ${idArchivo}`);
        return historiaService.publicoArchivo(await archivoModel.buscarPorId(idArchivo));
    }

    /** GET /historias-clinicas/:id/archivos: metadatos (sin la ruta interna). */
    async listar(idHistoria, actor) {
        await historiaService.acceder(idHistoria, actor);
        await historiaService.auditar(actor, ACCIONES.VER, idHistoria, 'archivos');
        return (await archivoModel.deHistoria(idHistoria)).map(historiaService.publicoArchivo);
    }

    /** GET /archivos-clinicos/:id (HU-74 esc. 3): { contenido, mime, nombre } solo para usuarios autorizados. */
    async descargar(idArchivo, actor) {
        const archivo = await this.obtener(idArchivo);
        await historiaService.acceder(archivo.idHistoria, actor);
        let contenido;
        try {
            contenido = await fs.readFile(rutaAbsoluta(archivo.rutaPrivada));
        } catch (error) {
            if (error instanceof ErrorNegocio) throw error;
            throw new ErrorNegocio(404, 'ARCHIVO_NO_DISPONIBLE', 'El archivo no está disponible en el almacenamiento');
        }
        await historiaService.auditar(actor, ACCIONES.DESCARGAR, archivo.idHistoria, `archivo ${idArchivo}`);
        const nombre = archivo.nombreOriginal || `archivo-clinico-${idArchivo}.${FORMATOS[archivo.mime].extension}`;
        return { contenido, mime: archivo.mime, nombre };
    }

    async obtener(idArchivo) {
        const archivo = await archivoModel.buscarPorId(idArchivo);
        if (!archivo) throw new ErrorNegocio(404, 'ARCHIVO_NO_EXISTE', 'Archivo clínico no encontrado');
        return archivo;
    }
}

module.exports = new ArchivoClinicoService();
module.exports.MAX_BYTES = MAX_BYTES;
module.exports.TIPOS = TIPOS;
module.exports.directorio = directorio;
