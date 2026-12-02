/**
 * Rutas /api/v1/insumos (spec 011-insumos). Todo el enrutador exige autenticación.
 * El catálogo (GET / y GET /:id) y POST /:id/movimientos validan el acceso en el servicio: el personal usa
 * insumos.*, y el especialista actúa por identidad (catálogo activo y consumos de sus citas realizadas; research R-02).
 * Contrato: specs/011-insumos/contracts/insumos.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const insumo = require('../controllers/insumo.controller');

const router = Router();

router.use(autenticar);

router.get('/', insumo.listar); //                                                          HU-89 esc. 2 (permiso o identidad)
router.post('/', autorizar('insumos.crear'), insumo.crear); //                              HU-89 esc. 1
router.get('/:id', insumo.obtener); //                                                      HU-89 (permiso o identidad)
router.put('/:id', autorizar('insumos.editar'), insumo.actualizar); //                      FR-001
router.patch('/:id/estado', autorizar('insumos.cambiar_estado'), insumo.cambiarEstado); //  FR-001
router.post('/:id/movimientos', insumo.registrarMovimiento); //                             HU-90 (permiso o identidad)
router.get('/:id/movimientos', autorizar('insumos.ver'), insumo.listarMovimientos); //      HU-90

module.exports = router;
