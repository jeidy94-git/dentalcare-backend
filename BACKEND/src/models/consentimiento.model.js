/**
 * Modelo CONSENTIMIENTO (solo SQL). Spec 009-historia-clinica · HU-77.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `c.id_consentimiento, c.id_historia, c.id_tratamiento, t.nombre AS tratamiento_nombre, c.texto_version,
    c.aceptado_por, c.fecha_hora, c.id_archivo, c.id_registrado_por`;

const DESDE = 'FROM CONSENTIMIENTO c JOIN TRATAMIENTO t ON t.id_tratamiento = c.id_tratamiento';

function aConsentimiento(f) {
    return {
        idConsentimiento: f.id_consentimiento,
        idHistoria: f.id_historia,
        tratamiento: { idTratamiento: f.id_tratamiento, nombre: f.tratamiento_nombre },
        textoVersion: f.texto_version,
        aceptadoPor: f.aceptado_por,
        fechaHora: isoBogota(f.fecha_hora),
        idArchivo: f.id_archivo,
        archivoUrl: f.id_archivo ? `/api/v1/archivos-clinicos/${f.id_archivo}` : null,
        idRegistradoPor: f.id_registrado_por,
    };
}

async function buscarPorId(idConsentimiento, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE c.id_consentimiento = ?`, [idConsentimiento]);
    return filas.length ? aConsentimiento(filas[0]) : null;
}

async function deHistoria(idHistoria, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE c.id_historia = ? ORDER BY c.fecha_hora, c.id_consentimiento`, [idHistoria]);
    return filas.map(aConsentimiento);
}

/** Ids de tratamiento (de la lista) que ya tienen consentimiento aceptado en la historia (RN-19). */
async function tratamientosConConsentimiento(idHistoria, idsTratamiento, ejecutor = db) {
    const unicos = [...new Set(idsTratamiento)];
    if (!unicos.length) return new Set();
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT DISTINCT id_tratamiento FROM CONSENTIMIENTO WHERE id_historia = ? AND id_tratamiento IN (?)',
        [idHistoria, unicos]
    );
    return new Set(filas.map((f) => f.id_tratamiento));
}

async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO CONSENTIMIENTO (id_historia, id_tratamiento, texto_version, aceptado_por, id_archivo, id_registrado_por)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [d.idHistoria, d.idTratamiento, d.textoVersion, d.aceptadoPor, d.idArchivo, d.idRegistradoPor]
    );
    return r.insertId;
}

/** Usos de un tratamiento en consentimientos (verificador de la spec 007, RN-13). */
async function usosDeTratamiento(idTratamiento, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT id_consentimiento FROM CONSENTIMIENTO WHERE id_tratamiento = ? ORDER BY id_consentimiento LIMIT 20',
        [idTratamiento]
    );
    return filas.map((f) => ({ idConsentimiento: f.id_consentimiento }));
}

module.exports = { buscarPorId, deHistoria, tratamientosConConsentimiento, crear, usosDeTratamiento };
