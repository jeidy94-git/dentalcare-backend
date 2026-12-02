/** Rutas /api/v1/planes-pago (spec 010 · HU-86, HU-87). */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const plan = require('../controllers/plan-pago.controller');

const router = Router();

router.use(autenticar);

router.get('/:id', autorizar('cobros.ver'), plan.obtener); //                HU-86
router.post('/:id/abonos', autorizar('cobros.crear'), plan.abonar); //       HU-87

module.exports = router;
