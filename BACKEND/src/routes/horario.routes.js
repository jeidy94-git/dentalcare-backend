/**
 * Rutas de la spec 005-horarios-novedades. Exporta un enrutador por recurso, montados en routes/index.js:
 *   /horarios · /novedades · /asistencias · /especialistas (solo GET /me/novedades)
 * Permisos del catálogo `horarios.*` (cubren horarios, novedades y asistencia). Además del permiso,
 * los servicios aplican el alcance por identidad (un especialista solo lo suyo).
 * Contrato: specs/005-horarios-novedades/contracts/horarios-novedades.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const { horarios, novedades, asistencias } = require('../controllers/horario.controller');

function crud(controlador) {
    const router = Router();
    router.use(autenticar);
    router.get('/', autorizar('horarios.ver'), controlador.listar);
    router.post('/', autorizar('horarios.crear'), controlador.crear);
    router.get('/:id', autorizar('horarios.ver'), controlador.obtener);
    router.put('/:id', autorizar('horarios.editar'), controlador.actualizar);
    router.patch('/:id/estado', autorizar('horarios.cambiar_estado'), controlador.cambiarEstado);
    router.delete('/:id', autorizar('horarios.eliminar'), controlador.eliminar);
    return router;
}

/** /horarios: HU-32 (POST), HU-33 (GET, PUT, PATCH estado, DELETE = inactivación lógica). */
const horarioRoutes = crud(horarios);

/** /novedades: HU-34 (POST), HU-35/37 (GET), HU-36 (GET /:id), HU-38 (PUT), HU-39 (DELETE), HU-40 (PATCH estado). */
const novedadRoutes = crud(novedades);

/** /asistencias: HU-41. */
const asistenciaRoutes = Router();
asistenciaRoutes.use(autenticar);
asistenciaRoutes.post('/llegada', autorizar('horarios.crear'), asistencias.llegada);
asistenciaRoutes.post('/salida', autorizar('horarios.crear'), asistencias.salida);
asistenciaRoutes.get('/', autorizar('horarios.ver'), asistencias.listar);

/** /especialistas/me/novedades: HU-35 esc. 2 (alcance por identidad, como /me/citas de la 008). */
const especialistaNovedadesRoutes = Router();
especialistaNovedadesRoutes.use(autenticar);
especialistaNovedadesRoutes.get('/me/novedades', autorizar('horarios.ver'), novedades.mias);

module.exports = { horarioRoutes, novedadRoutes, asistenciaRoutes, especialistaNovedadesRoutes };
