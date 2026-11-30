/**
 * Servicio de Consentimientos informados (spec 009-historia-clinica · HU-77).
 * Reglas:
 *  FR-017 Por tratamiento, con versión del texto, persona que acepta (paciente o acudiente), fecha y hora del
 *         SERVIDOR y documento firmado escaneado opcional (un ARCHIVO_CLINICO de la misma historia).
 *  RN-19 / FR-018 La evolución de un tratamiento que requiere consentimiento exige uno registrado
 *         (lo verifica evolucion.service).
 * Registra en la spec 007 el verificador de uso `consentimientos` (RN-13).
 */

const consentimientoModel = require('../models/consentimiento.model');
const archivoModel = require('../models/archivo-clinico.model');
const tratamientoService = require('./tratamiento.service');
const historiaService = require('./historia-clinica.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');

const { ACCIONES } = historiaService;
const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

class ConsentimientoService {
    constructor() {
        tratamientoService.usos.registrar('consentimientos', (idTratamiento) => consentimientoModel.usosDeTratamiento(idTratamiento));
    }

    /** POST /historias-clinicas/:id/consentimientos (HU-77 esc. 1 · FR-017). */
    async registrar(idHistoria, datos = {}, actor) {
        new Validador()
            .entero('idTratamiento', datos.idTratamiento)
            .texto('textoVersion', datos.textoVersion, { max: 20 })
            .texto('aceptadoPor', datos.aceptadoPor, { min: 3, max: 100 })
            .entero('idArchivo', datos.idArchivo, { obligatorio: false })
            .validar();

        await historiaService.acceder(idHistoria, actor);
        const tratamiento = await tratamientoService.obtenerPorId(Number(datos.idTratamiento));
        const idArchivo = texto(datos.idArchivo) ? Number(datos.idArchivo) : null;
        if (idArchivo) {
            const archivo = await archivoModel.buscarPorId(idArchivo);
            if (!archivo) throw new ErrorNegocio(404, 'ARCHIVO_NO_EXISTE', 'Archivo clínico no encontrado');
            if (archivo.idHistoria !== idHistoria) throw new ErrorNegocio(409, 'ARCHIVO_DE_OTRA_HISTORIA', 'El documento no pertenece a esta historia clínica');
        }
        const id = await consentimientoModel.crear({
            idHistoria, idTratamiento: tratamiento.idTratamiento, textoVersion: texto(datos.textoVersion), aceptadoPor: texto(datos.aceptadoPor),
            idArchivo, idRegistradoPor: actor.idUsuario,
        });
        await historiaService.auditar(actor, ACCIONES.CONSENTIMIENTO, idHistoria, `${tratamiento.nombre}: ${texto(datos.aceptadoPor)}`);
        return consentimientoModel.buscarPorId(id);
    }

    /** GET /historias-clinicas/:id/consentimientos. */
    async listar(idHistoria, actor) {
        await historiaService.acceder(idHistoria, actor);
        await historiaService.auditar(actor, ACCIONES.VER, idHistoria, 'consentimientos');
        return consentimientoModel.deHistoria(idHistoria);
    }
}

module.exports = new ConsentimientoService();
