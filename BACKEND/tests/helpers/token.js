/**
 * Tokens JWT para pruebas (research R-04): mientras no exista el login (spec 003),
 * las pruebas firman el token directamente con el JWT_SECRET de tests/setup.js.
 */
const jwt = require('jsonwebtoken');

/** Ids de la semilla (seed.sql). */
const USUARIOS = {
    ADMINISTRADOR: 1,
    RECEPCIONISTA: 2,
    ESPECIALISTA: 3,
    PACIENTE: 16,
};

function firmarToken(idUsuario, { expiresIn = '1h', secreto = process.env.JWT_SECRET } = {}) {
    return jwt.sign({ sub: idUsuario }, secreto, { expiresIn });
}

/** Token que venció hace un minuto. */
function tokenVencido(idUsuario = USUARIOS.ADMINISTRADOR) {
    return jwt.sign({ sub: idUsuario, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
}

/** Cabecera Authorization lista para supertest: .set(...bearer(id)) */
function bearer(idUsuario) {
    return ['Authorization', `Bearer ${firmarToken(idUsuario)}`];
}

module.exports = { USUARIOS, firmarToken, tokenVencido, bearer };
