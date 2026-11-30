/**
 * Modelo ARCHIVO_CLINICO (solo SQL). Spec 009-historia-clinica · HU-74.
 * Solo metadatos: el contenido vive en disco fuera de la carpeta pública (RNF-PRI-04).
 * `ruta_privada` es relativa a ARCHIVOS_CLINICOS_DIR y nunca sale por la API.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `a.id_archivo, a.id_historia, a.tipo, a.descripcion, a.nombre_original, a.mime, a.tamano_bytes, a.ruta_privada,
    DATE_FORMAT(a.fecha, '%Y-%m-%d') AS fecha, a.id_subido_por, a.created_at`;

function aArchivo(f) {
    return {
        idArchivo: f.id_archivo,
        idHistoria: f.id_historia,
        tipo: f.tipo,
        descripcion: f.descripcion,
        nombreOriginal: f.nombre_original,
        mime: f.mime,
        tamanoBytes: Number(f.tamano_bytes),
        rutaPrivada: f.ruta_privada,
        fecha: f.fecha,
        idSubidoPor: f.id_subido_por,
        createdAt: isoBogota(f.created_at),
    };
}

async function buscarPorId(idArchivo, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} FROM ARCHIVO_CLINICO a WHERE a.id_archivo = ?`, [idArchivo]);
    return filas.length ? aArchivo(filas[0]) : null;
}

async function deHistoria(idHistoria, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} FROM ARCHIVO_CLINICO a WHERE a.id_historia = ? ORDER BY a.fecha DESC, a.id_archivo DESC`,
        [idHistoria]
    );
    return filas.map(aArchivo);
}

async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO ARCHIVO_CLINICO (id_historia, tipo, descripcion, nombre_original, mime, tamano_bytes, ruta_privada, fecha, id_subido_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.idHistoria, d.tipo, d.descripcion, d.nombreOriginal, d.mime, d.tamanoBytes, d.rutaPrivada, d.fecha, d.idSubidoPor]
    );
    return r.insertId;
}

module.exports = { buscarPorId, deHistoria, crear };
