/**
 * Consultas de gestión de pacientes (solo SQL). Spec 006-pacientes.
 *
 * Regla de inmutabilidad (research R-02): la identidad del paciente sigue en USUARIO (002) y su estado en
 * PACIENTE (003). Este modelo LEE esas tablas junto con las satélites de la 006 y escribe solo:
 *   - los datos de identidad del paciente en USUARIO (HU-46, HU-49),
 *   - PACIENTE.estado (HU-47),
 *   - el borrado del paciente sin registros (HU-48).
 * No modifica ni reemplaza los modelos de las specs 002 y 003.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const escaparLike = (texto) => String(texto).replace(/[\\%_]/g, (c) => `\\${c}`);

const COLUMNAS = `p.id_paciente, p.id_usuario, p.estado, p.autoriza_datos_sensibles, p.fecha_autorizacion,
    p.created_at,
    GREATEST(p.updated_at, u.updated_at, COALESCE(f.updated_at, p.updated_at), COALESCE(a.updated_at, p.updated_at)) AS updated_at,
    u.nombre, u.apellido, u.tipo_documento, u.numero_documento, u.correo, u.celular, u.direccion, u.ciudad,
    r.nombre_rol,
    DATE_FORMAT(f.fecha_nacimiento, '%Y-%m-%d') AS fecha_nacimiento, f.sexo, f.eps, f.contacto_emergencia,
    f.telefono_emergencia, f.id_paciente AS ficha_id,
    a.id_paciente AS acudiente_id, a.nombre AS acudiente_nombre, a.tipo_documento AS acudiente_tipo_documento,
    a.numero_documento AS acudiente_documento, a.parentesco AS acudiente_parentesco, a.celular AS acudiente_celular`;

const DESDE = `FROM PACIENTE p
    JOIN USUARIO u ON u.id_usuario = p.id_usuario
    JOIN ROL r ON r.id_rol = u.id_rol
    LEFT JOIN PACIENTE_FICHA f ON f.id_paciente = p.id_paciente
    LEFT JOIN PACIENTE_ACUDIENTE a ON a.id_paciente = p.id_paciente`;

/** Fila de BD -> objeto base (el servicio agrega edad, menorDeEdad y acciones). */
function aPaciente(f) {
    return {
        idPaciente: f.id_paciente,
        idUsuario: f.id_usuario,
        nombreRol: f.nombre_rol,
        nombre: f.nombre,
        apellido: f.apellido,
        tipoDocumento: f.tipo_documento,
        numeroDocumento: f.numero_documento,
        correo: f.correo,
        celular: f.celular,
        direccion: f.direccion,
        ciudad: f.ciudad,
        fechaNacimiento: f.fecha_nacimiento ?? null,
        sexo: f.sexo ?? null,
        eps: f.eps ?? null,
        contactoEmergencia: f.contacto_emergencia ?? null,
        telefonoEmergencia: f.telefono_emergencia ?? null,
        acudiente: f.acudiente_id
            ? {
                nombre: f.acudiente_nombre,
                tipoDocumento: f.acudiente_tipo_documento,
                numeroDocumento: f.acudiente_documento,
                parentesco: f.acudiente_parentesco,
                celular: f.acudiente_celular,
            }
            : null,
        autorizaDatosSensibles: Boolean(f.autoriza_datos_sensibles),
        fechaAutorizacion: isoBogota(f.fecha_autorizacion),
        estado: f.estado,
        fichaCompleta: Boolean(f.ficha_id),
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

/**
 * WHERE del listado (research R-11): q en nombre completo, documento y celular; si q trae dígitos,
 * también se buscan solo sus dígitos («1.036.555» -> «1036555»). estado exacto.
 */
function construirFiltro({ q, estado } = {}) {
    const condiciones = [];
    const parametros = [];
    if (q) {
        const patron = `%${escaparLike(q)}%`;
        const alternativas = ["CONCAT(u.nombre, ' ', u.apellido) LIKE ?", 'u.numero_documento LIKE ?', 'u.celular LIKE ?'];
        parametros.push(patron, patron, patron);
        const digitos = String(q).replace(/\D/g, '');
        if (digitos && digitos !== String(q).trim()) {
            alternativas.push('u.numero_documento LIKE ?', 'u.celular LIKE ?');
            parametros.push(`%${digitos}%`, `%${digitos}%`);
        }
        condiciones.push(`(${alternativas.join(' OR ')})`);
    }
    if (estado) {
        condiciones.push('p.estado = ?');
        parametros.push(estado);
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

async function listar({ q, estado, limit, offset }, ejecutor = db) {
    const { where, parametros } = construirFiltro({ q, estado });
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where} ORDER BY u.apellido, u.nombre, p.id_paciente LIMIT ? OFFSET ?`,
        [...parametros, limit, offset]
    );
    return filas.map(aPaciente);
}

async function contar({ q, estado } = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro({ q, estado });
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT COUNT(*) AS total FROM PACIENTE p JOIN USUARIO u ON u.id_usuario = p.id_usuario ${where}`,
        parametros
    );
    return Number(filas[0].total);
}

async function buscarPorId(idPaciente, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE p.id_paciente = ?`, [idPaciente]);
    return filas.length ? aPaciente(filas[0]) : null;
}

/** Bloquea la fila del paciente (FOR UPDATE) dentro de una transacción. Devuelve true si existe. */
async function bloquear(idPaciente, ejecutor) {
    const filas = await ejecutor.ejecutarConsulta('SELECT id_paciente FROM PACIENTE WHERE id_paciente = ? FOR UPDATE', [idPaciente]);
    return filas.length > 0;
}

/** Identidad del paciente en USUARIO (HU-46). El rol, el estado y la contraseña no se tocan. */
async function actualizarIdentidad(idUsuario, d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE USUARIO
            SET nombre = ?, apellido = ?, correo = ?, tipo_documento = ?, numero_documento = ?, celular = ?,
                direccion = ?, ciudad = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_usuario = ?`,
        [d.nombre, d.apellido, d.correo, d.tipoDocumento, d.numeroDocumento, d.celular, d.direccion, d.ciudad, idUsuario]
    );
    return r.affectedRows;
}

/** Datos de contacto que el paciente edita en su portal (HU-49, research R-08). */
async function actualizarContacto(idUsuario, d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE USUARIO SET celular = ?, direccion = ?, ciudad = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_usuario = ?`,
        [d.celular, d.direccion, d.ciudad, idUsuario]
    );
    return r.affectedRows;
}

/** HU-47: solo PACIENTE.estado (la cuenta en USUARIO conserva su estado, research R-09). */
async function cambiarEstado(idPaciente, estado, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE PACIENTE SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_paciente = ?',
        [estado, idPaciente]
    );
    return r.affectedRows;
}

/** HU-48: borra PACIENTE (las satélites caen por CASCADE). Devuelve affectedRows. */
async function eliminar(idPaciente, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM PACIENTE WHERE id_paciente = ?', [idPaciente]);
    return r.affectedRows;
}

/** HU-48: borra la cuenta del paciente (TOKEN_RECUPERACION cae por CASCADE; la bitácora queda con SET NULL). */
async function eliminarCuenta(idUsuario, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM USUARIO WHERE id_usuario = ?', [idUsuario]);
    return r.affectedRows;
}

module.exports = {
    listar,
    contar,
    buscarPorId,
    bloquear,
    actualizarIdentidad,
    actualizarContacto,
    cambiarEstado,
    eliminar,
    eliminarCuenta,
};
