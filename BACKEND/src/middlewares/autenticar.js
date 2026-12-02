/**
 * Autenticación JWT (constitución III · RNF-SEG-04 · research R-04).
 *
 * 1. Lee `Authorization: Bearer <jwt>` y lo verifica con JWT_SECRET (HS256).
 * 2. Consulta en la BD el usuario y su rol EN CADA PETICIÓN: si alguno no está ACTIVO -> 401.
 * 3. Compara la versión de sesión del token (`ver`, 0 si no viene) con USUARIO.version_sesion:
 *    si el usuario cerró sesión o restableció la contraseña -> 401 SESION_CERRADA (spec 003 · FR-007).
 * 4. Carga los permisos del rol desde la BD (no del token), para que retirar un permiso
 *    surta efecto en la siguiente petición (FR-016).
 *
 * Deja en req.usuario: { idUsuario, correo, estado, versionSesion, idRol, nombreRol, estadoRol, permisos: Set }.
 */

const jwt = require('jsonwebtoken');
const usuarioModel = require('../models/usuario.model');
const permisoModel = require('../models/permiso.model');
const ErrorNegocio = require('../utils/ErrorNegocio');

function secreto() {
    if (!process.env.JWT_SECRET) {
        throw new ErrorNegocio(500, 'CONFIGURACION', 'Falta JWT_SECRET en el archivo .env');
    }
    return process.env.JWT_SECRET;
}

function verificarToken(token) {
    try {
        return jwt.verify(token, secreto(), { algorithms: ['HS256'] });
    } catch (error) {
        if (error instanceof ErrorNegocio) throw error;
        if (error.name === 'TokenExpiredError') {
            throw new ErrorNegocio(401, 'TOKEN_VENCIDO', 'La sesión expiró, inicie sesión de nuevo');
        }
        throw new ErrorNegocio(401, 'TOKEN_INVALIDO', 'Token de autenticación inválido');
    }
}

async function autenticar(req, res, next) {
    const [esquema, token] = String(req.get('authorization') || '').split(' ');
    if (esquema !== 'Bearer' || !token) {
        throw new ErrorNegocio(401, 'TOKEN_REQUERIDO', 'Debe iniciar sesión para usar este recurso');
    }

    const datos = verificarToken(token);
    const idUsuario = Number(datos.sub);
    if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
        throw new ErrorNegocio(401, 'TOKEN_INVALIDO', 'Token de autenticación inválido');
    }

    const sesion = await usuarioModel.buscarSesion(idUsuario);
    if (!sesion || sesion.estado !== 'ACTIVO' || sesion.estadoRol !== 'ACTIVO') {
        throw new ErrorNegocio(401, 'SESION_INVALIDA', 'La sesión no es válida; inicie sesión de nuevo');
    }
    if (Number(datos.ver ?? 0) !== sesion.versionSesion) {
        throw new ErrorNegocio(401, 'SESION_CERRADA', 'La sesión fue cerrada; inicie sesión de nuevo');
    }

    const permisos = await permisoModel.nombresPorRol(sesion.idRol);
    req.usuario = { ...sesion, permisos: new Set(permisos) };
    next();
}

module.exports = autenticar;
