/**
 * Cálculos puros de plan-pago.service (spec 010 · FR-019, RN-21 · research R-06, R-07) y reglas de
 * crear/abonar con modelos simulados (sin MySQL).
 */
jest.mock('../../src/models/cobro.model');
jest.mock('../../src/models/plan-pago.model');
jest.mock('../../src/services/auditoria.service', () => ({ registrar: jest.fn(), ACCIONES: {} }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));

const cobroModel = require('../../src/models/cobro.model');
const planModel = require('../../src/models/plan-pago.model');
const db = require('../../src/config/database');
const planPago = require('../../src/services/plan-pago.service');

const { calcularCuotas, aplicarAbono, estadoPlan, vencimiento } = planPago;
const TX = { ejecutarConsulta: jest.fn() };
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const valores = (cuotas) => cuotas.map((q) => q.valor / 100);

beforeEach(() => {
    jest.resetAllMocks();
    planPago.ahora = () => new Date('2026-11-28T15:00:00Z'); // 10:00 en Bogotá
    db.transaccion.mockImplementation(async (cb) => cb(TX));
});

describe('calcularCuotas (FR-019)', () => {
    test('HU-86 esc.1: 2.000.000 en 4 -> 4 cuotas de 500.000', () => {
        expect(valores(calcularCuotas({ saldo: 200000000, numeroCuotas: 4, periodicidad: 'MENSUAL', fechaPrimeraCuota: '2026-12-15' })))
            .toEqual([500000, 500000, 500000, 500000]);
    });

    test('FR-019: 1.000.000 en 3 -> 333.333, 333.333 y 333.334 (pesos enteros, la última ajusta)', () => {
        expect(valores(calcularCuotas({ saldo: 100000000, numeroCuotas: 3, periodicidad: 'MENSUAL', fechaPrimeraCuota: '2026-12-15' })))
            .toEqual([333333, 333333, 333334]);
    });

    test('FR-019: los centavos van a la última; la suma siempre es el saldo', () => {
        const cuotas = calcularCuotas({ saldo: 100000050, numeroCuotas: 2, periodicidad: 'QUINCENAL', fechaPrimeraCuota: '2026-12-01' });
        expect(cuotas.map((q) => q.valor)).toEqual([50000000, 50000050]);
        expect(cuotas.reduce((t, q) => t + q.valor, 0)).toBe(100000050);
    });

    test('R-06: quincenal +15 días; mensual desde el 31 recorta sin arrastrar', () => {
        expect(calcularCuotas({ saldo: 300000, numeroCuotas: 3, periodicidad: 'QUINCENAL', fechaPrimeraCuota: '2026-12-20' }).map((q) => q.fechaVencimiento))
            .toEqual(['2026-12-20', '2027-01-04', '2027-01-19']);
        expect(calcularCuotas({ saldo: 300000, numeroCuotas: 3, periodicidad: 'MENSUAL', fechaPrimeraCuota: '2027-01-31' }).map((q) => q.fechaVencimiento))
            .toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
        expect(vencimiento('2026-11-28', 'MENSUAL', 1)).toBe('2026-12-28');
    });
});

describe('aplicarAbono y estadoPlan (RN-21)', () => {
    const cuotas = () => [
        { idCuota: 12, numero: 2, valor: 50000000, valorPagado: 0, estado: 'PENDIENTE' },
        { idCuota: 11, numero: 1, valor: 50000000, valorPagado: 0, estado: 'VENCIDA' },
        { idCuota: 13, numero: 3, valor: 50000000, valorPagado: 0, estado: 'PENDIENTE' },
    ];

    test('HU-87 esc.2: 700.000 cubre la más antigua (aunque esté vencida) y abona 200.000 a la siguiente', () => {
        expect(aplicarAbono(cuotas(), 70000000)).toEqual([
            { idCuota: 11, numero: 1, valor: 50000000, valorPagado: 50000000, estado: 'PAGADA' },
            { idCuota: 12, numero: 2, valor: 20000000, valorPagado: 20000000, estado: 'PENDIENTE' },
        ]);
    });

    test('una cuota parcial vencida sigue VENCIDA; las pagadas se saltan', () => {
        const lista = cuotas();
        lista[1].valorPagado = 10000000;
        expect(aplicarAbono(lista, 10000000)).toEqual([{ idCuota: 11, numero: 1, valor: 10000000, valorPagado: 20000000, estado: 'VENCIDA' }]);
        lista[1].estado = 'PAGADA';
        expect(aplicarAbono(lista, 10000000)[0].numero).toBe(2);
    });

    test('estado del plan: saldo 0 -> PAGADO; con vencidas -> EN_MORA; si no -> VIGENTE', () => {
        expect(estadoPlan(0, [{ estado: 'VENCIDA' }])).toBe('PAGADO');
        expect(estadoPlan(100, [{ estado: 'VENCIDA' }, { estado: 'PENDIENTE' }])).toBe('EN_MORA');
        expect(estadoPlan(100, [{ estado: 'PAGADA' }, { estado: 'PENDIENTE' }])).toBe('VIGENTE');
    });
});

describe('crear y abonar con modelos simulados', () => {
    const PLAN = { idPlanPago: 1, idCobro: 3, saldo: 200000000, estado: 'VIGENTE', cobro: { estado: 'PENDIENTE' } };

    test('HU-86: el saldo no alcanza para tantas cuotas -> 422; fecha por defecto un período después de hoy', async () => {
        cobroModel.bloquearCobro.mockResolvedValue({ idCobro: 3, estado: 'PENDIENTE', formaPago: 'PLAN_PAGO', total: 1000 }); // $ 10: no alcanza para 12 cuotas de pesos enteros
        planModel.deCobro.mockResolvedValue(null);
        await rechaza(planPago.crear(3, { numeroCuotas: 12, periodicidad: 'MENSUAL' }), 422, 'VALIDACION');

        cobroModel.bloquearCobro.mockResolvedValue({ idCobro: 3, estado: 'PENDIENTE', formaPago: 'PLAN_PAGO', total: 120000000 });
        planModel.insertarPlan.mockResolvedValue(9);
        planModel.buscarPorId.mockResolvedValue(null); // obtener() final -> 404 (no interesa aquí)
        await rechaza(planPago.crear(3, { numeroCuotas: 2, periodicidad: 'QUINCENAL' }), 404, 'PLAN_NO_EXISTE');
        expect(planModel.insertarPlan).toHaveBeenCalledWith(expect.objectContaining({ fechaPrimeraCuota: '2026-12-13', saldo: 120000000 }), TX);
        expect(cobroModel.insertarPago).not.toHaveBeenCalled(); // sin cuota inicial no hay pago
    });

    test('RN-21: un abono mayor que el saldo -> 422 antes de escribir nada; plan pagado -> 409', async () => {
        planModel.bloquearPlan.mockResolvedValue(PLAN);
        await rechaza(planPago.abonar(1, { metodo: 'EFECTIVO', valor: 2000000.01 }), 422, 'ABONO_MAYOR_AL_SALDO');
        expect(cobroModel.insertarPago).not.toHaveBeenCalled();
        planModel.bloquearPlan.mockResolvedValue({ ...PLAN, estado: 'PAGADO' });
        await rechaza(planPago.abonar(1, { metodo: 'EFECTIVO', valor: 1000 }), 409, 'PLAN_NO_VIGENTE');
        await rechaza(planPago.abonar(1, { metodo: 'EFECTIVO' }), 422, 'VALIDACION');
    });

    test('FR-021: el abono que deja el saldo en 0 marca el plan y el cobro PAGADOS', async () => {
        planModel.bloquearPlan.mockResolvedValue({ ...PLAN, saldo: 50000000 });
        planModel.cuotasDe.mockResolvedValue([{ idCuota: 4, numero: 4, valor: 50000000, valorPagado: 0, estado: 'VENCIDA' }]);
        cobroModel.insertarPago.mockResolvedValue(77);
        cobroModel.buscarPago.mockResolvedValue({ idPago: 77, idCobro: 3, concepto: 'ABONO', metodo: 'EFECTIVO', valor: 50000000, referencia: null, fecha: 'x' });
        const r = await planPago.abonar(1, { metodo: 'EFECTIVO', valor: 500000 });
        expect(r).toMatchObject({ saldo: 0, estadoPlan: 'PAGADO', estadoCobro: 'PAGADO', comprobante: '/api/v1/pagos/77/pdf' });
        expect(planModel.actualizarPlan).toHaveBeenCalledWith(1, { saldo: 0, estado: 'PAGADO' }, TX);
        expect(cobroModel.cambiarEstado).toHaveBeenCalledWith(3, 'PAGADO', TX);
        expect(planModel.cuotasDe).toHaveBeenCalledWith(1, TX, { bloquear: true });
    });
});
