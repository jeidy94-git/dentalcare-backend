/**
 * cartera.service con el modelo, el correo y los puertos simulados, y el reloj inyectado (sin MySQL).
 * Spec 010 · HU-88 (FR-023, FR-024, FR-025).
 */
jest.mock('../../src/models/plan-pago.model');
jest.mock('../../src/services/correo.service', () => ({ enviar: jest.fn() }));
jest.mock('../../src/services/auditoria.service', () => ({ registrar: jest.fn(), ACCIONES: { RECORDAR_CUOTA: 'RECORDAR_CUOTA' } }));
jest.mock('../../src/integraciones', () => ({
    puertos: { pacientes: { obtener: jest.fn(), obtenerVarios: jest.fn() } },
}));

const planModel = require('../../src/models/plan-pago.model');
const correo = require('../../src/services/correo.service');
const auditoria = require('../../src/services/auditoria.service');
const { puertos } = require('../../src/integraciones');
const cartera = require('../../src/services/cartera.service');

const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const CUOTA = {
    idCuota: 6, idPlanPago: 2, numero: 2, fechaVencimiento: '2026-11-25', valor: 10000000, valorPagado: 0, pendiente: 10000000, estado: 'VENCIDA',
    plan: { idPlanPago: 2, estado: 'EN_MORA', saldo: 30000000, numeroCuotas: 3 }, cobro: { idCobro: 4, numero: 'CB-000004' }, idPaciente: 2,
};
const CAROLINA = { idPaciente: 2, nombre: 'Carolina', apellido: 'Villa', correo: 'carolina.villa@hotmail.com', celular: '3001110002' };

beforeEach(() => {
    jest.resetAllMocks();
    // 2026-11-29 00:30 en Bogotá (05:30 UTC): el "hoy" de la cartera es el de Bogotá, no el de UTC.
    cartera.ahora = () => new Date('2026-11-29T05:30:00Z');
    planModel.marcarVencidas.mockResolvedValue(0);
    planModel.marcarEnMora.mockResolvedValue(0);
});

describe('FR-024 · pasada de mora', () => {
    test('usa la fecha de Bogotá y devuelve cuántas cambió', async () => {
        planModel.marcarVencidas.mockResolvedValue(2);
        planModel.marcarEnMora.mockResolvedValue(1);
        expect(await cartera.actualizarMora()).toEqual({ cuotasVencidas: 2, planesEnMora: 1 });
        expect(planModel.marcarVencidas).toHaveBeenCalledWith('2026-11-29');
    });
});

describe('FR-023 · pagos pendientes', () => {
    test('corre la pasada antes de listar, calcula los días de mora y trae los pacientes en una sola llamada', async () => {
        planModel.cuotasPendientes.mockResolvedValue([CUOTA]);
        planModel.contarPendientes.mockResolvedValue(1);
        puertos.pacientes.obtenerVarios.mockResolvedValue(new Map([[2, CAROLINA]]));
        const r = await cartera.pendientes({});
        expect(planModel.marcarVencidas).toHaveBeenCalledWith('2026-11-29');
        expect(planModel.cuotasPendientes).toHaveBeenCalledWith({ estados: ['PENDIENTE', 'VENCIDA'], venceHasta: '2026-11-29', limit: 10, offset: 0 });
        expect(puertos.pacientes.obtenerVarios).toHaveBeenCalledWith([2]);
        expect(r.data[0]).toMatchObject({ diasMora: 4, pendiente: 100000, plan: { saldo: 300000 }, paciente: { celular: '3001110002' } });
        await rechaza(cartera.pendientes({ estado: 'PENDIENTE,OTRA' }), 422, 'VALIDACION');
    });
});

describe('FR-025 · recordatorio', () => {
    test('el correo lleva el valor pendiente, la fecha y el saldo; queda en la bitácora', async () => {
        planModel.buscarCuota.mockResolvedValue(CUOTA);
        puertos.pacientes.obtener.mockResolvedValue(CAROLINA);
        const r = await cartera.recordar(6, { idUsuario: 2 });
        expect(r).toMatchObject({ enviado: true, para: 'carolina.villa@hotmail.com' });
        const [mensaje] = correo.enviar.mock.calls[0];
        expect(mensaje.texto).toContain('por $ 100.000');
        expect(mensaje.texto).toContain('venció el 2026-11-25');
        expect(mensaje.texto).toContain('$ 300.000');
        expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'RECORDAR_CUOTA', idEntidad: 6, idUsuario: 2 }));
    });

    test('sin correo -> 409; correo caído -> 503 sin bitácora', async () => {
        planModel.buscarCuota.mockResolvedValue(CUOTA);
        puertos.pacientes.obtener.mockResolvedValue({ ...CAROLINA, correo: null });
        await rechaza(cartera.recordar(6), 409, 'PACIENTE_SIN_CORREO');
        puertos.pacientes.obtener.mockResolvedValue(CAROLINA);
        correo.enviar.mockRejectedValue(new Error('SMTP'));
        await rechaza(cartera.recordar(6), 503, 'CORREO_NO_ENVIADO');
        expect(auditoria.registrar).not.toHaveBeenCalled();
    });
});
