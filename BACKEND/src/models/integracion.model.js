/**
 * SQL de las tablas MÍNIMAS de otras specs (spec 008 · research R-01).
 * SOLO lo usan las implementaciones por defecto de los puertos (src/integraciones/).
 * Solo lee las columnas del contrato de integración (specs/008-citas/contracts/integracion-004-005-006.md).
 */

const db = require('../config/database');

// ------------------------------------------------------------------ 004 · ESPECIALISTA

function aEspecialista(f) {
    return { idEspecialista: f.id_especialista, idUsuario: f.id_usuario, nombre: f.nombre, apellido: f.apellido, estado: f.estado };
}

async function especialistaPorId(idEspecialista, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT e.id_especialista, e.id_usuario, e.estado, u.nombre, u.apellido
           FROM ESPECIALISTA e JOIN USUARIO u ON u.id_usuario = e.id_usuario
          WHERE e.id_especialista = ?`,
        [idEspecialista]
    );
    return filas.length ? aEspecialista(filas[0]) : null;
}

async function especialistaIdPorUsuario(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT id_especialista FROM ESPECIALISTA WHERE id_usuario = ?', [idUsuario]);
    return filas.length ? filas[0].id_especialista : null;
}

async function especialistasActivos(ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT e.id_especialista, e.id_usuario, e.estado, u.nombre, u.apellido
           FROM ESPECIALISTA e JOIN USUARIO u ON u.id_usuario = e.id_usuario
          WHERE e.estado = 'ACTIVO' ORDER BY u.apellido, u.nombre`
    );
    return filas.map(aEspecialista);
}

// ------------------------------------------------------------------ 005 · HORARIO y NOVEDAD

/** Franjas ACTIVAS de un día de la semana (1 = lunes). */
async function franjasHorario(idEspecialista, diaSemana, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT TIME_FORMAT(hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(hora_fin, '%H:%i') AS hora_fin
           FROM HORARIO WHERE id_especialista = ? AND dia_semana = ? AND estado = 'ACTIVO'
          ORDER BY hora_inicio`,
        [idEspecialista, diaSemana]
    );
    return filas.map((f) => ({ horaInicio: f.hora_inicio, horaFin: f.hora_fin }));
}

/** Novedad VIGENTE de esa fecha, o null. */
async function novedadVigente(idEspecialista, fecha, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT TIME_FORMAT(hora_entrada, '%H:%i') AS hora_entrada, TIME_FORMAT(hora_salida, '%H:%i') AS hora_salida
           FROM NOVEDAD WHERE id_especialista = ? AND fecha = ? AND estado = 'VIGENTE'
          ORDER BY id_novedad DESC LIMIT 1`,
        [idEspecialista, fecha]
    );
    return filas.length ? { horaEntrada: filas[0].hora_entrada, horaSalida: filas[0].hora_salida } : null;
}

// ------------------------------------------------------------------ 006 · PACIENTE

// tipoDocumento y celular: ampliación aditiva de la spec 010 (PDF y HU-88; contrato 010 §2).
const COLUMNAS_PACIENTE = `p.id_paciente, p.id_usuario, p.estado, u.nombre, u.apellido, u.tipo_documento,
    u.numero_documento, u.correo, u.celular`;

function aPaciente(f) {
    return {
        idPaciente: f.id_paciente, idUsuario: f.id_usuario, nombre: f.nombre, apellido: f.apellido,
        tipoDocumento: f.tipo_documento, numeroDocumento: f.numero_documento, correo: f.correo,
        celular: f.celular, estado: f.estado,
    };
}

async function pacientePorId(idPaciente, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_PACIENTE} FROM PACIENTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario WHERE p.id_paciente = ?`,
        [idPaciente]
    );
    return filas.length ? aPaciente(filas[0]) : null;
}

/** Varios pacientes en UNA consulta: Map<idPaciente, paciente> (spec 010 · SC-003). */
async function pacientesPorIds(ids, ejecutor = db) {
    const mapa = new Map();
    const unicos = [...new Set(ids)];
    if (!unicos.length) return mapa;
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_PACIENTE} FROM PACIENTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario WHERE p.id_paciente IN (?)`,
        [unicos]
    );
    for (const f of filas) mapa.set(f.id_paciente, aPaciente(f));
    return mapa;
}

async function pacienteIdPorUsuario(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT id_paciente FROM PACIENTE WHERE id_usuario = ?', [idUsuario]);
    return filas.length ? filas[0].id_paciente : null;
}

module.exports = {
    especialistaPorId,
    especialistaIdPorUsuario,
    especialistasActivos,
    franjasHorario,
    novedadVigente,
    pacientePorId,
    pacientesPorIds,
    pacienteIdPorUsuario,
};
