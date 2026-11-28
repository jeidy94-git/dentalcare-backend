/**
 * Servicio de Permisos (spec 001-roles-permisos).
 * Los permisos son un catálogo fijo: aquí solo se consultan.
 * La asignación de permisos a roles está en services/rol.js.
 */

const db = require('../config/database');
const Permiso = require('../models/Permiso');
const ErrorNegocio = require('../utils/ErrorNegocio');

class PermisoService {
    /** Todos los permisos existentes (FR-014). */
    async listar() {
        const filas = await db.ejecutarConsulta('SELECT * FROM PERMISO ORDER BY nombre_permiso');
        return filas.map((fila) => Permiso.fromRow(fila));
    }

    async obtenerPorId(idPermiso) {
        const filas = await db.ejecutarConsulta('SELECT * FROM PERMISO WHERE id_permiso = ?', [idPermiso]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'PERMISO_NO_EXISTE', `No existe el permiso ${idPermiso}`);
        }
        return Permiso.fromRow(filas[0]);
    }

    /** Nombres de los permisos de un rol (lo usa el login para armar el token). */
    async nombresPorRol(idRol) {
        const filas = await db.ejecutarConsulta(
            `SELECT p.nombre_permiso
               FROM ROL_PERMISO rp
               JOIN PERMISO p ON p.id_permiso = rp.id_permiso
              WHERE rp.id_rol = ?`,
            [idRol]
        );
        return filas.map((f) => f.nombre_permiso);
    }
}

module.exports = new PermisoService();
