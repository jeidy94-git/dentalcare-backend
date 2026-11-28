/**
 * Rutas /api/v1/permisos (spec 001-roles-permisos · HU-08).
 * Todo el enrutador exige autenticación; el catálogo se agrega en US8 (T034).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
