/**
 * Rutas de la spec 008 montadas en /api/v1/especialistas (HU-56 disponibilidad, HU-66 mi agenda).
 * La spec 004 montará su propio enrutador en /especialistas: NO debe definir /:id/disponibilidad ni /me/citas
 * (specs/008-citas/contracts/integracion-004-005-006.md §4).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
