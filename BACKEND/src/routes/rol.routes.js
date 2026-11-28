/**
 * Rutas /api/v1/roles (spec 001-roles-permisos).
 * Todo el enrutador exige autenticación; cada endpoint declara su permiso con autorizar()
 * (contrato: specs/001-roles-permisos/contracts/roles-permisos.api.md, research R-05).
 * Los endpoints se agregan por historia (tasks.md, fases 3 y 4).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');

const router = Router();

router.use(autenticar);

module.exports = router;
