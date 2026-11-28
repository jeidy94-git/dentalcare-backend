/**
 * Modelo CITA y CITA_TRATAMIENTO (solo SQL). Spec 008-citas.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 *
 * Para mostrar nombres sin N+1 (RNF-REN-01), une PACIENTE y ESPECIALISTA SOLO por las columnas del
 * contrato de integración (id_paciente, id_especialista, id_usuario) y toma los nombres de USUARIO (spec 002).
 * Fechas y horas salen como texto ('YYYY-MM-DD', 'HH:MM') para no depender de la zona del proceso.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `c.id_cita, c.id_paciente, c.id_especialista, DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha,
    TIME_FORMAT(c.hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(c.hora_fin, '%H:%i') AS hora_fin,
    c.descripcion, c.estado, c.motivo_cancelacion, c.origen, c.recordatorio_enviado, c.recordatorio_intentos,
    c.created_at, c.updated_at,
    up.nombre AS paciente_nombre, up.apellido AS paciente_apellido, up.numero_documento AS paciente_documento,
    ue.nombre AS especialista_nombre, ue.apellido AS especialista_apellido`;

const DESDE = `FROM CITA c
    JOIN PACIENTE p ON p.id_paciente = c.id_paciente JOIN USUARIO up ON up.id_usuario = p.id_usuario
    JOIN ESPECIALISTA e ON e.id_especialista = c.id_especialista JOIN USUARIO ue ON ue.id_usuario = e.id_usuario`;

function aCita(f) {
    return {
        idCita: f.id_cita,
        idPaciente: f.id_paciente,
        idEspecialista: f.id_especialista,
        fecha: f.fecha,
        horaInicio: f.hora_inicio,
        horaFin: f.hora_fin,
        paciente: { idPaciente: f.id_paciente, nombre: f.paciente_nombre, apellido: f.paciente_apellido, numeroDocumento: f.paciente_documento },
        especialista: { idEspecialista: f.id_especialista, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        descripcion: f.descripcion,
        estado: f.estado,
        motivoCancelacion: f.motivo_cancelacion,
        origen: f.origen,
        recordatorioEnviado: Boolean(f.recordatorio_enviado),
        recordatorioIntentos: Number(f.recordatorio_intentos),
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

const escaparLike = (texto) => String(texto).replace(/[\\%_]/g, (c) => `\\${c}`);

/** WHERE del listado y la búsqueda (FR-005, FR-008) con el alcance por identidad ya resuelto. */
function construirFiltro(f = {}) {
    const condiciones = [];
    const parametros = [];
    const agregar = (sql, ...valores) => {
        condiciones.push(sql);
        parametros.push(...valores);
    };
    if (f.idPaciente) agregar('c.id_paciente = ?', f.idPaciente);
    if (f.idEspecialista) agregar('c.id_especialista = ?', f.idEspecialista);
    if (f.fecha) agregar('c.fecha = ?', f.fecha);
    if (f.desde) agregar('c.fecha >= ?', f.desde);
    if (f.hasta) agregar('c.fecha <= ?', f.hasta);
    if (f.estado) agregar('c.estado = ?', f.estado);
    if (f.q) {
        const p = `%${escaparLike(f.q)}%`;
        agregar(
            `(CONCAT(up.nombre, ' ', up.apellido) LIKE ? OR up.numero_documento LIKE ?
              OR CONCAT(ue.nombre, ' ', ue.apellido) LIKE ? OR c.descripcion LIKE ?)`,
            p, p, p, p
        );
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where} ORDER BY c.fecha, c.hora_inicio, c.id_cita LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aCita);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE} ${where}`, parametros);
    return Number(total);
}

async function buscarPorId(idCita, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE c.id_cita = ?`, [idCita]);
    return filas.length ? aCita(filas[0]) : null;
}

/** Tratamientos de varias citas en UNA consulta: Map<idCita, [{ idTratamiento, nombre, precio, duracionMin }]>. */
async function tratamientosDe(idsCita, ejecutor = db) {
    const mapa = new Map(idsCita.map((id) => [id, []]));
    if (!idsCita.length) return mapa;
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ct.id_cita, ct.id_tratamiento, t.nombre, ct.precio, t.duracion_min
           FROM CITA_TRATAMIENTO ct JOIN TRATAMIENTO t ON t.id_tratamiento = ct.id_tratamiento
          WHERE ct.id_cita IN (?) ORDER BY t.nombre`,
        [idsCita]
    );
    for (const f of filas) {
        mapa.get(f.id_cita).push({
            idTratamiento: f.id_tratamiento, nombre: f.nombre, precio: Number(f.precio), duracionMin: Number(f.duracion_min),
        });
    }
    return mapa;
}

/** Citas PENDIENTES que se cruzan con [inicio, fin) del especialista o del paciente (RN-14, FR-002). */
async function cruces({ idEspecialista, idPaciente, fecha, horaInicio, horaFin, excluirId = 0 }, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT id_cita, id_especialista, id_paciente FROM CITA
          WHERE fecha = ? AND estado = 'PENDIENTE' AND id_cita <> ?
            AND hora_inicio < ? AND hora_fin > ?
            AND (id_especialista = ? OR id_paciente = ?)`,
        [fecha, excluirId, horaFin, horaInicio, idEspecialista, idPaciente]
    );
    return {
        especialista: filas.filter((f) => f.id_especialista === idEspecialista).map((f) => f.id_cita),
        paciente: filas.filter((f) => f.id_paciente === idPaciente).map((f) => f.id_cita),
    };
}

/** Intervalos ocupados (citas PENDIENTES) de un especialista en una fecha (disponibilidad, FR-020). */
async function ocupadosDelDia(idEspecialista, fecha, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT TIME_FORMAT(hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(hora_fin, '%H:%i') AS hora_fin
           FROM CITA WHERE id_especialista = ? AND fecha = ? AND estado = 'PENDIENTE' ORDER BY hora_inicio`,
        [idEspecialista, fecha]
    );
    return filas.map((f) => ({ horaInicio: f.hora_inicio, horaFin: f.hora_fin }));
}

/** Serializa agendamientos del mismo especialista y paciente (R-06). Siempre en este orden. */
async function bloquearEspecialista(idEspecialista, ejecutor) {
    await ejecutor.ejecutarConsulta('SELECT id_especialista FROM ESPECIALISTA WHERE id_especialista = ? FOR UPDATE', [idEspecialista]);
}
async function bloquearPaciente(idPaciente, ejecutor) {
    await ejecutor.ejecutarConsulta('SELECT id_paciente FROM PACIENTE WHERE id_paciente = ? FOR UPDATE', [idPaciente]);
}

/** Serializa los cambios de tratamientos de una misma cita (HU-64: nunca quedar sin tratamientos). */
async function bloquearCita(idCita, ejecutor) {
    await ejecutor.ejecutarConsulta('SELECT id_cita FROM CITA WHERE id_cita = ? FOR UPDATE', [idCita]);
}

async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO CITA (id_paciente, id_especialista, fecha, hora_inicio, hora_fin, descripcion, estado, origen)
         VALUES (?, ?, ?, ?, ?, ?, 'PENDIENTE', ?)`,
        [d.idPaciente, d.idEspecialista, d.fecha, d.horaInicio, d.horaFin, d.descripcion, d.origen]
    );
    return r.insertId;
}

/** Bloqueo optimista (FR-009). Devuelve affectedRows (0 = desactualizado). Reprogramar reinicia el recordatorio. */
async function actualizarConVersion(idCita, d, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE CITA SET fecha = ?, hora_inicio = ?, hora_fin = ?, descripcion = ?,
                recordatorio_enviado = 0, recordatorio_intentos = 0, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_cita = ? AND updated_at = ?`,
        [d.fecha, d.horaInicio, d.horaFin, d.descripcion, idCita, updatedAt]
    );
    return r.affectedRows;
}

/** [{ idTratamiento, precio }] */
async function agregarTratamientos(idCita, items, ejecutor = db) {
    if (!items.length) return;
    await ejecutor.ejecutarConsulta('INSERT INTO CITA_TRATAMIENTO (id_cita, id_tratamiento, precio) VALUES ?', [
        items.map((t) => [idCita, t.idTratamiento, t.precio]),
    ]);
}

async function reemplazarTratamientos(idCita, items, ejecutor = db) {
    await ejecutor.ejecutarConsulta('DELETE FROM CITA_TRATAMIENTO WHERE id_cita = ?', [idCita]);
    await agregarTratamientos(idCita, items, ejecutor);
}

async function quitarTratamiento(idCita, idTratamiento, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM CITA_TRATAMIENTO WHERE id_cita = ? AND id_tratamiento = ?', [idCita, idTratamiento]);
    return r.affectedRows;
}

async function contarTratamientos(idCita, ejecutor = db) {
    const [{ total }] = await ejecutor.ejecutarConsulta('SELECT COUNT(*) AS total FROM CITA_TRATAMIENTO WHERE id_cita = ?', [idCita]);
    return Number(total);
}

/** Solo cambia citas PENDIENTES (la condición evita carreras). Devuelve affectedRows. */
async function cambiarEstado(idCita, estado, motivo, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE CITA SET estado = ?, motivo_cancelacion = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_cita = ? AND estado = 'PENDIENTE'`,
        [estado, motivo, idCita]
    );
    return r.affectedRows;
}

async function eliminar(idCita, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM CITA WHERE id_cita = ?', [idCita]);
    return r.affectedRows;
}

// ------------------------------------------------------------------ recordatorios (HU-70)

/** Citas PENDIENTES que empiezan en (desde, hasta], sin recordatorio y con menos de 3 intentos. */
async function pendientesDeRecordatorio(desde, hasta, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS}, up.correo AS paciente_correo ${DESDE}
          WHERE c.estado = 'PENDIENTE' AND c.recordatorio_enviado = 0 AND c.recordatorio_intentos < 3
            AND TIMESTAMP(c.fecha, c.hora_inicio) > ? AND TIMESTAMP(c.fecha, c.hora_inicio) <= ?
          ORDER BY c.fecha, c.hora_inicio`,
        [desde, hasta]
    );
    return filas.map((f) => ({ ...aCita(f), correoPaciente: f.paciente_correo }));
}

async function marcarRecordatorio(idCita, { enviado, intentos }, ejecutor = db) {
    await ejecutor.ejecutarConsulta(
        'UPDATE CITA SET recordatorio_enviado = ?, recordatorio_intentos = ? WHERE id_cita = ?',
        [enviado ? 1 : 0, intentos, idCita]
    );
}

// ------------------------------------------------------------------ verificadores para otras specs

/** Citas que usan un tratamiento (RN-13 de la spec 007). */
async function usosDeTratamiento(idTratamiento, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT c.id_cita, DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha, c.estado
           FROM CITA_TRATAMIENTO ct JOIN CITA c ON c.id_cita = ct.id_cita
          WHERE ct.id_tratamiento = ? ORDER BY c.fecha DESC LIMIT 100`,
        [idTratamiento]
    );
    return filas.map((f) => ({ idCita: f.id_cita, fecha: f.fecha, estado: f.estado }));
}

/** Citas PENDIENTES futuras de un especialista, por id de especialista o de usuario (contrato §3, spec 002 HU-16). */
async function pendientesFuturas({ idEspecialista, idUsuario }, ahoraSql, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE}
          WHERE c.estado = 'PENDIENTE' AND TIMESTAMP(c.fecha, c.hora_inicio) > ?
            AND ${idEspecialista ? 'c.id_especialista = ?' : 'e.id_usuario = ?'}
          ORDER BY c.fecha, c.hora_inicio`,
        [ahoraSql, idEspecialista || idUsuario]
    );
    return filas.map(aCita);
}

module.exports = {
    listar,
    contar,
    buscarPorId,
    tratamientosDe,
    cruces,
    ocupadosDelDia,
    bloquearEspecialista,
    bloquearPaciente,
    bloquearCita,
    crear,
    actualizarConVersion,
    agregarTratamientos,
    reemplazarTratamientos,
    quitarTratamiento,
    contarTratamientos,
    cambiarEstado,
    eliminar,
    pendientesDeRecordatorio,
    marcarRecordatorio,
    usosDeTratamiento,
    pendientesFuturas,
};
