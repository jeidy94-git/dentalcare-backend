/**
 * Modelo ASISTENCIA (solo SQL). Spec 005-horarios-novedades · HU-41.
 * Un registro por especialista y día (UNIQUE). Horas del servidor como texto 'HH:MM'.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `a.id_asistencia, a.id_especialista, DATE_FORMAT(a.fecha, '%Y-%m-%d') AS fecha,
    TIME_FORMAT(a.hora_llegada, '%H:%i') AS hora_llegada, TIME_FORMAT(a.hora_salida, '%H:%i') AS hora_salida,
    a.minutos_retraso, a.observacion, a.id_registrado_por, a.created_at, a.updated_at,
    u.nombre AS especialista_nombre, u.apellido AS especialista_apellido`;

const DESDE = 'FROM ASISTENCIA a JOIN ESPECIALISTA e ON e.id_especialista = a.id_especialista JOIN USUARIO u ON u.id_usuario = e.id_usuario';

function aAsistencia(f) {
    return {
        idAsistencia: f.id_asistencia,
        idEspecialista: f.id_especialista,
        especialista: { idEspecialista: f.id_especialista, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        fecha: f.fecha,
        horaLlegada: f.hora_llegada,
        horaSalida: f.hora_salida,
        minutosRetraso: Number(f.minutos_retraso),
        observacion: f.observacion,
        idRegistradoPor: f.id_registrado_por,
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

function construirFiltro({ idEspecialista, desde, hasta } = {}) {
    const condiciones = ['a.fecha BETWEEN ? AND ?'];
    const parametros = [desde, hasta];
    if (idEspecialista) {
        condiciones.push('a.id_especialista = ?');
        parametros.push(idEspecialista);
    }
    return { where: `WHERE ${condiciones.join(' AND ')}`, parametros };
}

/** filtros: { idEspecialista, desde, hasta, limit, offset } */
async function listar(filtros, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where} ORDER BY a.fecha DESC, u.apellido, u.nombre LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aAsistencia);
}

async function contar(filtros, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE} ${where}`, parametros);
    return Number(total);
}

/** Por especialista en el rango: { idEspecialista -> { fechas: Set, retrasos } } (resumen, FR-016). */
async function agregadoPorEspecialista(filtros, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT a.id_especialista, DATE_FORMAT(a.fecha, '%Y-%m-%d') AS fecha, a.minutos_retraso ${DESDE} ${where}`,
        parametros
    );
    const mapa = new Map();
    for (const f of filas) {
        const actual = mapa.get(f.id_especialista) || { fechas: new Set(), retrasos: 0 };
        actual.fechas.add(f.fecha);
        if (Number(f.minutos_retraso) > 0) actual.retrasos += 1;
        mapa.set(f.id_especialista, actual);
    }
    return mapa;
}

async function buscarPorId(idAsistencia, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE a.id_asistencia = ?`, [idAsistencia]);
    return filas.length ? aAsistencia(filas[0]) : null;
}

async function buscarDelDia(idEspecialista, fecha, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE a.id_especialista = ? AND a.fecha = ?`, [idEspecialista, fecha]);
    return filas.length ? aAsistencia(filas[0]) : null;
}

/** Inserta la llegada. ER_DUP_ENTRY si ya hay registro ese día (el servicio lo traduce a 409). */
async function registrarLlegada(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO ASISTENCIA (id_especialista, fecha, hora_llegada, minutos_retraso, observacion, id_registrado_por)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [d.idEspecialista, d.fecha, d.horaLlegada, d.minutosRetraso, d.observacion, d.idRegistradoPor]
    );
    return r.insertId;
}

/** Registra la salida solo si aún no tiene. 0 = ya tenía salida. */
async function registrarSalida(idAsistencia, horaSalida, observacion, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE ASISTENCIA SET hora_salida = ?, observacion = COALESCE(?, observacion), updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_asistencia = ? AND hora_salida IS NULL`,
        [horaSalida, observacion, idAsistencia]
    );
    return r.affectedRows;
}

/** Hasta 5 registros de un especialista (verificador de uso para la spec 004, HU-30). */
async function deEspecialista(idEspecialista, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        "SELECT id_asistencia, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha FROM ASISTENCIA WHERE id_especialista = ? ORDER BY fecha DESC LIMIT 5",
        [idEspecialista]
    );
    return filas.map((f) => ({ idAsistencia: f.id_asistencia, fecha: f.fecha }));
}

module.exports = {
    listar,
    contar,
    agregadoPorEspecialista,
    buscarPorId,
    buscarDelDia,
    registrarLlegada,
    registrarSalida,
    deEspecialista,
};
