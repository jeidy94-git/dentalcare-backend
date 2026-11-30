/**
 * Controladores de la spec 005-horarios-novedades: horarios, novedades y asistencia.
 * Reciben la petición, validan los parámetros de ruta y responden con el sobre C3 (constitución II).
 * Los servicios reciben el actor (req.usuario) para aplicar el alcance por identidad (RNF-PRI-03).
 */

const horarioService = require('../services/horario.service');
const novedadService = require('../services/novedad.service');
const asistenciaService = require('../services/asistencia.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};
const listado = async (res, promesa) => {
    const { data, meta } = await promesa;
    responder(res, data, { meta });
};

// ------------------------------------------------------------------ horarios (HU-32, HU-33)

const horarios = {
    /** GET /horarios?especialista&dia&estado&page&limit */
    listar: (req, res) => listado(res, horarioService.listar(req.query, req.usuario)),
    /** GET /horarios/:id */
    obtener: async (req, res) => responder(res, await horarioService.obtener(leerId(req.params.id), req.usuario)),
    /** POST /horarios -> 201 */
    crear: async (req, res) => responder(res, await horarioService.crear(cuerpo(req), req.usuario), { status: 201 }),
    /** PUT /horarios/:id */
    actualizar: async (req, res) => responder(res, await horarioService.actualizar(leerId(req.params.id), cuerpo(req), req.usuario)),
    /** PATCH /horarios/:id/estado */
    cambiarEstado: async (req, res) => responder(res, await horarioService.cambiarEstado(leerId(req.params.id), cuerpo(req), req.usuario)),
    /** DELETE /horarios/:id (inactivación lógica) */
    eliminar: async (req, res) => responder(res, await horarioService.eliminar(leerId(req.params.id), req.usuario)),
};

// ------------------------------------------------------------------ novedades (HU-34 a HU-40)

const novedades = {
    /** GET /novedades?page&limit&especialista&desde&hasta&estado */
    listar: (req, res) => listado(res, novedadService.listar(req.query, req.usuario)),
    /** GET /especialistas/me/novedades */
    mias: (req, res) => listado(res, novedadService.misNovedades(req.usuario, req.query)),
    /** GET /novedades/:id */
    obtener: async (req, res) => responder(res, await novedadService.obtener(leerId(req.params.id), req.usuario)),
    /** POST /novedades -> 201 */
    crear: async (req, res) => responder(res, await novedadService.crear(cuerpo(req), req.usuario), { status: 201 }),
    /** PUT /novedades/:id */
    actualizar: async (req, res) => responder(res, await novedadService.actualizar(leerId(req.params.id), cuerpo(req), req.usuario)),
    /** PATCH /novedades/:id/estado */
    cambiarEstado: async (req, res) => responder(res, await novedadService.cambiarEstado(leerId(req.params.id), cuerpo(req), req.usuario)),
    /** DELETE /novedades/:id */
    eliminar: async (req, res) => responder(res, await novedadService.eliminar(leerId(req.params.id), req.usuario)),
};

// ------------------------------------------------------------------ asistencia (HU-41)

const asistencias = {
    /** POST /asistencias/llegada -> 201 */
    llegada: async (req, res) => responder(res, await asistenciaService.registrarLlegada(cuerpo(req), req.usuario), { status: 201 }),
    /** POST /asistencias/salida -> 200 (actualiza el registro del día) */
    salida: async (req, res) => responder(res, await asistenciaService.registrarSalida(cuerpo(req), req.usuario)),
    /** GET /asistencias?especialista&desde&hasta&page&limit */
    listar: (req, res) => listado(res, asistenciaService.listar(req.query, req.usuario)),
};

module.exports = { horarios, novedades, asistencias };
