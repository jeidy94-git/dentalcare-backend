/**
 * Modelo USUARIO (solo SQL). En la spec 001 solo se usa para autenticar (research R-04);
 * la spec 002 lo amplía con el CRUD de usuarios.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 */

const db = require('../config/database');

/** Usuario con su rol y los estados de ambos, o null si no existe. */
async function buscarSesion(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT u.id_usuario, u.email, u.estado, u.id_rol, r.nombre_rol, r.estado AS estado_rol
           FROM USUARIO u
           JOIN ROL r ON r.id_rol = u.id_rol
          WHERE u.id_usuario = ?`,
        [idUsuario]
    );
    if (filas.length === 0) return null;
    const f = filas[0];
    return {
        idUsuario: f.id_usuario,
        email: f.email,
        estado: f.estado,
        idRol: f.id_rol,
        nombreRol: f.nombre_rol,
        estadoRol: f.estado_rol,
    };
}

module.exports = { buscarSesion };
