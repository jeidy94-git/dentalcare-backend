/** Portal del paciente · Mis pagos (spec 010 · HU-85). La identidad sale del token, nunca del cuerpo. */

const cobroService = require('../services/cobro.service');
const { responder } = require('../utils/respuesta');

/** GET /pacientes/me/cobros (HU-85) */
async function misCobros(req, res) {
    const { data, meta } = await cobroService.misCobros(req.usuario, req.query);
    responder(res, data, { meta });
}

module.exports = { misCobros };
