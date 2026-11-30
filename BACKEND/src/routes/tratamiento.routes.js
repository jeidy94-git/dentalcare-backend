/**
 * Rutas /api/v1/tratamientos (spec 007-tratamientos).
 * Todo el enrutador exige autenticación; cada endpoint declara su permiso (research R-05).
 * Contrato: specs/007-tratamientos/contracts/tratamientos.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const tratamiento = require('../controllers/tratamiento.controller');

const router = Router();

router.use(autenticar);

router.get('/', autorizar('tratamientos.ver'), tratamiento.listar); //                                HU-54, HU-55
router.post('/', autorizar('tratamientos.crear'), tratamiento.crear); //                              HU-50
router.get('/:id', autorizar('tratamientos.ver'), tratamiento.obtener); //                            HU-51 esc. 1
router.put('/:id', autorizar('tratamientos.editar'), tratamiento.actualizar); //                      HU-51
router.patch('/:id/estado', autorizar('tratamientos.cambiar_estado'), tratamiento.cambiarEstado); //  HU-52
router.delete('/:id', autorizar('tratamientos.eliminar'), tratamiento.eliminar); //                   HU-53

module.exports = router;
