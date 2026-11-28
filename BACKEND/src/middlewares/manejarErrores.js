/**
 * Manejador global de errores (siempre responde con el contrato C3).
 * Express 5 envía aquí los errores de los controladores async sin necesidad de try/catch.
 *
 *   ErrorNegocio                     -> su status y código (404, 409, 422...)
 *   JSON mal formado                 -> 400 JSON_INVALIDO
 *   Token JWT inválido o vencido     -> 401
 *   Registro duplicado en MySQL      -> 409 DUPLICADO
 *   Registro referenciado (FK)       -> 409 REGISTRO_EN_USO
 *   Otros 4xx de Express (413, ...)  -> su status
 *   Cualquier otro                   -> 500 sin trazas al cliente
 */

const ErrorNegocio = require('../utils/ErrorNegocio');
const { responderError } = require('../utils/respuesta');

// Express reconoce un manejador de errores por sus 4 parámetros: no quite "next".
// eslint-disable-next-line no-unused-vars
function manejarErrores(err, req, res, next) {
    if (err instanceof ErrorNegocio) {
        if (err.cabeceras) res.set(err.cabeceras); // p. ej. Retry-After en el 429 (spec 003)
        return responderError(res, err.status, err.codigo, err.message, err.detalles);
    }

    if (err.type === 'entity.parse.failed') {
        return responderError(res, 400, 'JSON_INVALIDO', 'El cuerpo de la petición no es un JSON válido');
    }

    if (err.name === 'TokenExpiredError') {
        return responderError(res, 401, 'TOKEN_VENCIDO', 'La sesión expiró, inicie sesión de nuevo');
    }
    if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
        return responderError(res, 401, 'TOKEN_INVALIDO', 'Token de autenticación inválido');
    }

    if (err.code === 'ER_DUP_ENTRY') {
        return responderError(res, 409, 'DUPLICADO', 'Ya existe un registro con esos datos');
    }

    if (err.code === 'ER_ROW_IS_REFERENCED_2' || err.code === 'ER_ROW_IS_REFERENCED') {
        return responderError(res, 409, 'REGISTRO_EN_USO', 'El registro está en uso por otros datos y no se puede eliminar');
    }

    const status = err.status || err.statusCode;
    if (status >= 400 && status < 500) {
        return responderError(res, status, 'PETICION_INVALIDA', err.expose ? err.message : 'Petición inválida');
    }

    if (process.env.NODE_ENV !== 'test') {
        console.error(err);
    }
    return responderError(res, 500, 'ERROR_INTERNO', 'Ocurrió un error inesperado');
}

module.exports = manejarErrores;
