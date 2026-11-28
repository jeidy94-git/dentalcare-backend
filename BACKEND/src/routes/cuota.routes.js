/** Rutas /api/v1/cuotas: pagos pendientes y recordatorios (spec 010 · HU-88). */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const cartera = require('../controllers/cartera.controller');

const router = Router();

router.use(autenticar);

router.get('/', autorizar('cobros.ver'), cartera.pendientes); //                       HU-88 esc. 1
router.post('/:id/recordatorio', autorizar('cobros.crear'), cartera.recordar); //      HU-88 esc. 3

module.exports = router;
