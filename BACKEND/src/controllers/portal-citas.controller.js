/**
 * Portal del paciente (spec 008 · HU-67, HU-68, HU-69). El paciente se toma SIEMPRE de la identidad
 * del token (RNF-PRI-03), nunca del cuerpo de la petición.
 */

const citaService = require('../services/cita.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};

/** GET /pacientes/me/citas (HU-67) */
async function misCitas(req, res) {
    const { data, meta } = await citaService.misCitasPaciente(req.usuario, req.query);
    responder(res, data, { meta });
}

/** POST /pacientes/me/citas (HU-68) -> 201 */
async function solicitar(req, res) {
    responder(res, await citaService.solicitar(req.usuario, cuerpo(req)), { status: 201 });
}

/** PUT /pacientes/me/citas/:id (HU-69) */
async function reprogramar(req, res) {
    responder(res, await citaService.reprogramar(req.usuario, leerId(req.params.id), cuerpo(req)));
}

/** PATCH /pacientes/me/citas/:id/cancelacion (HU-69) */
async function cancelar(req, res) {
    responder(res, await citaService.cancelar(req.usuario, leerId(req.params.id), cuerpo(req)));
}

module.exports = { misCitas, solicitar, reprogramar, cancelar };
