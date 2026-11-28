/**
 * Tokens JWT para pruebas.
 *  - firmarToken: firma directa con el JWT_SECRET de tests/setup.js (rápido, para probar otras specs).
 *    Sin `ver` el token cuenta como versión de sesión 0, la de la semilla (spec 003, research R-01).
 *  - iniciarSesion: token real obtenido de POST /auth/login (spec 003).
 */
const jwt = require('jsonwebtoken');

/** Ids de la semilla (seed.sql). */
const USUARIOS = {
    ADMINISTRADOR: 1,
    RECEPCIONISTA: 2,
    ESPECIALISTA: 3,
    PACIENTE: 16,
};

/** Contraseñas de demo de la semilla (research R-10 de la spec 003). */
const CONTRASENAS = {
    ADMINISTRADOR: 'Admin2026*',
    RECEPCIONISTA: 'Recepcion2026*',
    ESPECIALISTA: 'Especialista2026*',
    PACIENTE: 'Paciente2026*',
};

function firmarToken(idUsuario, { expiresIn = '1h', secreto = process.env.JWT_SECRET, ver } = {}) {
    const carga = ver === undefined ? { sub: idUsuario } : { sub: idUsuario, ver };
    return jwt.sign(carga, secreto, { expiresIn });
}

/** Token que venció hace un minuto. */
function tokenVencido(idUsuario = USUARIOS.ADMINISTRADOR) {
    return jwt.sign({ sub: idUsuario, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
}

/** Cabecera Authorization lista para supertest: .set(...bearer(id)) */
function bearer(idUsuario) {
    return ['Authorization', `Bearer ${firmarToken(idUsuario)}`];
}

/** Inicia sesión de verdad y devuelve la respuesta completa de supertest. */
async function iniciarSesion(app, correo, contrasena) {
    const request = require('supertest');
    return request(app).post('/api/v1/auth/login').send({ correo, contrasena });
}

module.exports = { USUARIOS, CONTRASENAS, firmarToken, tokenVencido, bearer, iniciarSesion };
