const express = require('express');
const request = require('supertest');

const app = require('../../src/config/app');
const manejarErrores = require('../../src/middlewares/manejarErrores');
const ErrorNegocio = require('../../src/utils/ErrorNegocio');
const { esperarContratoC3 } = require('../helpers/contrato');

describe('Arranque de la API (C3)', () => {
    test('GET /api/v1/health responde 200 con el contrato C3', async () => {
        const res = await request(app).get('/api/v1/health');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.estado).toBe('UP');
        expect(res.body.meta).toBeNull();
    });

    test('helmet agrega las cabeceras de seguridad', async () => {
        const res = await request(app).get('/api/v1/health');
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(res.headers['x-powered-by']).toBeUndefined();
    });

    test('una ruta inexistente responde 404 con el contrato C3', async () => {
        const res = await request(app).get('/api/v1/no-existe');
        expect(res.status).toBe(404);
        expect(res.body).toEqual({
            ok: false,
            data: null,
            meta: null,
            error: { code: 'RUTA_NO_EXISTE', message: 'No existe la ruta GET /api/v1/no-existe' },
        });
    });

    test('una ruta fuera de /api/v1 también responde 404', async () => {
        const res = await request(app).get('/health');
        expect(res.status).toBe(404);
        esperarContratoC3(res.body);
    });

    test('un JSON mal formado responde 400', async () => {
        const res = await request(app)
            .post('/api/v1/health')
            .set('Content-Type', 'application/json')
            .send('{"mal":');
        expect(res.status).toBe(400);
        esperarContratoC3(res.body);
        expect(res.body.error.code).toBe('JSON_INVALIDO');
    });
});

describe('Manejador global de errores (C3)', () => {
    const appPrueba = express();
    appPrueba.get('/negocio', () => {
        throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { nombre: 'Obligatorio' });
    });
    appPrueba.get('/conflicto', () => {
        throw new ErrorNegocio(409, 'ROL_DUPLICADO', 'Ya existe');
    });
    appPrueba.get('/token-vencido', () => {
        const e = new Error('jwt expired');
        e.name = 'TokenExpiredError';
        throw e;
    });
    appPrueba.get('/duplicado-mysql', async () => {
        const e = new Error("Duplicate entry 'x' for key 'email'");
        e.code = 'ER_DUP_ENTRY';
        throw e;
    });
    appPrueba.get('/referenciado', async () => {
        const e = new Error('Cannot delete or update a parent row: a foreign key constraint fails');
        e.code = 'ER_ROW_IS_REFERENCED_2';
        throw e;
    });
    appPrueba.get('/inesperado', async () => {
        throw new Error('detalle interno que no debe salir');
    });
    appPrueba.use(manejarErrores);

    test('ErrorNegocio conserva status, código y details', async () => {
        const res = await request(appPrueba).get('/negocio');
        expect(res.status).toBe(422);
        expect(res.body).toEqual({
            ok: false,
            data: null,
            meta: null,
            error: { code: 'VALIDACION', message: 'Hay campos inválidos', details: { nombre: 'Obligatorio' } },
        });
    });

    test('ErrorNegocio sin details no incluye la clave details', async () => {
        const res = await request(appPrueba).get('/conflicto');
        expect(res.status).toBe(409);
        esperarContratoC3(res.body);
        expect(res.body.error).not.toHaveProperty('details');
    });

    test('un token vencido responde 401', async () => {
        const res = await request(appPrueba).get('/token-vencido');
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe('TOKEN_VENCIDO');
    });

    test('un duplicado de MySQL responde 409 sin exponer el SQL', async () => {
        const res = await request(appPrueba).get('/duplicado-mysql');
        expect(res.status).toBe(409);
        esperarContratoC3(res.body);
        expect(JSON.stringify(res.body)).not.toContain('Duplicate entry');
    });

    test('un registro referenciado por otra tabla responde 409 REGISTRO_EN_USO sin exponer el SQL', async () => {
        const res = await request(appPrueba).get('/referenciado');
        expect(res.status).toBe(409);
        esperarContratoC3(res.body);
        expect(res.body.error.code).toBe('REGISTRO_EN_USO');
        expect(JSON.stringify(res.body)).not.toContain('foreign key');
    });

    test('un error inesperado responde 500 sin exponer el mensaje interno', async () => {
        const res = await request(appPrueba).get('/inesperado');
        expect(res.status).toBe(500);
        esperarContratoC3(res.body);
        expect(res.body.error.code).toBe('ERROR_INTERNO');
        expect(JSON.stringify(res.body)).not.toContain('detalle interno');
    });
});
