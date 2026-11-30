/**
 * Controlador de Especialistas (spec 004-especialistas).
 * Recibe la petición, valida los parámetros de ruta y responde con el sobre C3 (constitución II).
 */

const especialistaService = require('../services/especialista.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};

/** GET /especialistas?page&limit&q&estado&tipo (HU-25, HU-26) */
async function listar(req, res) {
    const { data, meta } = await especialistaService.listar(req.query);
    responder(res, data, { meta });
}

/** GET /especialistas/me (HU-31) */
async function miInformacion(req, res) {
    responder(res, await especialistaService.miInformacion(req.usuario));
}

/** GET /especialistas/:id (HU-27) */
async function obtener(req, res) {
    responder(res, await especialistaService.detalle(leerId(req.params.id)));
}

/** POST /especialistas (HU-24) -> 201 */
async function crear(req, res) {
    responder(res, await especialistaService.crear(cuerpo(req)), { status: 201 });
}

/** PUT /especialistas/:id (HU-28) */
async function actualizar(req, res) {
    responder(res, await especialistaService.actualizar(leerId(req.params.id), cuerpo(req)));
}

/** PATCH /especialistas/:id/estado (HU-29) */
async function cambiarEstado(req, res) {
    responder(res, await especialistaService.cambiarEstado(leerId(req.params.id), cuerpo(req)));
}

/** DELETE /especialistas/:id (HU-30) -> 200 { eliminado: true } */
async function eliminar(req, res) {
    responder(res, await especialistaService.eliminar(leerId(req.params.id)));
}

module.exports = { listar, miInformacion, obtener, crear, actualizar, cambiarEstado, eliminar };
