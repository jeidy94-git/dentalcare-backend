/**
 * Rutas /api/v1/usuarios (spec 002-gestion-usuarios).
 * Todo el enrutador exige autenticación; cada endpoint declara su permiso (research R-02).
 * /me va ANTES de /:id (research R-11) y solo exige estar autenticado (FR-011).
 * Contrato: specs/002-gestion-usuarios/contracts/usuarios.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const usuario = require('../controllers/usuario.controller');

const router = Router();

router.use(autenticar);

router.get('/me', usuario.perfil); //                                                          HU-18
router.put('/me', usuario.actualizarPerfil); //                                                HU-18

router.get('/', autorizar('usuarios.ver'), usuario.listar); //                                 HU-12, HU-13
router.post('/', autorizar('usuarios.crear'), usuario.crear); //                               HU-11
router.get('/:id', autorizar('usuarios.ver'), usuario.obtener); //                             HU-14
router.put('/:id', autorizar('usuarios.editar'), usuario.actualizar); //                       HU-15
router.patch('/:id/estado', autorizar('usuarios.cambiar_estado'), usuario.cambiarEstado); //   HU-16
router.delete('/:id', autorizar('usuarios.eliminar'), usuario.eliminar); //                    HU-17

module.exports = router;
