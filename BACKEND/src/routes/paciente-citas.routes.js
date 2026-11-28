/**
 * Rutas de la spec 008 montadas en /api/v1/pacientes: portal del paciente (HU-67, HU-68, HU-69).
 * La spec 006 montará su propio enrutador en /pacientes: NO debe definir /me/citas*
 * (specs/008-citas/contracts/integracion-004-005-006.md §4).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
