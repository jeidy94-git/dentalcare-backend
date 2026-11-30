/**
 * Controlador del Tablero de indicadores (spec 012 · HU-91 a HU-96). Solo lectura; el acceso lo valida el servicio
 * (tablero.ver o cobros.ver según el indicador, research R-01).
 */

const indicadorService = require('../services/indicador.service');
const { responder } = require('../utils/respuesta');

const responderCon = (metodo) => async (req, res) => responder(res, await indicadorService[metodo](req.query, req.usuario));

module.exports = {
    tratamientosPorEspecialista: responderCon('tratamientosPorEspecialista'), // HU-91
    tratamientosTop: responderCon('tratamientosTop'), //                         HU-92
    ingresosDia: responderCon('ingresosDia'), //                                 HU-93
    insumos: responderCon('insumos'), //                                         HU-95
    mensual: responderCon('mensual'), //                                         HU-96
};
