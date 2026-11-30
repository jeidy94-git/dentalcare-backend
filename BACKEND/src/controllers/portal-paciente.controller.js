/** Portal del paciente · Mis datos (spec 006 · HU-49). La identidad sale del token, nunca del cuerpo. */

const pacienteService = require('../services/paciente.service');
const { responder } = require('../utils/respuesta');

/** GET /pacientes/me (HU-49 esc. 1) */
async function misDatos(req, res) {
    responder(res, await pacienteService.misDatos(req.usuario));
}

/** PUT /pacientes/me (HU-49 esc. 2) */
async function actualizarMisDatos(req, res) {
    responder(res, await pacienteService.actualizarMisDatos(req.usuario, req.body ?? {}, { ip: req.ip }));
}

module.exports = { misDatos, actualizarMisDatos };
