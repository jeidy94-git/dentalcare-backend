/**
 * Controlador de Pacientes (spec 006-pacientes · HU-42 a HU-48).
 * Recibe la petición, valida los parámetros de ruta y responde con el sobre C3 (constitución II).
 */

const pacienteService = require('../services/paciente.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};
const contexto = (req) => ({ ip: req.ip });

/** GET /pacientes?page&limit&q&estado (HU-43, HU-44) */
async function listar(req, res) {
    const { data, meta } = await pacienteService.listar(req.query);
    responder(res, data, { meta });
}

/** GET /pacientes/:id (HU-45) */
async function obtener(req, res) {
    responder(res, await pacienteService.obtener(leerId(req.params.id), req.usuario));
}

/** POST /pacientes (HU-42) -> 201 */
async function crear(req, res) {
    responder(res, await pacienteService.crear(cuerpo(req), req.usuario, contexto(req)), { status: 201 });
}

/** PUT /pacientes/:id (HU-46) */
async function actualizar(req, res) {
    responder(res, await pacienteService.actualizar(leerId(req.params.id), cuerpo(req), req.usuario, contexto(req)));
}

/** PATCH /pacientes/:id/estado (HU-47) */
async function cambiarEstado(req, res) {
    responder(res, await pacienteService.cambiarEstado(leerId(req.params.id), cuerpo(req), req.usuario, contexto(req)));
}

/** DELETE /pacientes/:id (HU-48) -> 200 { eliminado: true } */
async function eliminar(req, res) {
    responder(res, await pacienteService.eliminar(leerId(req.params.id), req.usuario, contexto(req)));
}

module.exports = { listar, obtener, crear, actualizar, cambiarEstado, eliminar };
