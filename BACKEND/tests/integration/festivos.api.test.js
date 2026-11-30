/** GET /api/v1/citas/festivos contra la app real (spec 008 · FR-027, RN-28). En pruebas FESTIVOS_MODO=local. */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { ahoraBogota } = require('../../src/utils/fechas');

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
