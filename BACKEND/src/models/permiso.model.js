/**
 * Modelo PERMISO y ROL_PERMISO (solo SQL). Spec 001-roles-permisos.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion(),
 * para que el servicio componga varias operaciones en una sola transacción.
 */

const db = require('../config/database');

/** Fila de MySQL (snake_case) -> objeto de la API (camelCase). */
function aPermiso(fila) {
    return {
        idPermiso: fila.id_permiso,
        modulo: fila.modulo,
        accion: fila.accion,
        nombre: fila.nombre,
        descripcion: fila.descripcion,
    };
}

// ORDER BY accion ordena por la posición del ENUM: ver, crear, editar, cambiar_estado, eliminar, anular.
const ORDEN = 'ORDER BY p.modulo, p.accion';

/** Catálogo completo (FR-014). */
async function listarCatalogo(ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT p.id_permiso, p.modulo, p.accion, p.nombre, p.descripcion FROM PERMISO p ${ORDEN}`
    );
    return filas.map(aPermiso);
}

/** Permisos cuyos ids están en la lista (para validar que existan). */
async function buscarPorIds(ids, ejecutor = db) {
    if (!ids.length) return [];
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT p.id_permiso, p.modulo, p.accion, p.nombre, p.descripcion FROM PERMISO p WHERE p.id_permiso IN (?) ${ORDEN}`,
        [ids]
    );
    return filas.map(aPermiso);
}

/** Permisos asignados a un rol (FR-018). */
async function listarPorRol(idRol, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT p.id_permiso, p.modulo, p.accion, p.nombre, p.descripcion
           FROM ROL_PERMISO rp
           JOIN PERMISO p ON p.id_permiso = rp.id_permiso
          WHERE rp.id_rol = ?
          ${ORDEN}`,
        [idRol]
    );
    return filas.map(aPermiso);
}

/** Solo los nombres 'modulo.accion' de un rol: los usa `autenticar` en cada petición (FR-016). */
async function nombresPorRol(idRol, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT p.nombre
           FROM ROL_PERMISO rp
           JOIN PERMISO p ON p.id_permiso = rp.id_permiso
          WHERE rp.id_rol = ?`,
        [idRol]
    );
    return filas.map((f) => f.nombre);
}

/** Reemplaza el conjunto completo de permisos del rol. Usar dentro de una transacción. */
async function reemplazarDeRol(idRol, idsPermiso, ejecutor = db) {
    await ejecutor.ejecutarConsulta('DELETE FROM ROL_PERMISO WHERE id_rol = ?', [idRol]);
    if (idsPermiso.length) {
        await ejecutor.ejecutarConsulta('INSERT INTO ROL_PERMISO (id_rol, id_permiso) VALUES ?', [
            idsPermiso.map((idPermiso) => [idRol, idPermiso]),
        ]);
    }
}

/** Quita un permiso del rol. Devuelve cuántas filas se borraron (0 si no estaba asignado). */
async function quitarDeRol(idRol, idPermiso, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM ROL_PERMISO WHERE id_rol = ? AND id_permiso = ?', [
        idRol,
        idPermiso,
    ]);
    return r.affectedRows;
}

/** Cuántos permisos tiene el rol (RN-02). */
async function contarDeRol(idRol, ejecutor = db) {
    const [{ total }] = await ejecutor.ejecutarConsulta('SELECT COUNT(*) AS total FROM ROL_PERMISO WHERE id_rol = ?', [
        idRol,
    ]);
    return Number(total);
}

module.exports = {
    listarCatalogo,
    buscarPorIds,
    listarPorRol,
    nombresPorRol,
    reemplazarDeRol,
    quitarDeRol,
    contarDeRol,
};
