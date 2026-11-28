/** Controlador de Planes de pago y abonos (spec 010 · HU-86, HU-87). */

const planPagoService = require('../services/plan-pago.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

/** GET /planes-pago/:id (HU-86 esc. 3) */
async function obtener(req, res) {
    responder(res, await planPagoService.obtener(leerId(req.params.id)));
}

/** POST /planes-pago/:id/abonos (HU-87) -> 201 */
async function abonar(req, res) {
    responder(res, await planPagoService.abonar(leerId(req.params.id), req.body ?? {}, req.usuario), { status: 201 });
}

module.exports = { obtener, abonar };
