/**
 * Modelo HORARIO (solo SQL). Spec 005-horarios-novedades.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 * Horas como texto 'HH:MM'. El nombre del especialista sale de USUARIO (spec 002).
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `h.id_horario, h.id_especialista, h.dia_semana, TIME_FORMAT(h.hora_inicio, '%H:%i') AS hora_inicio,
    TIME_FORMAT(h.hora_fin, '%H:%i') AS hora_fin, h.consultorio, h.estado, h.created_at, h.updated_at,
    u.nombre AS especialista_nombre, u.apellido AS especialista_apellido`;

const DESDE = 'FROM HORARIO h JOIN ESPECIALISTA e ON e.id_especialista = h.id_especialista JOIN USUARIO u ON u.id_usuario = e.id_usuario';

function aHorario(f) {
    return {
        idHorario: f.id_horario,
        idEspecialista: f.id_especialista,
        especialista: { idEspecialista: f.id_especialista, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        diaSemana: Number(f.dia_semana),
        horaInicio: f.hora_inicio,
        horaFin: f.hora_fin,
        consultorio: f.consultorio,
        estado: f.estado,
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

function construirFiltro({ idEspecialista, diaSemana, estado } = {}) {
    const condiciones = [];
    const parametros = [];
    if (idEspecialista) {
        condiciones.push('h.id_especialista = ?');
        parametros.push(idEspecialista);
    }
    if (diaSemana) {
        condiciones.push('h.dia_semana = ?');
        parametros.push(diaSemana);
    }
    if (estado) {
        condiciones.push('h.estado = ?');
        parametros.push(estado);
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

/** filtros: { idEspecialista, diaSemana, estado, limit, offset } (FR-003). */
async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where}
          ORDER BY u.apellido, u.nombre, h.id_especialista, h.dia_semana, h.hora_inicio LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aHorario);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE} ${where}`, parametros);
    return Number(total);
}

async function buscarPorId(idHorario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE h.id_horario = ?`, [idHorario]);
    return filas.length ? aHorario(filas[0]) : null;
}

/** Franjas ACTIVAS de un especialista en un día de la semana, opcionalmente sin una (RN-08). */
async function activasDelDia(idEspecialista, diaSemana, excluirId = 0, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE}
          WHERE h.id_especialista = ? AND h.dia_semana = ? AND h.estado = 'ACTIVO' AND h.id_horario <> ?
          ORDER BY h.hora_inicio`,
        [idEspecialista, diaSemana, excluirId]
    );
    return filas.map(aHorario);
}

/** Todas las franjas ACTIVAS de un especialista (resumen de asistencia). */
async function activasDeEspecialista(idEspecialista, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} WHERE h.id_especialista = ? AND h.estado = 'ACTIVO' ORDER BY h.dia_semana, h.hora_inicio`,
        [idEspecialista]
    );
    return filas.map(aHorario);
}

/** Bloquea la fila del especialista (FOR UPDATE): serializa el control de superposición (RN-08). */
async function bloquearEspecialista(idEspecialista, ejecutor) {
    await ejecutor.ejecutarConsulta('SELECT id_especialista FROM ESPECIALISTA WHERE id_especialista = ? FOR UPDATE', [idEspecialista]);
}

async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        "INSERT INTO HORARIO (id_especialista, dia_semana, hora_inicio, hora_fin, consultorio, estado) VALUES (?, ?, ?, ?, ?, 'ACTIVO')",
        [d.idEspecialista, d.diaSemana, d.horaInicio, d.horaFin, d.consultorio]
    );
    return r.insertId;
}

/** 0 = la versión cambió (bloqueo optimista). */
async function actualizarConVersion(idHorario, d, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE HORARIO SET dia_semana = ?, hora_inicio = ?, hora_fin = ?, consultorio = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_horario = ? AND updated_at = ?`,
        [d.diaSemana, d.horaInicio, d.horaFin, d.consultorio, idHorario, updatedAt]
    );
    return r.affectedRows;
}

async function cambiarEstado(idHorario, estado, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE HORARIO SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_horario = ?',
        [estado, idHorario]
    );
    return r.affectedRows;
}

module.exports = {
    listar,
    contar,
    buscarPorId,
    activasDelDia,
    activasDeEspecialista,
    bloquearEspecialista,
    crear,
    actualizarConVersion,
    cambiarEstado,
};
