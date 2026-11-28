/**
 * Rutas /api/v1/tratamientos (spec 007-tratamientos).
 * Todo el enrutador exige autenticación; cada endpoint declara su permiso (research R-05).
 * Contrato: specs/007-tratamientos/contracts/tratamientos.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
