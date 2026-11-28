/** Controlador de Reportes. Spec 002 · HU-19. */

const reporteService = require('../services/reporte.service');
const { responder } = require('../utils/respuesta');

/** GET /reportes/usuarios?rol&estado&formato=json|csv */
async function usuarios(req, res) {
    responder(res, await reporteService.usuarios(req.query));
}

module.exports = { usuarios };
