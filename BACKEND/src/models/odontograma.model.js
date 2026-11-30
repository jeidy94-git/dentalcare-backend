/**
 * Modelo ODONTOGRAMA_REGISTRO (solo SQL). Spec 009-historia-clinica · HU-73.
 * Un registro nuevo reemplaza al vigente de la misma pieza y superficie (vigente = 0) y el anterior
 * queda en el historial (RN-18). No hay DELETE.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `o.id_registro, o.id_historia, o.pieza, o.superficie, o.hallazgo, o.fecha, o.id_especialista, o.vigente,
    u.nombre AS especialista_nombre, u.apellido AS especialista_apellido`;

const DESDE = 'FROM ODONTOGRAMA_REGISTRO o JOIN ESPECIALISTA e ON e.id_especialista = o.id_especialista JOIN USUARIO u ON u.id_usuario = e.id_usuario';

function aRegistro(f) {
    return {
        idRegistro: f.id_registro,
        pieza: Number(f.pieza),
        superficie: f.superficie,
        hallazgo: f.hallazgo,
        fecha: isoBogota(f.fecha),
        especialista: { idEspecialista: f.id_especialista, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        vigente: Boolean(f.vigente),
    };
}

/** Registros vigentes de la historia (estado actual del odontograma). */
async function vigentes(idHistoria, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} WHERE o.id_historia = ? AND o.vigente = 1 ORDER BY o.pieza, o.superficie`,
        [idHistoria]
    );
    return filas.map(aRegistro);
}

/** Historial completo de una pieza, del más reciente al más antiguo. */
async function historialDePieza(idHistoria, pieza, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} WHERE o.id_historia = ? AND o.pieza = ? ORDER BY o.fecha DESC, o.id_registro DESC`,
        [idHistoria, pieza]
    );
    return filas.map(aRegistro);
}

/** Deja sin vigencia el registro actual de esa pieza y superficie. */
async function retirarVigente(idHistoria, pieza, superficie, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE ODONTOGRAMA_REGISTRO SET vigente = 0 WHERE id_historia = ? AND pieza = ? AND superficie = ? AND vigente = 1',
        [idHistoria, pieza, superficie]
    );
    return r.affectedRows;
}

async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'INSERT INTO ODONTOGRAMA_REGISTRO (id_historia, pieza, superficie, hallazgo, id_especialista, vigente) VALUES (?, ?, ?, ?, ?, 1)',
        [d.idHistoria, d.pieza, d.superficie, d.hallazgo, d.idEspecialista]
    );
    return r.insertId;
}

async function buscarPorIds(ids, ejecutor = db) {
    if (!ids.length) return [];
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE o.id_registro IN (?) ORDER BY o.id_registro`, [ids]);
    return filas.map(aRegistro);
}

module.exports = { vigentes, historialDePieza, retirarVigente, crear, buscarPorIds };
