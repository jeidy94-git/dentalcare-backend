/**
 * Rutas de la spec 010 montadas en /api/v1/pacientes, DESPUÉS de las de la 008 (paciente-citas.routes):
 *  - GET /me/cobros: portal «Mis pagos» (HU-85), solo sesión + identidad.
 *  - GET /:id/citas?estado&cobrada: citas por cobrar de un paciente (HU-79), para la recepción.
 * La spec 006 no debe definir estas rutas (specs/010-cobros-pagos/contracts/integracion-006-009-012.md §3).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const portal = require('../controllers/portal-cobros.controller');
const cobro = require('../controllers/cobro.controller');

const router = Router();

router.use(autenticar);

router.get('/me/cobros', portal.misCobros); //                                            HU-85
router.get('/:id/citas', autorizar('citas.ver', 'cobros.ver'), cobro.citasPorCobrar); //  HU-79

module.exports = router;
