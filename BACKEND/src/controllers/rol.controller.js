/**
 * Controlador de Roles (spec 001-roles-permisos).
 * Solo recibe la petición, valida los parámetros de ruta y responde con el sobre C3:
 * sin SQL ni reglas de negocio (constitución II). Express 5 envía los errores async a manejarErrores.
 */

const rolService = require('../services/rol.service');
const { responder } = require('../utils/respuesta');
const { Validador } = require('../utils/validacion');

/** :id de la ruta como entero positivo o 422 (FR-007). */
function leerId(valor, campo = 'id') {
    new Validador().idPositivo(campo, valor).validar();
    return Number(valor);
}

const cuerpo = (req) => req.body ?? {};

/** GET /roles?page&limit&q&estado (HU-03, HU-05) */
async function listar(req, res) {
    const { data, meta } = await rolService.listar(req.query);
    responder(res, data, { meta });
}

/** GET /roles/:id (HU-02 esc. 1, HU-04) */
async function obtener(req, res) {
    responder(res, await rolService.obtenerDetalle(leerId(req.params.id)));
}

/** POST /roles (HU-01) -> 201 */
async function crear(req, res) {
    responder(res, await rolService.crear(cuerpo(req)), { status: 201 });
}

/** PUT /roles/:id (HU-02) */
async function actualizar(req, res) {
    responder(res, await rolService.actualizar(leerId(req.params.id), cuerpo(req)));
}

/** PATCH /roles/:id/estado (HU-06) */
async function cambiarEstado(req, res) {
    responder(res, await rolService.cambiarEstado(leerId(req.params.id), cuerpo(req)));
}

/** PUT /roles/:id/permisos (HU-08) */
async function reemplazarPermisos(req, res) {
    responder(res, await rolService.reemplazarPermisos(leerId(req.params.id), cuerpo(req)));
}

/** DELETE /roles/:id (HU-07) -> 200 { eliminado: true } (constitución v1.0.1) */
async function eliminar(req, res) {
    responder(res, await rolService.eliminar(leerId(req.params.id)));
}

/** GET /roles/:id/permisos (HU-10) */
async function listarPermisos(req, res) {
    responder(res, await rolService.listarPermisos(leerId(req.params.id)));
}

/** DELETE /roles/:id/permisos/:idPermiso (HU-09) -> 200 { eliminado: true } */
async function quitarPermiso(req, res) {
    const idRol = leerId(req.params.id);
    const idPermiso = leerId(req.params.idPermiso, 'idPermiso');
    responder(res, await rolService.quitarPermiso(idRol, idPermiso));
}

module.exports = {
    leerId,
    listar,
    obtener,
    crear,
    actualizar,
    cambiarEstado,
    eliminar,
    listarPermisos,
    reemplazarPermisos,
    quitarPermiso,
};
