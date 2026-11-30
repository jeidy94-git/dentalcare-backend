/** Controlador de Cartera: pagos pendientes y recordatorios (spec 010 · HU-88). */

const carteraService = require('../services/cartera.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

/** GET /cuotas?estado&venceHasta&page&limit (HU-88 esc. 1) */
async function pendientes(req, res) {
    const { data, meta } = await carteraService.pendientes(req.query);
    responder(res, data, { meta });
}

/** POST /cuotas/:id/recordatorio (HU-88 esc. 3) -> 201 */
async function recordar(req, res) {
    responder(res, await carteraService.recordar(leerId(req.params.id), req.usuario), { status: 201 });
}

module.exports = { pendientes, recordar };
