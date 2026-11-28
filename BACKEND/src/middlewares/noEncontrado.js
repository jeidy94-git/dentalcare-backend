/** Responde 404 cuando ninguna ruta coincide. */

const { responderError } = require('../utils/respuesta');

function noEncontrado(req, res) {
    responderError(res, 404, 'RUTA_NO_EXISTE', `No existe la ruta ${req.method} ${req.originalUrl}`);
}

module.exports = noEncontrado;
