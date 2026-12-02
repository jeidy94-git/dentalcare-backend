/** Lectura de parámetros de ruta compartida por los controladores. */

const { Validador } = require('./validacion');

/** :id de la ruta como entero positivo, o 422 VALIDACION con details[campo]. */
function leerId(valor, campo = 'id') {
    new Validador().idPositivo(campo, valor).validar();
    return Number(valor);
}

module.exports = { leerId };
