/**
 * Rutas /api/v1/reportes. Cada spec agrega aquí sus reportes.
 * Spec 002 · HU-19: GET /reportes/usuarios
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
