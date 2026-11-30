/**
 * Rutas /api/v1/especialistas (spec 004-especialistas).
 * Se monta DESPUÉS de especialista-citas.routes (spec 008), que ya define /me/citas y /:id/disponibilidad:
 * este enrutador no las repite (specs/008-citas/contracts/integracion-004-005-006.md §4).
 * GET /me va antes de GET /:id. Contrato: specs/004-especialistas/contracts/especialistas.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const especialista = require('../controllers/especialista.controller');

const router = Router();

router.use(autenticar);

router.get('/me', especialista.miInformacion); //                                                       HU-31 (alcance por identidad)
router.get('/', autorizar('especialistas.ver'), especialista.listar); //                                HU-25, HU-26
router.post('/', autorizar('especialistas.crear'), especialista.crear); //                              HU-24
router.get('/:id', autorizar('especialistas.ver'), especialista.obtener); //                            HU-27
router.put('/:id', autorizar('especialistas.editar'), especialista.actualizar); //                      HU-28
router.patch('/:id/estado', autorizar('especialistas.cambiar_estado'), especialista.cambiarEstado); //  HU-29
router.delete('/:id', autorizar('especialistas.eliminar'), especialista.eliminar); //                   HU-30

module.exports = router;
