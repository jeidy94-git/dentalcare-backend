/**
 * Controlador de Acceso (spec 003-gestion-acceso · HU-20 a HU-23).
 * Solo recibe la petición y responde con el sobre C3; pasa la IP del cliente para la bitácora.
 * El 429 lleva la cabecera Retry-After (la agrega el manejador global desde ErrorNegocio.cabeceras).
 */

const authService = require('../services/auth.service');
const { responder } = require('../utils/respuesta');

const cuerpo = (req) => req.body ?? {};
const contexto = (req) => ({ ip: req.ip });

/** POST /auth/login (HU-20) */
async function login(req, res) {
    responder(res, await authService.iniciarSesion(cuerpo(req), contexto(req)));
}

/** POST /auth/registro (HU-21) -> 201 */
async function registro(req, res) {
    responder(res, await authService.registrarPaciente(cuerpo(req), contexto(req)), { status: 201 });
}

/** POST /auth/logout (HU-22) */
async function logout(req, res) {
    responder(res, await authService.cerrarSesion(req.usuario, contexto(req)));
}

/** POST /auth/recuperar (HU-23 esc. 1) */
async function recuperar(req, res) {
    responder(res, await authService.solicitarRecuperacion(cuerpo(req), contexto(req)));
}

/** POST /auth/restablecer (HU-23 esc. 2-3) */
async function restablecer(req, res) {
    responder(res, await authService.restablecerContrasena(cuerpo(req), contexto(req)));
}

module.exports = { login, registro, logout, recuperar, restablecer };
