/**
 * Modelo EVOLUCION (solo SQL). Spec 009-historia-clinica · HU-72.
 * Solo INSERT y SELECT: una evolución guardada no se modifica ni se elimina (RN-18, RNF-SAF-02).
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `ev.id_evolucion, ev.id_historia, ev.id_cita, ev.id_especialista, ev.fecha_hora, ev.motivo_consulta,
    ev.diagnostico, ev.codigo_cie10, ev.procedimiento, ev.observaciones, ev.es_aclaracion_de,
    u.nombre AS especialista_nombre, u.apellido AS especialista_apellido`;

const DESDE = 'FROM EVOLUCION ev JOIN ESPECIALISTA e ON e.id_especialista = ev.id_especialista JOIN USUARIO u ON u.id_usuario = e.id_usuario';

function aEvolucion(f) {
    return {
        idEvolucion: f.id_evolucion,
        idHistoria: f.id_historia,
        idCita: f.id_cita,
        especialista: { idEspecialista: f.id_especialista, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        fechaHora: isoBogota(f.fecha_hora),
        motivoConsulta: f.motivo_consulta,
        diagnostico: f.diagnostico,
        codigoCie10: f.codigo_cie10,
        procedimiento: f.procedimiento,
        observaciones: f.observaciones,
        esAclaracionDe: f.es_aclaracion_de,
    };
}

async function buscarPorId(idEvolucion, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE ev.id_evolucion = ?`, [idEvolucion]);
    return filas.length ? aEvolucion(filas[0]) : null;
}

/** Todas las de la historia en orden cronológico (FR-012). */
async function deHistoria(idHistoria, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} WHERE ev.id_historia = ? ORDER BY ev.fecha_hora, ev.id_evolucion`,
        [idHistoria]
    );
    return filas.map(aEvolucion);
}

/** Evolución principal (no aclaración) ya registrada para la cita, o null. */
async function principalDeCita(idCita, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} WHERE ev.id_cita = ? AND ev.es_aclaracion_de IS NULL LIMIT 1`,
        [idCita]
    );
    return filas.length ? aEvolucion(filas[0]) : null;
}

/** Inserta con la hora del servidor (DEFAULT CURRENT_TIMESTAMP(3)). Devuelve el id. */
async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO EVOLUCION (id_historia, id_cita, id_especialista, motivo_consulta, diagnostico, codigo_cie10, procedimiento,
                                observaciones, es_aclaracion_de)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.idHistoria, d.idCita, d.idEspecialista, d.motivoConsulta, d.diagnostico, d.codigoCie10, d.procedimiento, d.observaciones, d.esAclaracionDe]
    );
    return r.insertId;
}

/** Tratamientos de una cita (CITA_TRATAMIENTO, columnas del contrato de la 008) para RN-19. */
async function tratamientosDeCita(idCita, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT id_tratamiento FROM CITA_TRATAMIENTO WHERE id_cita = ?', [idCita]);
    return filas.map((f) => f.id_tratamiento);
}

module.exports = { buscarPorId, deHistoria, principalDeCita, crear, tratamientosDeCita };
