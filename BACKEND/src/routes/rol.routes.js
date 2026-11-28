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

router.get('/', autorizar('roles.ver'), rol.listar); //                                         HU-03, HU-05
router.post('/', autorizar('roles.crear'), rol.crear); //                                       HU-01
router.get('/:id', autorizar('roles.ver'), rol.obtener); //                                     HU-02, HU-04
router.put('/:id', autorizar('roles.editar'), rol.actualizar); //                               HU-02
router.patch('/:id/estado', autorizar('roles.cambiar_estado'), rol.cambiarEstado); //           HU-06
router.delete('/:id', autorizar('roles.eliminar'), rol.eliminar); //                            HU-07
router.get('/:id/permisos', autorizar('roles.ver'), rol.listarPermisos); //                     HU-10
router.put('/:id/permisos', autorizar('roles.editar'), rol.reemplazarPermisos); //              HU-08
router.delete('/:id/permisos/:idPermiso', autorizar('roles.editar'), rol.quitarPermiso); //     HU-09

module.exports = router;
