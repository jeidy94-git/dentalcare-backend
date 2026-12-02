/**
 * Rutas /api/v1/disponibilidad (spec 008 · HU-68): espacios libres por tratamiento y especialista.
 * Solo exige autenticación (pacientes y personal).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const cita = require('../controllers/cita.controller');

const router = Router();

router.use(autenticar);

router.get('/', cita.disponibilidadPaciente); // HU-68 esc. 1

module.exports = router;
