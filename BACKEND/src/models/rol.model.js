/**
 * Modelo ROL (solo SQL). Spec 001-roles-permisos.
 * Incluye las consultas sobre USUARIO que dependen del rol (conteo e inactivación, RN-03).
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = 'r.id_rol, r.nombre_rol, r.descripcion, r.es_base, r.estado, r.created_at, r.updated_at';

/** Fila de MySQL (snake_case) -> objeto de la API (camelCase). */
function aRol(fila) {
    return {
        idRol: fila.id_rol,
        nombreRol: fila.nombre_rol,
        descripcion: fila.descripcion,
        esBase: Boolean(fila.es_base),
        estado: fila.estado,
        createdAt: isoBogota(fila.created_at),
        updatedAt: isoBogota(fila.updated_at),
    };
}

/** Escapa los comodines de LIKE para que «%» y «_» se busquen literalmente. */
function escaparLike(texto) {
    return String(texto).replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** WHERE para los filtros del listado: { q, estado } (FR-006, FR-008). */
function construirFiltro({ q, estado } = {}) {
    const condiciones = [];
    const parametros = [];
    if (q !== undefined && q !== null && String(q).trim() !== '') {
        condiciones.push('r.nombre_rol LIKE ?');
        parametros.push(`%${escaparLike(String(q).trim())}%`);
    }
    if (estado) {
        condiciones.push('r.estado = ?');
        parametros.push(estado);
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

/** Página de roles con su total de usuarios. filtros: { q, estado, limit, offset }. */
async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS},
                (SELECT COUNT(*) FROM USUARIO u WHERE u.id_rol = r.id_rol) AS total_usuarios
           FROM ROL r
           ${where}
          ORDER BY r.nombre_rol
          LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map((f) => ({ ...aRol(f), totalUsuarios: Number(f.total_usuarios) }));
}

/** Total de roles que cumplen los filtros (para meta.total). */
async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total FROM ROL r ${where}`, parametros);
    return Number(total);
}

async function buscarPorId(idRol, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} FROM ROL r WHERE r.id_rol = ?`, [idRol]);
    return filas.length ? aRol(filas[0]) : null;
}

/** Rol con ese nombre (sin distinguir mayúsculas por la colación _ci), excluyendo un id. */
async function buscarPorNombre(nombreRol, excluirId = 0, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} FROM ROL r WHERE r.nombre_rol = ? AND r.id_rol <> ?`,
        [nombreRol, excluirId]
    );
    return filas.length ? aRol(filas[0]) : null;
}

/** Id de un rol por su nombre, o null. */
async function idPorNombre(nombreRol, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT id_rol FROM ROL WHERE nombre_rol = ?', [nombreRol]);
    return filas.length ? filas[0].id_rol : null;
}

/** Inserta un rol no base. Devuelve el id nuevo. */
async function crear({ nombreRol, descripcion, estado }, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'INSERT INTO ROL (nombre_rol, descripcion, es_base, estado) VALUES (?, ?, 0, ?)',
        [nombreRol, descripcion, estado]
    );
    return r.insertId;
}

/**
 * Actualiza nombre y descripción solo si la versión no cambió (bloqueo optimista, FR-004).
 * Devuelve affectedRows: 0 significa que otro usuario modificó el rol.
 * @param {Date} updatedAt versión que el cliente leyó al abrir el formulario
 */
async function actualizarConVersion(idRol, { nombreRol, descripcion }, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE ROL
            SET nombre_rol = ?, descripcion = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_rol = ? AND updated_at = ?`,
        [nombreRol, descripcion, idRol, updatedAt]
    );
    return r.affectedRows;
}

/**
 * Cambia la versión del rol (cuando solo cambian sus permisos, ON UPDATE no se dispara).
 * Con updatedAt aplica el bloqueo optimista. Devuelve affectedRows.
 */
async function tocar(idRol, updatedAt = null, ejecutor = db) {
    const r = updatedAt
        ? await ejecutor.ejecutarConsulta(
              'UPDATE ROL SET updated_at = CURRENT_TIMESTAMP(3) WHERE id_rol = ? AND updated_at = ?',
              [idRol, updatedAt]
          )
        : await ejecutor.ejecutarConsulta('UPDATE ROL SET updated_at = CURRENT_TIMESTAMP(3) WHERE id_rol = ?', [idRol]);
    return r.affectedRows;
}

async function cambiarEstado(idRol, estado, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE ROL SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_rol = ?',
        [estado, idRol]
    );
    return r.affectedRows;
}

/** Borra el rol (ROL_PERMISO se borra en cascada). */
async function eliminar(idRol, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM ROL WHERE id_rol = ?', [idRol]);
    return r.affectedRows;
}

/** Usuarios del rol: { total, activos } (FR-010, FR-013). */
async function contarUsuarios(idRol, ejecutor = db) {
    const [fila] = await ejecutor.ejecutarConsulta(
        `SELECT COUNT(*) AS total, COALESCE(SUM(estado = 'ACTIVO'), 0) AS activos
           FROM USUARIO WHERE id_rol = ?`,
        [idRol]
    );
    return { total: Number(fila.total), activos: Number(fila.activos) };
}

/** Usuarios asociados al rol (FR-007). */
async function listarUsuarios(idRol, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT id_usuario, nombre, apellido, correo, estado FROM USUARIO WHERE id_rol = ? ORDER BY correo',
        [idRol]
    );
    return filas.map((f) => ({
        idUsuario: f.id_usuario,
        nombre: f.nombre,
        apellido: f.apellido,
        correo: f.correo,
        estado: f.estado,
    }));
}

/** Inactiva los usuarios activos del rol (RN-03). Devuelve cuántos se inactivaron. */
async function inactivarUsuarios(idRol, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        "UPDATE USUARIO SET estado = 'INACTIVO' WHERE id_rol = ? AND estado = 'ACTIVO'",
        [idRol]
    );
    return r.affectedRows;
}

module.exports = {
    listar,
    contar,
    buscarPorId,
    buscarPorNombre,
    idPorNombre,
    crear,
    actualizarConVersion,
    tocar,
    cambiarEstado,
    eliminar,
    contarUsuarios,
    listarUsuarios,
    inactivarUsuarios,
};
