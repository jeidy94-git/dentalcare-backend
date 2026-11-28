/** recordatorio.service · recordatorio 24 h antes (spec 008 · HU-70, FR-024, FR-025 · research R-11). */
jest.mock('../../src/models/cita.model');
jest.mock('../../src/services/correo.service', () => ({ enviar: jest.fn() }));

const citaModel = require('../../src/models/cita.model');
const correo = require('../../src/services/correo.service');
const recordatorio = require('../../src/services/recordatorio.service');

const HOY_0900 = new Date('2026-12-13T14:00:00Z'); // domingo 2026-12-13 09:00 en Bogotá
const CITA = {
    idCita: 3, fecha: '2026-12-14', horaInicio: '09:00', horaFin: '09:45', estado: 'PENDIENTE', recordatorioIntentos: 0,
    especialista: { nombre: 'Roberto', apellido: 'Martínez' }, paciente: { nombre: 'Andrés' }, correoPaciente: 'andres@x.co',
};

beforeEach(() => {
    jest.resetAllMocks();
    process.env.CONSULTORIO_DIRECCION = 'Calle 50 # 51-20, Rionegro';
    process.env.RECORDATORIO_ESPERA_MS = '0';
});

describe('enviarPendientes (HU-70)', () => {
    test('HU-70 esc.1 / FR-024: la cita de mañana 09:00 recibe el correo a las 09:00 de hoy y queda ENVIADO', async () => {
        citaModel.pendientesDeRecordatorio.mockResolvedValue([CITA]);
        correo.enviar.mockResolvedValue({ modo: 'consola' });
        const r = await recordatorio.enviarPendientes(HOY_0900);

        expect(citaModel.pendientesDeRecordatorio).toHaveBeenCalledWith('2026-12-14 08:00:00', '2026-12-14 10:00:00');
        const { para, asunto, texto } = correo.enviar.mock.calls[0][0];
        expect(para).toBe('andres@x.co');
        expect(asunto).toMatch(/recordatorio/i);
        expect(texto).toEqual(expect.stringContaining('2026-12-14'));
        expect(texto).toEqual(expect.stringContaining('09:00'));
        expect(texto).toEqual(expect.stringContaining('Roberto Martínez'));
        expect(texto).toEqual(expect.stringContaining('Calle 50 # 51-20, Rionegro'));
        expect(texto).toEqual(expect.stringMatching(/cancelar/i));
        expect(citaModel.marcarRecordatorio).toHaveBeenCalledWith(3, { enviado: true, intentos: 1 });
        expect(r).toEqual({ revisadas: 1, enviados: 1, fallidos: 0 });
    });

    test('HU-70 esc.2 / FR-025: tras 3 intentos fallidos queda marcada para que recepción llame', async () => {
        citaModel.pendientesDeRecordatorio.mockResolvedValue([CITA]);
        correo.enviar.mockRejectedValue(new Error('SMTP caído'));
        const r = await recordatorio.enviarPendientes(HOY_0900);
        expect(correo.enviar).toHaveBeenCalledTimes(3);
        expect(citaModel.marcarRecordatorio).toHaveBeenCalledWith(3, { enviado: false, intentos: 3 });
        expect(r).toEqual({ revisadas: 1, enviados: 0, fallidos: 1 });
    });

    test('FR-025: una cita con 2 intentos previos solo recibe un intento más', async () => {
        citaModel.pendientesDeRecordatorio.mockResolvedValue([{ ...CITA, recordatorioIntentos: 2 }]);
        correo.enviar.mockRejectedValue(new Error('SMTP caído'));
        await recordatorio.enviarPendientes(HOY_0900);
        expect(correo.enviar).toHaveBeenCalledTimes(1);
        expect(citaModel.marcarRecordatorio).toHaveBeenCalledWith(3, { enviado: false, intentos: 3 });
    });

    test('sin citas en la ventana no envía nada', async () => {
        citaModel.pendientesDeRecordatorio.mockResolvedValue([]);
        expect(await recordatorio.enviarPendientes(HOY_0900)).toEqual({ revisadas: 0, enviados: 0, fallidos: 0 });
        expect(correo.enviar).not.toHaveBeenCalled();
    });
});
