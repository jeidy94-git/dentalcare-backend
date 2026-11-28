/**
 * Seguridad transversal contra MySQL real (dentalcare_test) · RNF-SEG-04, SC-002, FR-016.
 * Usa autenticar + autorizar reales montados en una ruta de prueba; el 403 sobre
 * POST /roles se verifica de nuevo en US1 cuando exista el endpoint.
 */
const express = require('express');
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const autenticar = require('../../src/middlewares/autenticar');
const autorizar = require('../../src/middlewares/autorizar');
const manejarErrores = require('../../src/middlewares/manejarErrores');
const { responder } = require('../../src/utils/respuesta');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, firmarToken, tokenVencido, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

// App mínima con los middlewares reales y una ruta protegida por roles.crear.
const appPrueba = express();
appPrueba.get('/protegida', autenticar, autorizar('roles.crear'), (req, res) =>
    responder(res, { idUsuario: req.usuario.idUsuario, rol: req.usuario.nombreRol })
);
appPrueba.use(manejarErrores);

beforeAll(async () => {
    await recrearBaseDePruebas();
});

afterAll(async () => {
    await db.cerrarConexion();
});

describe('autenticar (RNF-SEG-04)', () => {
    test('sin token responde 401 TOKEN_REQUERIDO', async () => {
        esperarError(await request(app).get('/api/v1/roles'), 401, 'TOKEN_REQUERIDO');
    });

    test('un esquema distinto de Bearer responde 401 TOKEN_REQUERIDO', async () => {
        const res = await request(app).get('/api/v1/roles').set('Authorization', `Basic ${firmarToken(1)}`);
        esperarError(res, 401, 'TOKEN_REQUERIDO');
    });

    test('un token mal firmado responde 401 TOKEN_INVALIDO', async () => {
        const token = firmarToken(USUARIOS.ADMINISTRADOR, { secreto: 'otro_secreto' });
        const res = await request(app).get('/api/v1/roles').set('Authorization', `Bearer ${token}`);
        esperarError(res, 401, 'TOKEN_INVALIDO');
    });

    test('un token vencido responde 401 TOKEN_VENCIDO', async () => {
        const res = await request(app).get('/api/v1/roles').set('Authorization', `Bearer ${tokenVencido()}`);
        esperarError(res, 401, 'TOKEN_VENCIDO');
    });

    test('un usuario inexistente responde 401 SESION_INVALIDA', async () => {
        esperarError(await request(appPrueba).get('/protegida').set(...bearer(9999)), 401, 'SESION_INVALIDA');
    });

    test('FR-007 (spec 003): un token con una versión de sesión anterior responde 401 SESION_CERRADA', async () => {
        await db.ejecutarConsulta('UPDATE USUARIO SET version_sesion = 2 WHERE id_usuario = ?', [USUARIOS.ADMINISTRADOR]);
        const viejo = firmarToken(USUARIOS.ADMINISTRADOR, { ver: 1 });
        esperarError(await request(appPrueba).get('/protegida').set('Authorization', `Bearer ${viejo}`), 401, 'SESION_CERRADA');
        const vigente = firmarToken(USUARIOS.ADMINISTRADOR, { ver: 2 });
        expect((await request(appPrueba).get('/protegida').set('Authorization', `Bearer ${vigente}`)).status).toBe(200);
        await db.ejecutarConsulta('UPDATE USUARIO SET version_sesion = 0 WHERE id_usuario = ?', [USUARIOS.ADMINISTRADOR]);
    });

    test('un administrador activo pasa y queda en req.usuario', async () => {
        const res = await request(appPrueba).get('/protegida').set(...bearer(USUARIOS.ADMINISTRADOR));
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toEqual({ idUsuario: 1, rol: 'ADMINISTRADOR' });
    });
});

describe('autorizar con permisos de la BD (SC-002)', () => {
    test('SC-002: un paciente sin roles.crear responde 403 SIN_PERMISO', async () => {
        esperarError(await request(appPrueba).get('/protegida').set(...bearer(USUARIOS.PACIENTE)), 403, 'SIN_PERMISO');
    });

    test('FR-016: un permiso retirado en la BD se pierde en la siguiente petición (mismo token)', async () => {
        const token = firmarToken(USUARIOS.RECEPCIONISTA);
        const pedir = () => request(appPrueba).get('/protegida').set('Authorization', `Bearer ${token}`);

        await db.ejecutarConsulta(
            "INSERT INTO ROL_PERMISO (id_rol, id_permiso) SELECT 2, id_permiso FROM PERMISO WHERE nombre = 'roles.crear'"
        );
        expect((await pedir()).status).toBe(200);

        await db.ejecutarConsulta(
            "DELETE rp FROM ROL_PERMISO rp JOIN PERMISO p ON p.id_permiso = rp.id_permiso WHERE rp.id_rol = 2 AND p.nombre = 'roles.crear'"
        );
        esperarError(await pedir(), 403, 'SIN_PERMISO');
    });

    test('un usuario INACTIVO responde 401 SESION_INVALIDA', async () => {
        await db.ejecutarConsulta("UPDATE USUARIO SET estado = 'INACTIVO' WHERE id_usuario = ?", [USUARIOS.ESPECIALISTA]);
        esperarError(await request(appPrueba).get('/protegida').set(...bearer(USUARIOS.ESPECIALISTA)), 401, 'SESION_INVALIDA');
    });

    test('RN-03: un usuario cuyo rol está INACTIVO responde 401 SESION_INVALIDA', async () => {
        await db.ejecutarConsulta("UPDATE ROL SET estado = 'INACTIVO' WHERE id_rol = 4");
        esperarError(await request(appPrueba).get('/protegida').set(...bearer(USUARIOS.PACIENTE)), 401, 'SESION_INVALIDA');
    });
});
