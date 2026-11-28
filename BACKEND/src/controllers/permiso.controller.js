/** Controlador de Permisos (spec 001-roles-permisos · HU-08). */

const permisoService = require('../services/permiso.service');
const { responder } = require('../utils/respuesta');

/** GET /permisos: catálogo agrupado por módulo, sin paginar (plan, Complexity Tracking). */
async function listar(req, res) {
    const { grupos, total } = await permisoService.listarCatalogo();
    responder(res, grupos, { meta: { total } });
}

module.exports = { listar };
