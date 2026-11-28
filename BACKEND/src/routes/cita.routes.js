/**
 * Rutas /api/v1/citas (spec 008-citas). Todo el enrutador exige autenticación; cada endpoint declara su
 * permiso y el servicio aplica además el alcance por identidad (RNF-PRI-03).
 * /festivos va ANTES de /:id. Contrato: specs/008-citas/contracts/citas.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const cita = require('../controllers/cita.controller');

const router = Router();

router.use(autenticar);

router.get('/festivos', cita.festivosDelAnio); //                                                     FR-027
router.get('/', autorizar('citas.ver'), cita.listar); //                                              HU-57, HU-59
router.post('/', autorizar('citas.crear'), cita.crear); //                                            HU-56
router.get('/:id', autorizar('citas.ver'), cita.obtener); //                                          HU-58
router.put('/:id', autorizar('citas.editar'), cita.actualizar); //                                    HU-60
router.delete('/:id', autorizar('citas.eliminar'), cita.eliminar); //                                 HU-61
router.patch('/:id/estado', autorizar('citas.cambiar_estado'), cita.cambiarEstado); //                HU-62
router.get('/:id/tratamientos', autorizar('citas.ver'), cita.listarTratamientos); //                  HU-65
router.post('/:id/tratamientos', autorizar('citas.editar'), cita.agregarTratamientos); //             HU-63
router.delete('/:id/tratamientos/:idTratamiento', autorizar('citas.editar'), cita.quitarTratamiento); // HU-64

module.exports = router;
