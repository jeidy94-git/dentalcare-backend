/**
 * Servicio de Usuarios (spec 002-gestion-usuarios · HU-11 a HU-18).
 * Reglas de negocio; el SQL está en models/usuario.model.js y models/rol.model.js.
 *
 * Reglas:
 *  RN-04 Correo, número de documento y celular son únicos; todo usuario tiene un rol.
 *  RN-05 Solo se elimina un usuario inactivo sin acciones pendientes; un inactivo no se edita.
 *  RN-26 Cambiar el rol de un usuario, o crear/editar/inactivar/eliminar una cuenta ADMINISTRADOR,
 *        exige además el permiso roles.editar (403).
 *  RN-27 Siempre queda al menos un administrador activo (409).
 *
 * Las operaciones que dependen del actor reciben `actor` = req.usuario (con su Set de permisos).
 */

const ErrorNegocio = require('../utils/ErrorNegocio');
const usuarioModel = require('../models/usuario.model');

const ROL_ADMINISTRADOR = 'ADMINISTRADOR';
const PERMISO_ADMINISTRACION = 'roles.editar';

class UsuarioService {
    // ------------------------------------------------------------------ consultas

    /** Usuario por id o 404 (HU-14 esc. 2). */
    async obtenerPorId(idUsuario) {
        const usuario = await usuarioModel.buscarPorId(idUsuario);
        if (!usuario) {
            throw new ErrorNegocio(404, 'USUARIO_NO_EXISTE', 'Usuario no encontrado');
        }
        return usuario;
    }

    // ------------------------------------------------------------------ reglas transversales

    esAdministrador(nombreRol) {
        return nombreRol === ROL_ADMINISTRADOR;
    }

    /** RN-26: sin roles.editar -> 403 SIN_PERMISO con el motivo. */
    exigirPermisoAdministracion(actor, motivo) {
        if (!actor || !(actor.permisos instanceof Set) || !actor.permisos.has(PERMISO_ADMINISTRACION)) {
            throw new ErrorNegocio(403, 'SIN_PERMISO', `No tiene permiso para ${motivo}`, {
                requeridos: [PERMISO_ADMINISTRACION],
                motivo,
            });
        }
    }

    /**
     * RN-27: dentro de una transacción, bloquea a los administradores activos y falla si `idUsuario`
     * es el único. Llamar antes de inactivar a un administrador o quitarle ese rol.
     */
    async verificarNoEsUltimoAdministrador(idUsuario, tx) {
        const activos = await usuarioModel.bloquearAdministradoresActivos(tx);
        if (activos.includes(idUsuario) && activos.length <= 1) {
            throw new ErrorNegocio(
                409,
                'ULTIMO_ADMINISTRADOR',
                'Debe quedar al menos un administrador activo; asigne otro antes de continuar'
            );
        }
    }
}

module.exports = new UsuarioService();
module.exports.ROL_ADMINISTRADOR = ROL_ADMINISTRADOR;
