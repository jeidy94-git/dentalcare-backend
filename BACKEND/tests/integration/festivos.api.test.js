/** GET /api/v1/citas/festivos contra la app real (spec 008 · FR-027, RN-28). En pruebas FESTIVOS_MODO=local. */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { ahoraBogota } = require('../../src/utils/fechas');
const servicioFestivos = require('../../src/services/festivos.service');

const festivos = (consulta, auth = bearer(USUARIOS.RECEPCIONISTA)) => request(app).get(`/api/v1/citas/festivos${consulta}`).set(...auth);

beforeAll(recrearBaseDePruebas);
afterAll(async () => {
    await db.cerrarConexion();
});

describe('US16 · calendario de festivos (FR-027)', () => {
    test('FR-027 / RN-28: los 18 festivos de ley de 2026, con Navidad, y la fuente usada', async () => {
        const res = await festivos('?anio=2026');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({ anio: 2026, fuente: 'calculo-local', ajustes: { excluidos: [], incluidos: [] } });
        expect(res.body.data.festivos).toHaveLength(18);
        expect(res.body.data.festivos).toContainEqual({ fecha: '2026-12-25', nombre: 'Navidad' });
    });

    test('FR-027: sin anio usa el año actual', async () => {
        expect((await festivos('')).body.data.anio).toBe(Number(ahoraBogota().fecha.slice(0, 4)));
    });

    test('FR-027: un año fuera de 2000–2100 -> 422; sin token -> 401', async () => {
        esperarError(await festivos('?anio=1990'), 422, 'VALIDACION');
        esperarError(await request(app).get('/api/v1/citas/festivos'), 401, 'TOKEN_REQUERIDO');
    });

    test('FR-027: un paciente también consulta el calendario', async () => {
        expect((await festivos('?anio=2027', bearer(USUARIOS.PACIENTE))).status).toBe(200);
    });
});

describe('spec 013 · fallas de Nager.Date en GET /citas/festivos (fetch simulado)', () => {
    let fetchSimulado;
    beforeEach(() => {
        servicioFestivos.limpiarCache();
        process.env.FESTIVOS_MODO = 'api';
        fetchSimulado = jest.spyOn(global, 'fetch');
    });
    afterEach(() => {
        fetchSimulado.mockRestore();
        process.env.FESTIVOS_MODO = 'local';
    });

    test('FR-002: tiempo agotado -> 504 PROVEEDOR_TIEMPO_AGOTADO con el sobre C3', async () => {
        fetchSimulado.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
        const res = await festivos('?anio=2026');
        esperarError(res, 504, 'PROVEEDOR_TIEMPO_AGOTADO');
        expect(res.body.error.details).toMatchObject({ proveedor: 'Nager.Date' });
    });

    test('FR-002: sin conexión -> 503 PROVEEDOR_NO_DISPONIBLE; un 503 del proveedor reenvía Retry-After', async () => {
        fetchSimulado.mockRejectedValueOnce(new TypeError('fetch failed'));
        esperarError(await festivos('?anio=2026'), 503, 'PROVEEDOR_NO_DISPONIBLE');

        fetchSimulado.mockResolvedValueOnce({ ok: false, status: 503, headers: new Headers({ 'Retry-After': '60' }), json: async () => ({}) });
        const res = await festivos('?anio=2026');
        esperarError(res, 503, 'PROVEEDOR_NO_DISPONIBLE');
        expect(res.headers['retry-after']).toBe('60');
    });

    test('FR-002: formato inesperado -> 502 PROVEEDOR_RESPUESTA_INVALIDA', async () => {
        fetchSimulado.mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ mensaje: 'no es un arreglo' }) });
        esperarError(await festivos('?anio=2026'), 502, 'PROVEEDOR_RESPUESTA_INVALIDA');
    });

    test('FR-003: respaldo=local acepta el cálculo local (200) e informa el error del proveedor', async () => {
        fetchSimulado.mockRejectedValueOnce(new DOMException('timeout', 'TimeoutError'));
        const res = await festivos('?anio=2026&respaldo=local');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({ fuente: 'calculo-local', errorProveedor: { status: 504, code: 'PROVEEDOR_TIEMPO_AGOTADO' } });
        expect(res.body.data.festivos).toHaveLength(18);
    });

    test('FR-003: respaldo con otro valor -> 422 VALIDACION (sin llamar al proveedor)', async () => {
        esperarError(await festivos('?anio=2026&respaldo=siempre'), 422, 'VALIDACION');
        expect(fetchSimulado).not.toHaveBeenCalled();
    });
});
