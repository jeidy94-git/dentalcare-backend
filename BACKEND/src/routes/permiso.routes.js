/** Rutas /api/v1/permisos (spec 001-roles-permisos · HU-08). */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const permiso = require('../controllers/permiso.controller');

const router = Router();

router.use(autenticar);

router.get('/', autorizar('roles.ver'), permiso.listar); // HU-08 esc. 1

module.exports = router;
