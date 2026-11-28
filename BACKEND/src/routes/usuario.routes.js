/**
 * Rutas /api/v1/usuarios (spec 002-gestion-usuarios).
 * Todo el enrutador exige autenticación. /me va ANTES de /:id (research R-11).
 * Contrato: specs/002-gestion-usuarios/contracts/usuarios.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
