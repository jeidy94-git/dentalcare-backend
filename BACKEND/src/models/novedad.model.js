/**
 * Modelo NOVEDAD (solo SQL). Spec 005-horarios-novedades.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 * «Activa» = PENDIENTE o VIGENTE: es la que gobierna la agenda de esa fecha (research R-02).
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const ACTIVAS = "('PENDIENTE', 'VIGENTE')";

const COLUMNAS = `n.id_novedad, n.id_especialista, DATE_FORMAT(n.fecha, '%Y-%m-%d') AS fecha,
    TIME_FORMAT(n.hora_entrada, '%H:%i') AS hora_entrada, TIME_FORMAT(n.hora_salida, '%H:%i') AS hora_salida,
    n.motivo, n.estado, n.created_at, n.updated_at, u.nombre AS especialista_nombre, u.apellido AS especialista_apellido`;

const DESDE = 'FROM NOVEDAD n JOIN ESPECIALISTA e ON e.id_especialista = n.id_especialista JOIN USUARIO u ON u.id_usuario = e.id_usuario';

function aNovedad(f) {
    return {
        idNovedad: f.id_novedad,
        idEspecialista: f.id_especialista,
        especialista: { idEspecialista: f.id_especialista, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        fecha: f.fecha,
        horaEntrada: f.hora_entrada,
        horaSalida: f.hora_salida,
        motivo: f.motivo,
        estado: f.estado,
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

function construirFiltro({ idEspecialista, desde, hasta, estado } = {}) {
    const condiciones = [];
    const parametros = [];
    const agregar = (sql, valor) => {
        condiciones.push(sql);
        parametros.push(valor);
    };
    if (idEspecialista) agregar('n.id_especialista = ?', idEspecialista);
    if (desde) agregar('n.fecha >= ?', desde);
    if (hasta) agregar('n.fecha <= ?', hasta);
    if (estado) agregar('n.estado = ?', estado);
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

/** filtros: { idEspecialista, desde, hasta, estado, limit, offset }. Activas primero, luego por fecha (FR-008). */
async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where}
          ORDER BY n.estado NOT IN ${ACTIVAS}, n.fecha DESC, n.id_novedad DESC LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aNovedad);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE} ${where}`, parametros);
    return Number(total);
}

async function buscarPorId(idNovedad, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE n.id_novedad = ?`, [idNovedad]);
    return filas.length ? aNovedad(filas[0]) : null;
}

/** Novedad activa (PENDIENTE o VIGENTE) del especialista en esa fecha, o null. La más reciente gana. */
async function activaDelDia(idEspecialista, fecha, excluirId = 0, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE}
          WHERE n.id_especialista = ? AND n.fecha = ? AND n.estado IN ${ACTIVAS} AND n.id_novedad <> ?
          ORDER BY n.id_novedad DESC LIMIT 1`,
        [idEspecialista, fecha, excluirId]
    );
    return filas.length ? aNovedad(filas[0]) : null;
}

/** Fechas (de la lista) en las que el especialista tiene una novedad activa: Set de 'YYYY-MM-DD'. */
async function fechasConNovedadActiva(idEspecialista, fechas, ejecutor = db) {
    const unicas = [...new Set(fechas)];
    if (!unicas.length) return new Set();
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT DISTINCT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha FROM NOVEDAD
          WHERE id_especialista = ? AND estado IN ${ACTIVAS} AND fecha IN (?)`,
        [idEspecialista, unicas]
    );
    return new Set(filas.map((f) => f.fecha));
}

async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        "INSERT INTO NOVEDAD (id_especialista, fecha, hora_entrada, hora_salida, motivo, estado) VALUES (?, ?, ?, ?, ?, 'PENDIENTE')",
        [d.idEspecialista, d.fecha, d.horaEntrada, d.horaSalida, d.motivo]
    );
    return r.insertId;
}

/** Solo si la versión no cambió y sigue activa. 0 = desactualizada o ya no editable. */
async function actualizarConVersion(idNovedad, d, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE NOVEDAD SET id_especialista = ?, fecha = ?, hora_entrada = ?, hora_salida = ?, motivo = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_novedad = ? AND updated_at = ? AND estado IN ${ACTIVAS}`,
        [d.idEspecialista, d.fecha, d.horaEntrada, d.horaSalida, d.motivo, idNovedad, updatedAt]
    );
    return r.affectedRows;
}

/** Cambia el estado solo si sigue en `estadoActual` (evita carreras). */
async function cambiarEstado(idNovedad, estado, estadoActual, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE NOVEDAD SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_novedad = ? AND estado = ?',
        [estado, idNovedad, estadoActual]
    );
    return r.affectedRows;
}

/** Borra solo una PENDIENTE (HU-39). */
async function eliminar(idNovedad, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta("DELETE FROM NOVEDAD WHERE id_novedad = ? AND estado = 'PENDIENTE'", [idNovedad]);
    return r.affectedRows;
}

/** Novedades no canceladas de un especialista en un rango (resumen de asistencia). */
async function noCanceladasEnRango(idEspecialista, desde, hasta, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha FROM NOVEDAD
          WHERE id_especialista = ? AND fecha BETWEEN ? AND ? AND estado <> 'CANCELADA'`,
        [idEspecialista, desde, hasta]
    );
    return new Set(filas.map((f) => f.fecha));
}

module.exports = {
    listar,
    contar,
    buscarPorId,
    activaDelDia,
    fechasConNovedadActiva,
    crear,
    actualizarConVersion,
    cambiarEstado,
    eliminar,
    noCanceladasEnRango,
};
