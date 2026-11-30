/**
 * Rutas /api/v1/indicadores (spec 012-tablero-indicadores). Solo lectura; todo exige autenticación.
 * El servicio valida el acceso: HU-91..93 con tablero.ver o cobros.ver, HU-95 con tablero.ver + insumos.ver y
 * HU-96 con tablero.ver (research R-01). HU-94 usa GET /tratamientos?estado=activo de la spec 007.
 * Contrato: specs/012-tablero-indicadores/contracts/indicadores.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const indicador = require('../controllers/indicador.controller');

const router = Router();

router.use(autenticar);

router.get('/tratamientos-por-especialista', indicador.tratamientosPorEspecialista); // HU-91
router.get('/tratamientos-top', indicador.tratamientosTop); //                         HU-92
router.get('/ingresos-dia', indicador.ingresosDia); //                                 HU-93
router.get('/insumos', indicador.insumos); //                                          HU-95
router.get('/mensual', indicador.mensual); //                                          HU-96

module.exports = router;
