/**
 * Modelo ESPECIALISTA (solo SQL). Spec 004-especialistas.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 *
 * Los datos personales y de contacto están en USUARIO (spec 002): se unen aquí para mostrarlos sin N+1.
 * La escritura de USUARIO la hace el servicio con models/usuario.model.js (spec 002), no este modelo.
 * Fechas como texto 'YYYY-MM-DD' para no depender de la zona del proceso.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `e.id_especialista, e.id_usuario, e.tipo, e.especialidad, e.registro_profesional,
    DATE_FORMAT(e.fecha_nacimiento, '%Y-%m-%d') AS fecha_nacimiento, DATE_FORMAT(e.fecha_contrato, '%Y-%m-%d') AS fecha_contrato,
    e.color_agenda, e.estado, e.created_at, e.updated_at,
    u.nombre, u.apellido, u.correo, u.tipo_documento, u.numero_documento, u.celular, u.direccion, u.ciudad,
    u.estado AS estado_usuario`;

const DESDE = 'FROM ESPECIALISTA e JOIN USUARIO u ON u.id_usuario = e.id_usuario';

function aEspecialista(f) {
    return {
        idEspecialista: f.id_especialista,
        idUsuario: f.id_usuario,
        nombre: f.nombre,
        apellido: f.apellido,
        tipoDocumento: f.tipo_documento,
        numeroDocumento: f.numero_documento,
        celular: f.celular,
        correo: f.correo,
        direccion: f.direccion,
        ciudad: f.ciudad,
        fechaNacimiento: f.fecha_nacimiento,
        fechaContrato: f.fecha_contrato,
        tipo: f.tipo,
        especialidad: f.especialidad,
        registroProfesional: f.registro_profesional,
        colorAgenda: f.color_agenda,
        estado: f.estado,
        estadoUsuario: f.estado_usuario,
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

const escaparLike = (texto) => String(texto).replace(/[\\%_]/g, (c) => `\\${c}`);

/** WHERE del listado: q por nombre, apellido o documento; estado y tipo (FR-003, FR-004). */
function construirFiltro({ q, estado, tipo } = {}) {
    const condiciones = [];
    const parametros = [];
    if (q) {
        const patron = `%${escaparLike(q)}%`;
        condiciones.push("(u.nombre LIKE ? OR u.apellido LIKE ? OR CONCAT(u.nombre, ' ', u.apellido) LIKE ? OR u.numero_documento LIKE ?)");
        parametros.push(patron, patron, patron, patron);
    }
    if (estado) {
        condiciones.push('e.estado = ?');
        parametros.push(estado);
    }
    if (tipo) {
        condiciones.push('e.tipo = ?');
        parametros.push(tipo);
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

/** filtros: { q, estado, tipo, limit, offset }. Activos primero (FR-003: diferencia los inactivos). */
async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where}
          ORDER BY e.estado = 'INACTIVO', u.apellido, u.nombre, e.id_especialista LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aEspecialista);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE} ${where}`, parametros);
    return Number(total);
}

async function buscarPorId(idEspecialista, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE e.id_especialista = ?`, [idEspecialista]);
    return filas.length ? aEspecialista(filas[0]) : null;
}

async function buscarPorUsuario(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE e.id_usuario = ?`, [idUsuario]);
    return filas.length ? aEspecialista(filas[0]) : null;
}

/** Inserta el especialista ACTIVO de un usuario ya creado. Devuelve el id. */
async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO ESPECIALISTA (id_usuario, tipo, especialidad, registro_profesional, fecha_nacimiento, fecha_contrato, color_agenda, estado)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVO')`,
        [d.idUsuario, d.tipo, d.especialidad, d.registroProfesional, d.fechaNacimiento, d.fechaContrato, d.colorAgenda]
    );
    return r.insertId;
}

/** Actualiza los datos profesionales solo si la versión no cambió (bloqueo optimista). 0 = desactualizado. */
async function actualizarConVersion(idEspecialista, d, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE ESPECIALISTA
            SET tipo = ?, especialidad = ?, registro_profesional = ?, fecha_nacimiento = ?, fecha_contrato = ?,
                color_agenda = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_especialista = ? AND updated_at = ?`,
        [d.tipo, d.especialidad, d.registroProfesional, d.fechaNacimiento, d.fechaContrato, d.colorAgenda, idEspecialista, updatedAt]
    );
    return r.affectedRows;
}

async function cambiarEstado(idEspecialista, estado, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE ESPECIALISTA SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_especialista = ?',
        [estado, idEspecialista]
    );
    return r.affectedRows;
}

/** Bloquea la fila (FOR UPDATE) para serializar cambios de estado con el agendamiento (RN-07). */
async function bloquear(idEspecialista, ejecutor) {
    await ejecutor.ejecutarConsulta('SELECT id_especialista FROM ESPECIALISTA WHERE id_especialista = ? FOR UPDATE', [idEspecialista]);
}

/** Total de citas del especialista en cualquier estado (HU-30: con citas no se elimina; la FK lo exige). */
async function contarCitas(idEspecialista, ejecutor = db) {
    const [{ total }] = await ejecutor.ejecutarConsulta('SELECT COUNT(*) AS total FROM CITA WHERE id_especialista = ?', [idEspecialista]);
    return Number(total);
}

/** Horario semanal (HU-27, HU-31). Columnas del contrato de la spec 005. */
async function horarioSemanal(idEspecialista, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT id_horario, dia_semana, TIME_FORMAT(hora_inicio, '%H:%i') AS hora_inicio, TIME_FORMAT(hora_fin, '%H:%i') AS hora_fin,
                consultorio, estado
           FROM HORARIO WHERE id_especialista = ? ORDER BY dia_semana, hora_inicio`,
        [idEspecialista]
    );
    return filas.map((f) => ({
        idHorario: f.id_horario, diaSemana: f.dia_semana, horaInicio: f.hora_inicio, horaFin: f.hora_fin,
        consultorio: f.consultorio, estado: f.estado,
    }));
}

/**
 * Elimina el especialista con su configuración de agenda (HORARIO y NOVEDAD, sin historia clínica ni citas).
 * El servicio ya verificó RN-07; la cuenta de USUARIO la borra el servicio en la misma transacción.
 */
async function eliminar(idEspecialista, ejecutor = db) {
    await ejecutor.ejecutarConsulta('DELETE FROM NOVEDAD WHERE id_especialista = ?', [idEspecialista]);
    await ejecutor.ejecutarConsulta('DELETE FROM HORARIO WHERE id_especialista = ?', [idEspecialista]);
    const r = await ejecutor.ejecutarConsulta('DELETE FROM ESPECIALISTA WHERE id_especialista = ?', [idEspecialista]);
    return r.affectedRows;
}

module.exports = {
    listar,
    contar,
    buscarPorId,
    buscarPorUsuario,
    crear,
    actualizarConVersion,
    cambiarEstado,
    bloquear,
    contarCitas,
    horarioSemanal,
    eliminar,
};
