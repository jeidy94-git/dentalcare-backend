/**
 * Rutas de la spec 008 montadas en /api/v1/pacientes: portal del paciente (HU-67, HU-68, HU-69).
 * La spec 006 montará su propio enrutador en /pacientes: NO debe definir /me/citas*
 * (specs/008-citas/contracts/integracion-004-005-006.md §4).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const portal = require('../controllers/portal-citas.controller');

const router = Router();

router.use(autenticar);

router.get('/me/citas', portal.misCitas); //                         HU-67
router.post('/me/citas', portal.solicitar); //                       HU-68
router.put('/me/citas/:id', portal.reprogramar); //                  HU-69
router.patch('/me/citas/:id/cancelacion', portal.cancelar); //       HU-69

module.exports = router;
