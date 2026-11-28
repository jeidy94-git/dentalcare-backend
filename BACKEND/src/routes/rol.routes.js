/**
 * Rutas /api/v1/roles (spec 001-roles-permisos).
 * Todo el enrutador exige autenticación; cada endpoint declara su permiso con autorizar()
 * (contrato: specs/001-roles-permisos/contracts/roles-permisos.api.md, research R-05).
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const rol = require('../controllers/rol.controller');

const router = Router();

router.use(autenticar);

router.post('/', autorizar('roles.crear'), rol.crear); //                         HU-01
router.get('/:id', autorizar('roles.ver'), rol.obtener); //                       HU-02, HU-04
router.put('/:id', autorizar('roles.editar'), rol.actualizar); //                 HU-02
router.patch('/:id/estado', autorizar('roles.cambiar_estado'), rol.cambiarEstado); // HU-06
router.put('/:id/permisos', autorizar('roles.editar'), rol.reemplazarPermisos); // HU-08

module.exports = router;
