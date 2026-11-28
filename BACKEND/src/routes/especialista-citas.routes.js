/**
 * Rutas de la spec 008 montadas en /api/v1/especialistas (HU-56 disponibilidad, HU-66 mi agenda).
 * La spec 004 montará su propio enrutador en /especialistas: NO debe definir /:id/disponibilidad ni /me/citas
 * (specs/008-citas/contracts/integracion-004-005-006.md §4).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const cita = require('../controllers/cita.controller');

const router = Router();

router.use(autenticar);

router.get('/me/citas', cita.misCitasEspecialista); //                                         HU-66
router.get('/:id/disponibilidad', autorizar('citas.ver'), cita.disponibilidadEspecialista); //  HU-56

module.exports = router;
