/**
 * Tablero de indicadores contra MySQL real · spec 012 · HU-91 a HU-96 (contrato: specs/012-tablero-indicadores/contracts/indicadores.api.md).
 * Usa las fechas FIJAS de la semilla de la 010 (deterministas):
 *   CB-000001 2026-11-20 cita 5 (Roberto) trat. 1 ×1 = 50.000, pago EFECTIVO 50.000 el 11-20
 *   CB-000002 2026-11-05 sin cita trat. 3 ×2 = 180.000 − 10.000 = 170.000, pagos EFECTIVO 70.000 + TARJETA 100.000 el 11-05
 *   CB-000003 2026-10-15 plan 2.400.000 (5 ×1, 4 ×2, 3 ×2, 1 ×1), pagos 400.000 EF (10-15) y 500.000 TRF (11-14)
 *   CB-000004 2026-10-26 plan 350.000 (4 ×1), pago 50.000 EF (10-26)
 *   CB-000005 2026-11-20 ANULADO 50.000 con pago EF de 50.000 el 11-20 (RN-24: no suma)
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { ahoraBogota } = require('../../src/utils/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ROBERTO = bearer(USUARIOS.ESPECIALISTA);
const ANDRES = bearer(USUARIOS.PACIENTE);
const get = (url, auth = ADMIN) => request(app).get(`/api/v1${url}`).set(...auth);
const post = (url, body, auth = ADMIN) => request(app).post(`/api/v1${url}`).set(...auth).send(body);

beforeAll(recrearBaseDePruebas);
afterAll(async () => {
    await db.cerrarConexion();
});

describe('Seguridad (research R-01)', () => {
    test('401 sin token; paciente y especialista -> 403 en todos los indicadores', async () => {
        esperarError(await request(app).get('/api/v1/indicadores/ingresos-dia'), 401, 'TOKEN_REQUERIDO');
        for (const ruta of ['tratamientos-por-especialista', 'tratamientos-top', 'ingresos-dia', 'insumos', 'mensual']) {
            esperarError(await get(`/indicadores/${ruta}`, ANDRES), 403, 'SIN_PERMISO');
            esperarError(await get(`/indicadores/${ruta}`, ROBERTO), 403, 'SIN_PERMISO');
        }
    });

    test('la recepción (cobros.ver) ve HU-91..93, pero no HU-95 ni HU-96; seed.sql intacto', async () => {
        for (const ruta of ['tratamientos-por-especialista', 'tratamientos-top', 'ingresos-dia']) {
            expect((await get(`/indicadores/${ruta}`, RECEPCION)).status).toBe(200);
        }
        esperarError(await get('/indicadores/insumos', RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await get('/indicadores/mensual', RECEPCION), 403, 'SIN_PERMISO');
        const rol = (await get('/roles/2/permisos')).body.data.map((g) => g.modulo);
        expect(rol).not.toContain('tablero');
    });
});

describe('HU-91 · tratamientos del día por especialista', () => {
    test('esc.1: cobros del día con cita -> Roberto con 1 tratamiento, destacado', async () => {
        const res = await get('/indicadores/tratamientos-por-especialista?fecha=2026-11-20', RECEPCION);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toEqual({
            fecha: '2026-11-20',
            especialistas: [{ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', tratamientos: 1, cobros: 1, esMayor: true }],
            total: 1, sinDatos: false, mensaje: null,
        });
    });

    test('esc.2: día sin cobros -> 0 y «Sin datos para el periodo»; los cobros sin cita no cuentan', async () => {
        const res = await get('/indicadores/tratamientos-por-especialista?fecha=2026-11-05'); // CB-000002 no tiene cita
        expect(res.body.data).toMatchObject({ total: 0, sinDatos: true, mensaje: 'Sin datos para el periodo' });
        expect(res.body.data.especialistas).toEqual([expect.objectContaining({ idEspecialista: 1, tratamientos: 0, esMayor: false })]);
        esperarError(await get('/indicadores/tratamientos-por-especialista?fecha=2026-02-30'), 422, 'VALIDACION');
    });
});

describe('HU-92 · tratamientos más vendidos del mes', () => {
    test('esc.1: top por cantidad con ingreso bruto (antes del descuento), sin cobros anulados', async () => {
        const nov = await get('/indicadores/tratamientos-top?mes=2026-11', RECEPCION);
        expect(nov.body.data.tratamientos).toEqual([
            { idTratamiento: 3, nombre: 'Resina estética', cantidad: 2, ingresoBruto: 180000 },
            { idTratamiento: 1, nombre: 'Valoración general', cantidad: 1, ingresoBruto: 50000 }, // sin el anulado CB-000005
        ]);
        const oct = await get('/indicadores/tratamientos-top?mes=2026-10');
        expect(oct.body.data.tratamientos.map((t) => [t.nombre, t.cantidad, t.ingresoBruto])).toEqual([
            ['Tratamiento de conducto', 3, 1050000],
            ['Resina estética', 2, 180000],
            ['Diseño de sonrisa', 1, 1500000],
            ['Valoración general', 1, 50000],
        ]);
        expect((await get('/indicadores/tratamientos-top?mes=2026-10&limite=2')).body.data.tratamientos).toHaveLength(2);
        esperarError(await get('/indicadores/tratamientos-top?mes=2026-13'), 422, 'VALIDACION');
    });
});

describe('HU-93 · ingresos del día (SC-002, RN-24)', () => {
    test('esc.1: total por método de pago; el pago del cobro anulado no suma', async () => {
        const res = await get('/indicadores/ingresos-dia?fecha=2026-11-20', RECEPCION);
        expect(res.body.data).toEqual({
            fecha: '2026-11-20', total: 50000, pagos: 1,
            porMetodo: [
                { metodo: 'EFECTIVO', total: 50000, pagos: 1 },
                { metodo: 'TARJETA', total: 0, pagos: 0 },
                { metodo: 'TRANSFERENCIA', total: 0, pagos: 0 },
            ],
            sinDatos: false, mensaje: null,
        });
        expect((await get('/indicadores/ingresos-dia?fecha=2026-11-05')).body.data.porMetodo.map((m) => m.total)).toEqual([70000, 100000, 0]);
    });

    test('esc.2 / FR-003: un cobro de hoy suma al instante y deja de sumar al anularlo', async () => {
        const hoy = ahoraBogota().fecha;
        const antes = (await get('/indicadores/ingresos-dia')).body.data;
        expect(antes.fecha).toBe(hoy);
        const cobro = await post('/cobros', {
            idPaciente: 2, tratamientos: [{ idTratamiento: 3 }], formaPago: 'CONTADO', pagos: [{ metodo: 'TARJETA', valor: 90000, referencia: 'VOUCHER-012' }],
        }, RECEPCION);
        expect(cobro.status).toBe(201);
        const despues = (await get('/indicadores/ingresos-dia')).body.data;
        expect(despues.total).toBe(antes.total + 90000);
        expect(despues.porMetodo[1].total).toBe(antes.porMetodo[1].total + 90000);

        const anulacion = await request(app).patch(`/api/v1/cobros/${cobro.body.data.idCobro}/anulacion`).set(...ADMIN)
            .send({ motivo: 'Prueba del tablero (RN-24)' });
        expect(anulacion.status).toBe(200);
        expect((await get('/indicadores/ingresos-dia')).body.data.total).toBe(antes.total);
    });

    test('SC-002: el total coincide con la suma de los pagos no anulados', async () => {
        const [fila] = await db.ejecutarConsulta(
            `SELECT COALESCE(SUM(p.valor), 0) AS suma FROM PAGO p JOIN COBRO c ON c.id_cobro = p.id_cobro
              WHERE c.estado <> 'ANULADO' AND DATE(p.fecha) = '2026-11-14'`
        );
        expect((await get('/indicadores/ingresos-dia?fecha=2026-11-14')).body.data.total).toBe(Number(fila.suma));
    });
});

describe('HU-94 · tratamientos activos (reutiliza la 007)', () => {
    test('esc.1: GET /tratamientos?estado=activo cuenta solo los activos', async () => {
        const res = await get('/tratamientos?estado=activo', RECEPCION);
        expect(res.status).toBe(200);
        expect(res.body.meta.total).toBe(5); // 6 en la semilla, 1 inactivo
        expect(res.body.data.every((t) => t.estado === 'ACTIVO')).toBe(true);
    });
});

describe('HU-95 · insumos con baja existencia (FR-005)', () => {
    test('más consumidos de la semana y alerta con umbral = mayor entre 5 y su mínimo', async () => {
        const crear = async (nombre, stockMinimo, entrada, consumo) => {
            const { idInsumo } = (await post('/insumos', { nombre, unidad: 'unidad', stockMinimo })).body.data;
            if (entrada) await post(`/insumos/${idInsumo}/movimientos`, { tipo: 'ENTRADA', cantidad: entrada });
            if (consumo) await post(`/insumos/${idInsumo}/movimientos`, { tipo: 'CONSUMO', cantidad: consumo });
            return idInsumo;
        };
        await crear('Guantes', 2, 10, 6); //       4 < max(5, 2) = 5 -> alerta aunque supera su mínimo
        await crear('Resina A2', 10, 20, 12); //   8 < max(5, 10) = 10 -> alerta
        await crear('Gasas', 5, 9, 3); //          6 >= 5 -> sin alerta
        const inactivo = await crear('Algodón', 5, 0, 0);
        await request(app).patch(`/api/v1/insumos/${inactivo}/estado`).set(...ADMIN).send({ estado: 'INACTIVO' });

        const res = await get('/indicadores/insumos');
        expect(res.status).toBe(200);
        expect(res.body.data.masConsumidos.map((i) => [i.nombre, i.consumido])).toEqual([['Resina A2', 12], ['Guantes', 6], ['Gasas', 3]]);
        // del más crítico al menos: a Resina le faltan 2 para su umbral y a Guantes 1
        expect(res.body.data.enAlerta.map((i) => [i.nombre, i.existencia, i.umbral])).toEqual([['Resina A2', 8, 10], ['Guantes', 4, 5]]);
        expect(res.body.data.alerta).toMatch(/^2 insumo\(s\) con baja existencia/);
        esperarError(await get('/indicadores/insumos?desde=2026-11-30&hasta=2026-11-01'), 422, 'VALIDACION');
    });
});

describe('HU-96 · tablero mensual', () => {
    test('esc.1: noviembre de 2026 con ganancias, pagos totales, pagos por especialista y top', async () => {
        const res = await get('/indicadores/mensual?mes=2026-11');
        expect(res.status).toBe(200);
        const d = res.body.data;
        expect(d.ganancias).toEqual({ facturadoNeto: 220000, cobros: 2 }); // CB-000001 + CB-000002 (sin el anulado)
        expect(d.pagosTotales).toEqual({
            total: 720000,
            porMetodo: [
                { metodo: 'EFECTIVO', total: 120000, pagos: 2 },
                { metodo: 'TARJETA', total: 100000, pagos: 1 },
                { metodo: 'TRANSFERENCIA', total: 500000, pagos: 1 },
            ],
        });
        expect(d.pagosPorEspecialista).toEqual([
            { idEspecialista: null, especialista: 'Sin especialista (cobros sin cita)', total: 670000 },
            { idEspecialista: 1, especialista: 'Roberto Martínez', total: 50000 },
        ]);
        expect(d.tratamientosTop.map((t) => t.nombre)).toEqual(['Resina estética', 'Valoración general']);
        expect(d).toMatchObject({ mes: '2026-11', sinDatos: false, mensaje: null });
    });

    test('octubre de 2026: facturado 2.750.000 y recaudado 450.000', async () => {
        const d = (await get('/indicadores/mensual?mes=2026-10')).body.data;
        expect(d.ganancias.facturadoNeto).toBe(2750000);
        expect(d.pagosTotales.total).toBe(450000);
    });

    test('esc.2 / FR-007: un mes sin datos lo indica; mes inválido -> 422', async () => {
        const d = (await get('/indicadores/mensual?mes=2025-01')).body.data;
        expect(d).toMatchObject({
            sinDatos: true, mensaje: 'Sin datos para el periodo', tratamientosTop: [], pagosPorEspecialista: [], insumos: [],
            ganancias: { facturadoNeto: 0, cobros: 0 },
        });
        esperarError(await get('/indicadores/mensual?mes=noviembre'), 422, 'VALIDACION');
    });
});
