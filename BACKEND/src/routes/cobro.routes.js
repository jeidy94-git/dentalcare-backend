/**
 * Rutas /api/v1/cobros (spec 010). Todo el enrutador exige autenticación; cada endpoint declara su permiso.
 * El PDF solo exige sesión: el servicio permite al personal con cobros.ver y al paciente dueño (HU-84 esc. 2).
 * Contrato: specs/010-cobros-pagos/contracts/cobros.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const cobro = require('../controllers/cobro.controller');

const router = Router();

router.use(autenticar);

router.get('/', autorizar('cobros.ver'), cobro.listar); //                         HU-81, HU-82
router.post('/', autorizar('cobros.crear'), cobro.crear); //                       HU-78, HU-79, HU-80
router.get('/:id', autorizar('cobros.ver'), cobro.obtener); //                     HU-81
router.patch('/:id/anulacion', autorizar('cobros.anular'), cobro.anular); //       HU-83
router.get('/:id/pdf', cobro.pdf); //                                              HU-84
router.post('/:id/plan-pago', autorizar('cobros.crear'), cobro.crearPlan); //      HU-86

module.exports = router;
