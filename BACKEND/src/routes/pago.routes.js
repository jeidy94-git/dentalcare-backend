/** Rutas /api/v1/pagos: comprobante de un pago o abono (spec 010 · FR-022). Sesión + identidad en el servicio. */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const cobro = require('../controllers/cobro.controller');

const router = Router();

router.use(autenticar);

router.get('/:id/pdf', cobro.pdfPago); //   HU-87 · FR-022

module.exports = router;
