/**
 * Controlador de Tratamientos (spec 007-tratamientos).
 * Recibe la petición, valida los parámetros de ruta y responde con el sobre C3 (constitución II).
 */

const tratamientoService = require('../services/tratamiento.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};

/** GET /tratamientos?page&limit&q&estado&precioMin&precioMax (HU-54, HU-55) */
async function listar(req, res) {
    const { data, meta } = await tratamientoService.listar(req.query);
    responder(res, data, { meta });
}

/** GET /tratamientos/:id (HU-51 esc. 1) */
async function obtener(req, res) {
    responder(res, await tratamientoService.obtenerPorId(leerId(req.params.id)));
}

/** POST /tratamientos (HU-50) -> 201 */
async function crear(req, res) {
    responder(res, await tratamientoService.crear(cuerpo(req)), { status: 201 });
}

/** PUT /tratamientos/:id (HU-51) */
async function actualizar(req, res) {
    responder(res, await tratamientoService.actualizar(leerId(req.params.id), cuerpo(req)));
}

/** PATCH /tratamientos/:id/estado (HU-52) */
async function cambiarEstado(req, res) {
    responder(res, await tratamientoService.cambiarEstado(leerId(req.params.id), cuerpo(req)));
}

/** DELETE /tratamientos/:id (HU-53) -> 200 { eliminado: true } */
async function eliminar(req, res) {
    responder(res, await tratamientoService.eliminar(leerId(req.params.id)));
}

module.exports = { listar, obtener, crear, actualizar, cambiarEstado, eliminar };
