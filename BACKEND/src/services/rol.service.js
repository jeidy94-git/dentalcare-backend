/**
 * Servicio de Roles (spec 001-roles-permisos · HU-01 a HU-10).
 * Contiene las reglas de negocio; el SQL está en models/rol.model.js y models/permiso.model.js.
 *
 * Reglas:
 *  RN-01 Los roles base (ADMINISTRADOR, RECEPCIONISTA, ESPECIALISTA, PACIENTE) no se eliminan ni se inactivan.
 *  RN-02 Todo rol tiene al menos un permiso y su nombre es único.
 *  RN-03 Al inactivar un rol se inactivan sus usuarios; no se elimina un rol con usuarios.
 *  RN-04 El rol ADMINISTRADOR conserva siempre los permisos roles.*.
 *
 * Esqueleto de la fase 2 (T017). Cada historia agrega aquí sus operaciones (tasks.md, fases 3 y 4).
 */

const rolModel = require('../models/rol.model');
const ErrorNegocio = require('../utils/ErrorNegocio');

const ROLES_BASE = ['ADMINISTRADOR', 'RECEPCIONISTA', 'ESPECIALISTA', 'PACIENTE'];

class RolService {
    /** Rol por id o 404 «Rol no encontrado» (HU-04 esc. 2). */
    async obtenerPorId(idRol) {
        const rol = await rolModel.buscarPorId(idRol);
        if (!rol) {
            throw new ErrorNegocio(404, 'ROL_NO_EXISTE', 'Rol no encontrado');
        }
        return rol;
    }

    /** Id de un rol base por su nombre (lo usan usuarios, especialistas y el registro de pacientes). */
    async idPorNombre(nombreRol) {
        const idRol = await rolModel.idPorNombre(nombreRol);
        if (!idRol) {
            throw new ErrorNegocio(500, 'ROL_BASE_FALTANTE', `No existe el rol ${nombreRol} en la base de datos`);
        }
        return idRol;
    }
}

module.exports = new RolService();
module.exports.ROLES_BASE = ROLES_BASE;
