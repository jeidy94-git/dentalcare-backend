/**
 * Cartera contra MySQL real · spec 010 · HU-88 (FR-023, FR-024, FR-025).
 * Semilla: CB-000004 (Carolina) con las cuotas 5 y 6 VENCIDAS y el plan 2 EN_MORA. Las demás fechas se
 * fijan relativas a hoy para que las pruebas no caduquen.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const correo = require('../../src/services/correo.service');
const cartera = require('../../src/services/cartera.service');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { ahoraBogota, sumarDias, diasEntre } = require('../../src/utils/fechas');

const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const ESPECIALISTA = bearer(USUARIOS.ESPECIALISTA);
const HOY = ahoraBogota().fecha;
const AYER = sumarDias(HOY, -1);

const api = {
    get: (url, auth = RECEPCION) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = RECEPCION) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
};
const fechaCuota = (idCuota, fecha) => db.ejecutarConsulta('UPDATE CUOTA SET fecha_vencimiento = ? WHERE id_cuota = ?', [fecha, idCuota]);
const estadoCuota = async (idCuota) => (await db.ejecutarConsulta('SELECT estado FROM CUOTA WHERE id_cuota = ?', [idCuota]))[0].estado;
const estadoPlan = async (idPlan) => (await db.ejecutarConsulta('SELECT estado FROM PLAN_PAGO WHERE id_plan_pago = ?', [idPlan]))[0].estado;

afterAll(async () => {
    await db.cerrarConexion();
});

describe('US11 · pagos pendientes (HU-88)', () => {
    beforeAll(async () => {
        await recrearBaseDePruebas();
        // Plan 1 (CB-000003, Andrés): la cuota 2 vence hoy y la 3 dentro de un mes; la 4 lejos.
        await fechaCuota(2, HOY);
        await fechaCuota(3, sumarDias(HOY, 30));
        await fechaCuota(4, sumarDias(HOY, 60));
        // La cuota 7 (plan 2) queda en el futuro.
        await fechaCuota(7, sumarDias(HOY, 10));
    });

    test('HU-88 esc.1 / FR-023: las que vencen hoy y las vencidas con paciente, celular, valor, días de mora y saldo', async () => {
        const res = await api.get('/cuotas');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.map((q) => q.idCuota)).toEqual([5, 6, 2]);
        expect(res.body.data[0]).toEqual({
            idCuota: 5, numero: 1, fechaVencimiento: '2026-11-10', valor: 100000, valorPagado: 0, pendiente: 100000, estado: 'VENCIDA',
            diasMora: diasEntre('2026-11-10', HOY),
            plan: { idPlanPago: 2, numeroCuotas: 3, saldo: 300000, estado: 'EN_MORA' },
            cobro: { idCobro: 4, numero: 'CB-000004' },
            paciente: { idPaciente: 2, nombre: 'Carolina', apellido: 'Villa', celular: '3001110002', correo: 'carolina.villa@hotmail.com' },
        });
        expect(res.body.data[2]).toMatchObject({ idCuota: 2, estado: 'PENDIENTE', diasMora: 0, plan: { saldo: 1500000 } });
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 3 });
    });

    test('filtros: venceHasta amplía la ventana; estado elige; inválidos -> 422; especialista -> 403', async () => {
        const mes = await api.get(`/cuotas?venceHasta=${sumarDias(HOY, 30)}`);
        expect(mes.body.data.map((q) => q.idCuota)).toEqual([5, 6, 2, 7, 3]);
        expect((await api.get('/cuotas?estado=VENCIDA')).body.data.map((q) => q.idCuota)).toEqual([5, 6]);
        expect((await api.get(`/cuotas?estado=PAGADA&venceHasta=${sumarDias(HOY, 400)}`)).body.data.map((q) => q.idCuota)).toEqual([1]);
        esperarError(await api.get('/cuotas?estado=X'), 422, 'VALIDACION');
        esperarError(await api.get('/cuotas?venceHasta=mañana'), 422, 'VALIDACION');
        esperarError(await api.get('/cuotas', ESPECIALISTA), 403, 'SIN_PERMISO');
    });

    test('HU-88 esc.2 / FR-024: una cuota vencida ayer pasa a VENCIDA y el plan a EN_MORA; la pasada es idempotente', async () => {
        await fechaCuota(2, AYER);
        expect(await cartera.actualizarMora(HOY)).toEqual({ cuotasVencidas: 1, planesEnMora: 1 });
        expect(await estadoCuota(2)).toBe('VENCIDA');
        expect(await estadoPlan(1)).toBe('EN_MORA');
        expect(await cartera.actualizarMora(HOY)).toEqual({ cuotasVencidas: 0, planesEnMora: 0 });

        const abono = await api.post('/planes-pago/1/abonos', { metodo: 'EFECTIVO', valor: 500000 });
        expect(abono.body.data).toMatchObject({ estadoPlan: 'VIGENTE', aplicado: [{ numeroCuota: 2, valor: 500000 }] });
    });

    test('HU-88 esc.3 / FR-025: «Recordar» envía un correo con el valor y la fecha de la cuota', async () => {
        correo.vaciarBandeja();
        const res = await api.post('/cuotas/6/recordatorio');
        expect(res.status).toBe(201);
        expect(res.body.data).toEqual({
            enviado: true, para: 'carolina.villa@hotmail.com',
            cuota: { idCuota: 6, numero: 2, pendiente: 100000, fechaVencimiento: '2026-11-25' },
        });
        const [mensaje] = correo.bandeja();
        expect(mensaje).toMatchObject({ para: 'carolina.villa@hotmail.com', asunto: 'Recordatorio de pago: cuota 2 del cobro CB-000004' });
        expect(mensaje.texto).toContain('$ 100.000');
        expect(mensaje.texto).toContain('2026-11-25');
        const [log] = await db.ejecutarConsulta("SELECT * FROM LOG_AUDITORIA WHERE accion = 'RECORDAR_CUOTA' AND id_entidad = 6");
        expect(log).toBeDefined();
    });

    test('cuota pagada -> 409; inexistente -> 404; correo caído -> 503; sin cobros.crear -> 403', async () => {
        esperarError(await api.post('/cuotas/1/recordatorio'), 409, 'CUOTA_PAGADA');
        esperarError(await api.post('/cuotas/999/recordatorio'), 404, 'CUOTA_NO_EXISTE');
        const espia = jest.spyOn(correo, 'enviar').mockRejectedValueOnce(new Error('SMTP caído'));
        esperarError(await api.post('/cuotas/5/recordatorio'), 503, 'CORREO_NO_ENVIADO');
        espia.mockRestore();
        esperarError(await api.post('/cuotas/5/recordatorio', {}, ESPECIALISTA), 403, 'SIN_PERMISO');
    });

    test('las cuotas de un plan anulado no aparecen ni se recuerdan', async () => {
        await api.patch('/cobros/4/anulacion', { motivo: 'Paciente desiste', devolucion: { metodo: 'EFECTIVO', valor: 50000 } });
        const ids = (await api.get('/cuotas')).body.data.map((q) => q.idCuota);
        expect(ids).not.toContain(5);
        expect(ids).not.toContain(6);
        esperarError(await api.post('/cuotas/5/recordatorio'), 409, 'PLAN_NO_VIGENTE');
    });
});
