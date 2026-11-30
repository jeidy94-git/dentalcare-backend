/**
 * Puertos hacia las specs 004, 005, 006, 009 y 010 (spec 008 · research R-01).
 * Contrato: specs/008-citas/contracts/integracion-004-005-006.md
 */
jest.mock('../../src/models/integracion.model');

const modelo = require('../../src/models/integracion.model');
const { puertos, configurar, restaurar, CONTRATOS } = require('../../src/integraciones');

beforeEach(() => {
    jest.resetAllMocks();
    restaurar();
});

describe('configurar / restaurar (R-01)', () => {
    test('una spec dueña reemplaza la implementación de su puerto', async () => {
        configurar('alertas', { dePaciente: async () => [{ tipo: 'ALERGIA', descripcion: 'Lidocaína' }] });
        expect(await puertos.alertas.dePaciente(1)).toEqual([{ tipo: 'ALERGIA', descripcion: 'Lidocaína' }]);
        restaurar('alertas');
        expect(await puertos.alertas.dePaciente(1)).toEqual([]);
    });

    test('un puerto desconocido o una implementación incompleta -> error', () => {
        expect(() => configurar('facturas', {})).toThrow(/desconocido/);
        expect(() => configurar('especialistas', { obtener: async () => null })).toThrow(/idPorUsuario/);
    });

    test('los contratos declaran los métodos de cada puerto', () => {
        expect(CONTRATOS.agenda).toEqual(['franjasDelDia']);
        expect(Object.keys(CONTRATOS).sort()).toEqual(['agenda', 'alertas', 'cobros', 'especialistas', 'pacientes']);
    });
});

describe('implementaciones por defecto', () => {
    test('RNF-SAF-01: sin la spec 006/009 no hay alertas; sin la 010 ninguna cita está cobrada', async () => {
        expect(await puertos.alertas.dePaciente(1)).toEqual([]);
        expect(await puertos.cobros.estadoCobro(1)).toEqual({ cobrada: false });
    });

    test('FR-003: una novedad VIGENTE reemplaza el horario del día', async () => {
        modelo.novedadVigente.mockResolvedValue({ horaEntrada: '08:00', horaSalida: '11:00' });
        expect(await puertos.agenda.franjasDelDia(1, '2026-12-04')).toEqual([{ horaInicio: '08:00', horaFin: '11:00' }]);
        expect(modelo.franjasHorario).not.toHaveBeenCalled();
    });

    test('FR-003: sin novedad, las franjas activas del día de la semana (1 = lunes)', async () => {
        modelo.novedadVigente.mockResolvedValue(null);
        modelo.franjasHorario.mockResolvedValue([{ horaInicio: '08:00', horaFin: '12:00' }]);
        expect(await puertos.agenda.franjasDelDia(1, '2026-12-07')).toEqual([{ horaInicio: '08:00', horaFin: '12:00' }]);
        expect(modelo.franjasHorario).toHaveBeenCalledWith(1, 1);
    });

    test('especialistas y pacientes delegan en el modelo de integración', async () => {
        modelo.especialistaPorId.mockResolvedValue({ idEspecialista: 1, estado: 'ACTIVO' });
        modelo.pacienteIdPorUsuario.mockResolvedValue(1);
        expect(await puertos.especialistas.obtener(1)).toEqual({ idEspecialista: 1, estado: 'ACTIVO' });
        expect(await puertos.pacientes.idPorUsuario(16)).toBe(1);
    });
});
