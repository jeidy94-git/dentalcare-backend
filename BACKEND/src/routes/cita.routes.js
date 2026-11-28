/**
 * Rutas /api/v1/citas (spec 008-citas). Todo el enrutador exige autenticación; cada endpoint declara su
 * permiso y el servicio aplica además el alcance por identidad (RNF-PRI-03).
 * /festivos va ANTES de /:id. Contrato: specs/008-citas/contracts/citas.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
// El servicio se carga aquí para registrar sus verificadores (specs 002 y 007) al arrancar la app.
require('../services/cita.service');

const router = Router();

router.use(autenticar);

module.exports = router;
