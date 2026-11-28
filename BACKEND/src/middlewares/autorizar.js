/**
 * Autorización por permisos 'modulo.accion' (constitución III · RNF-SEG-04 · SC-002).
 * Política de denegación por defecto: cada endpoint declara el permiso que exige.
 *
 *   router.post('/', autorizar('roles.crear'), controlador.crear);
 *
 * Requiere que `autenticar` se haya ejecutado antes (req.usuario.permisos es un Set).
 * Con varios permisos, se exigen TODOS.
 */

const ErrorNegocio = require('../utils/ErrorNegocio');

function autorizar(...requeridos) {
    if (requeridos.length === 0) {
        throw new Error('autorizar() necesita al menos un permiso');
    }

    return function verificarPermisos(req, res, next) {
        if (!req.usuario || !(req.usuario.permisos instanceof Set)) {
            throw new ErrorNegocio(401, 'TOKEN_REQUERIDO', 'Debe iniciar sesión para usar este recurso');
        }
        const faltantes = requeridos.filter((permiso) => !req.usuario.permisos.has(permiso));
        if (faltantes.length > 0) {
            throw new ErrorNegocio(403, 'SIN_PERMISO', 'No tiene permiso para realizar esta acción', {
                requeridos: faltantes,
            });
        }
        next();
    };
}

module.exports = autorizar;
