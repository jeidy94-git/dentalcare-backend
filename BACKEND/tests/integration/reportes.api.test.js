/** GET /api/v1/reportes/usuarios contra MySQL real · spec 002 · HU-19 (FR-012). */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const reporte = (consulta = '', auth = ADMIN) => request(app).get(`/api/v1/reportes/usuarios${consulta}`).set(...auth);

beforeAll(recrearBaseDePruebas);
afterAll(async () => {
    await db.cerrarConexion();
});

describe('US9 · GET /reportes/usuarios (HU-19)', () => {
    test('HU-19 esc.1 / FR-012: lista con totales por estado y por rol', async () => {
        const res = await reporte();
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        const { usuarios, totales } = res.body.data;
        expect(usuarios).toHaveLength(6);
        expect(totales.total).toBe(6);
        expect(totales.porEstado).toEqual({ ACTIVO: 5, INACTIVO: 1 });
        expect(totales.porRol.find((r) => r.nombreRol === 'ESPECIALISTA')).toEqual({
            idRol: 3,
            nombreRol: 'ESPECIALISTA',
            activos: 1,
            inactivos: 1,
            total: 2,
        });
        expect(JSON.stringify(res.body)).not.toMatch(/contrasena|\$2[aby]\$/i);
    });

    test('HU-19 esc.1: filtrando por rol', async () => {
        const res = await reporte('?rol=4');
        expect(res.body.data.usuarios.map((u) => u.idUsuario)).toEqual([16, 17]);
        expect(res.body.data.filtros).toEqual({ rol: 4, estado: null });
    });

    test('HU-19 esc.1 / FR-012: exportar a CSV dentro del sobre C3', async () => {
        const res = await reporte('?formato=csv');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.tipoContenido).toBe('text/csv;charset=utf-8');
        const lineas = res.body.data.contenido.split('\r\n');
        expect(lineas[0].startsWith('﻿Nombre;Apellido;')).toBe(true);
        expect(lineas).toHaveLength(7);
    });

    test('FR-012: formato=pdf -> 422 FORMATO_NO_SOPORTADO (el PDF lo imprime el frontend)', async () => {
        esperarError(await reporte('?formato=pdf'), 422, 'FORMATO_NO_SOPORTADO');
    });

    test('Solo el Administrador genera el reporte: el Recepcionista -> 403', async () => {
        esperarError(await reporte('', RECEPCION), 403, 'SIN_PERMISO');
    });
});
