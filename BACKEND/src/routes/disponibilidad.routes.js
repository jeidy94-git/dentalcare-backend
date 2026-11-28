/**
 * Rutas /api/v1/disponibilidad (spec 008 · HU-68): espacios libres por tratamiento y especialista.
 * Solo exige autenticación (pacientes y personal).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
