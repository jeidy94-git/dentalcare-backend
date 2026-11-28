/**
 * Controlador de Usuarios (spec 002-gestion-usuarios).
 * Recibe la petición, valida los parámetros de ruta y responde con el sobre C3: sin SQL ni reglas
 * de negocio (constitución II). Pasa al servicio el actor autenticado (req.usuario) para RN-26.
 */

const usuarioService = require('../services/usuario.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};

/** GET /usuarios?page&limit&q&rol&estado (HU-12, HU-13) */
async function listar(req, res) {
    const { data, meta } = await usuarioService.listar(req.query);
    responder(res, data, { meta });
}

/** GET /usuarios/:id (HU-14) */
async function obtener(req, res) {
    responder(res, await usuarioService.obtenerPorId(leerId(req.params.id)));
}

/** POST /usuarios (HU-11) -> 201 */
async function crear(req, res) {
    responder(res, await usuarioService.crear(cuerpo(req), req.usuario), { status: 201 });
}

/** PUT /usuarios/:id (HU-15) */
async function actualizar(req, res) {
    responder(res, await usuarioService.actualizar(leerId(req.params.id), cuerpo(req), req.usuario));
}

/** PATCH /usuarios/:id/estado (HU-16) */
async function cambiarEstado(req, res) {
    responder(res, await usuarioService.cambiarEstado(leerId(req.params.id), cuerpo(req), req.usuario));
}

/** DELETE /usuarios/:id (HU-17) -> 200 { eliminado: true } */
async function eliminar(req, res) {
    responder(res, await usuarioService.eliminar(leerId(req.params.id), req.usuario));
}

/** GET /usuarios/me (HU-18) */
async function perfil(req, res) {
    responder(res, await usuarioService.obtenerPerfil(req.usuario));
}

/** PUT /usuarios/me (HU-18) */
async function actualizarPerfil(req, res) {
    responder(res, await usuarioService.actualizarPerfil(req.usuario, cuerpo(req)));
}

module.exports = { listar, obtener, crear, actualizar, cambiarEstado, eliminar, perfil, actualizarPerfil };
