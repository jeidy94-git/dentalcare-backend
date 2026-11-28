/**
 * Portal del paciente · Mis pagos contra MySQL real · spec 010 · HU-85 (FR-016, RNF-PRI-03).
 * Andrés (usuario 16) es el paciente 1: CB-000001, CB-000003 (plan) y CB-000005 (anulado).
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ANDRES = bearer(USUARIOS.PACIENTE);
const CAROLINA = bearer(17);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);

const get = (url, auth = ANDRES) => request(app).get(`/api/v1${url}`).set(...auth);

beforeAll(recrearBaseDePruebas);
afterAll(async () => {
    await db.cerrarConexion();
});

describe('US8 · GET /pacientes/me/cobros (HU-85)', () => {
    test('HU-85 esc.1 / FR-016: solo sus cobros con tratamientos, total, pagado, saldo y próximas cuotas', async () => {
        const res = await get('/pacientes/me/cobros');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.map((c) => c.numero)).toEqual(['CB-000005', 'CB-000001', 'CB-000003']);
        const plan = res.body.data.find((c) => c.numero === 'CB-000003');
        expect(plan).toMatchObject({ total: 2400000, pagado: 900000, saldo: 1500000, estado: 'PENDIENTE', anulado: false });
        expect(plan.tratamientos).toEqual(['Diseño de sonrisa', 'Tratamiento de conducto', 'Resina estética', 'Valoración general']);
        expect(plan.proximasCuotas).toEqual([
            { numero: 2, fechaVencimiento: '2026-12-15', pendiente: 500000, estado: 'PENDIENTE' },
            { numero: 3, fechaVencimiento: '2027-01-15', pendiente: 500000, estado: 'PENDIENTE' },
            { numero: 4, fechaVencimiento: '2027-02-15', pendiente: 500000, estado: 'PENDIENTE' },
        ]);
        expect(res.body.data.find((c) => c.numero === 'CB-000005')).toMatchObject({ anulado: true, saldo: 0, proximasCuotas: [] });
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 3 });
        expect((await get('/pacientes/me/cobros', CAROLINA)).body.data.map((c) => c.numero)).toEqual(['CB-000002', 'CB-000004']);
    });

    test('HU-85 esc.2: sin acciones de anulación ni eliminación; las rutas del personal le responden 403', async () => {
        const res = await get('/pacientes/me/cobros');
        for (const cobro of res.body.data) expect(cobro.acciones).toEqual({ pdf: true, anular: false });
        esperarError(await request(app).patch('/api/v1/cobros/1/anulacion').set(...ANDRES).send({ motivo: 'Quiero anularlo' }), 403, 'SIN_PERMISO');
        esperarError(await get('/cobros'), 403, 'SIN_PERMISO');
        esperarError(await get('/cobros/1'), 403, 'SIN_PERMISO');
    });

    test('RNF-PRI-03: el personal no usa este portal; el portal de citas de la 008 sigue funcionando', async () => {
        esperarError(await get('/pacientes/me/cobros', RECEPCION), 403, 'SIN_PERMISO');
        expect((await get('/pacientes/me/citas')).status).toBe(200);
        esperarError(await request(app).get('/api/v1/pacientes/me/cobros'), 401, 'TOKEN_REQUERIDO');
    });
});

describe('Contrato 010 §4 · cobroService.dePaciente (para la spec 006)', () => {
    test('cobros de un paciente y su saldo total sin anulados', async () => {
        const cobroService = require('../../src/services/cobro.service');
        const r = await cobroService.dePaciente(1);
        expect(r.cobros.map((c) => c.numero)).toEqual(['CB-000005', 'CB-000001', 'CB-000003']);
        expect(r.saldoTotal).toBe(1500000);
    });
});
