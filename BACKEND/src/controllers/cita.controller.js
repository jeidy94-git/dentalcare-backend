/**
 * Controlador de Citas (spec 008-citas): recepción, administración, agenda del especialista y festivos.
 * Recibe la petición, valida los parámetros de ruta y responde con el sobre C3 (constitución II).
 */

const citaService = require('../services/cita.service');
const disponibilidad = require('../services/disponibilidad.service');
const festivos = require('../services/festivos.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');
const { ahoraBogota } = require('../utils/fechas');
const { Validador } = require('../utils/validacion');

const cuerpo = (req) => req.body ?? {};

/**
 * GET /citas/festivos?anio&respaldo (FR-027, RN-28 · spec 013)
 * Si Nager.Date falla responde 502 / 503 / 504; con respaldo=local acepta el cálculo local (200 + errorProveedor).
 */
async function festivosDelAnio(req, res) {
    const anio = req.query.anio ?? ahoraBogota().fecha.slice(0, 4);
    new Validador().enLista('respaldo', req.query.respaldo, ['LOCAL'], { obligatorio: false }).validar();
    responder(res, await festivos.festivosDe(anio, { estricto: String(req.query.respaldo ?? '').toLowerCase() !== 'local' }));
}

/** GET /citas (HU-57, HU-59) */
async function listar(req, res) {
    const { data, meta } = await citaService.listar(req.query, req.usuario);
    responder(res, data, { meta });
}

/** GET /citas/:id (HU-58) */
async function obtener(req, res) {
    responder(res, await citaService.obtener(leerId(req.params.id), req.usuario));
}

/** POST /citas (HU-56) -> 201 */
async function crear(req, res) {
    responder(res, await citaService.crear(cuerpo(req), req.usuario), { status: 201 });
}

/** PUT /citas/:id (HU-60) */
async function actualizar(req, res) {
    responder(res, await citaService.actualizar(leerId(req.params.id), cuerpo(req), req.usuario));
}

/** PATCH /citas/:id/estado (HU-62) */
async function cambiarEstado(req, res) {
    responder(res, await citaService.cambiarEstado(leerId(req.params.id), cuerpo(req), req.usuario));
}

/** DELETE /citas/:id (HU-61) -> 200 { eliminado: true } */
async function eliminar(req, res) {
    responder(res, await citaService.eliminar(leerId(req.params.id), req.usuario));
}

/** GET /citas/:id/tratamientos (HU-65) */
async function listarTratamientos(req, res) {
    responder(res, await citaService.listarTratamientos(leerId(req.params.id), req.usuario));
}

/** POST /citas/:id/tratamientos (HU-63) */
async function agregarTratamientos(req, res) {
    responder(res, await citaService.agregarTratamientos(leerId(req.params.id), cuerpo(req), req.usuario));
}

/** DELETE /citas/:id/tratamientos/:idTratamiento (HU-64) */
async function quitarTratamiento(req, res) {
    const idCita = leerId(req.params.id);
    responder(res, await citaService.quitarTratamiento(idCita, leerId(req.params.idTratamiento, 'idTratamiento'), req.usuario));
}

/** GET /especialistas/me/citas (HU-66) */
async function misCitasEspecialista(req, res) {
    const { data, meta } = await citaService.misCitasEspecialista(req.usuario, req.query);
    responder(res, data, { meta });
}

/** GET /especialistas/:id/disponibilidad?fecha&duracion|tratamiento (HU-56) */
async function disponibilidadEspecialista(req, res) {
    responder(res, await disponibilidad.porEspecialista(leerId(req.params.id), req.query));
}

/** GET /disponibilidad?tratamiento&especialista&desde&hasta (HU-68 esc. 1) */
async function disponibilidadPaciente(req, res) {
    responder(res, await disponibilidad.paraPaciente(req.query));
}

module.exports = {
    festivosDelAnio,
    listar,
    obtener,
    crear,
    actualizar,
    cambiarEstado,
    eliminar,
    listarTratamientos,
    agregarTratamientos,
    quitarTratamiento,
    misCitasEspecialista,
    disponibilidadEspecialista,
    disponibilidadPaciente,
};
