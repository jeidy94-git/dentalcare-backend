/**
 * Controlador de Insumos (spec 011-insumos · HU-89, HU-90).
 * Recibe la petición, valida los parámetros de ruta y responde con el sobre C3 (constitución II).
 */

const insumoService = require('../services/insumo.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};

/** GET /insumos?q&estado&bajoMinimo&page&limit (HU-89 esc. 2) */
async function listar(req, res) {
    const { data, meta } = await insumoService.listar(req.query, req.usuario);
    responder(res, data, { meta });
}

/** GET /insumos/:id */
async function obtener(req, res) {
    responder(res, await insumoService.obtener(leerId(req.params.id), req.usuario));
}

/** POST /insumos (HU-89 esc. 1) -> 201 */
async function crear(req, res) {
    responder(res, await insumoService.crear(cuerpo(req)), { status: 201 });
}

/** PUT /insumos/:id (FR-001) */
async function actualizar(req, res) {
    responder(res, await insumoService.actualizar(leerId(req.params.id), cuerpo(req)));
}

/** PATCH /insumos/:id/estado (FR-001) */
async function cambiarEstado(req, res) {
    responder(res, await insumoService.cambiarEstado(leerId(req.params.id), cuerpo(req)));
}

/** POST /insumos/:id/movimientos (HU-90) -> 201 { movimiento, insumo } */
async function registrarMovimiento(req, res) {
    responder(res, await insumoService.registrarMovimiento(leerId(req.params.id), cuerpo(req), req.usuario), { status: 201 });
}

/** GET /insumos/:id/movimientos?tipo&desde&hasta&page&limit (HU-90) */
async function listarMovimientos(req, res) {
    const { data, meta } = await insumoService.listarMovimientos(leerId(req.params.id), req.query);
    responder(res, data, { meta });
}

module.exports = { listar, obtener, crear, actualizar, cambiarEstado, registrarMovimiento, listarMovimientos };
