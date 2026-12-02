/**
 * Reglas de asistencia.service con modelos y puertos simulados (sin MySQL).
 * Spec 005 · HU-41 · FR-015 (hora del servidor y retraso >= 15 min) y FR-016 (resumen).
 */
jest.mock('../../src/models/asistencia.model');
jest.mock('../../src/models/horario.model');
jest.mock('../../src/models/novedad.model');
jest.mock('../../src/services/especialista.service', () => ({ usos: { registrar: jest.fn() } }));

const asistenciaModel = require('../../src/models/asistencia.model');
const horarioModel = require('../../src/models/horario.model');
const novedadModel = require('../../src/models/novedad.model');
const especialistaService = require('../../src/services/especialista.service');
const { configurar, restaurar } = require('../../src/integraciones');
const asistenciaService = require('../../src/services/asistencia.service');

const registroDeUsos = [...especialistaService.usos.registrar.mock.calls]; // antes de clearAllMocks

const RECEPCION = { idUsuario: 2 };
const ROBERTO = { idUsuario: 3 };
const enHora = (hhmm, fecha = '2026-11-30') => new Date(`${fecha}T${hhmm}:00-05:00`); // 2026-11-30 es lunes
const registro = (extra = {}) => ({
    idAsistencia: 8, idEspecialista: 1, fecha: '2026-11-30', horaLlegada: '08:20', horaSalida: null, minutosRetraso: 20, observacion: null, ...extra,
});
const especialistas = {
    obtener: jest.fn(),
    idPorUsuario: jest.fn(async (idUsuario) => (idUsuario === 3 ? 1 : null)),
    listarActivos: jest.fn(),
};
const agenda = { franjasDelDia: jest.fn() };
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });

beforeAll(() => {
    configurar('especialistas', especialistas);
    configurar('agenda', agenda);
});
afterAll(() => restaurar());

beforeEach(() => {
    jest.clearAllMocks();
    asistenciaService.ahora = () => enHora('08:20');
    especialistas.obtener.mockResolvedValue({ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', estado: 'ACTIVO' });
    especialistas.listarActivos.mockResolvedValue([{ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', estado: 'ACTIVO' }]);
    agenda.franjasDelDia.mockResolvedValue([{ horaInicio: '08:00', horaFin: '12:00' }, { horaInicio: '14:00', horaFin: '18:00' }]);
    asistenciaModel.buscarDelDia.mockResolvedValue(null);
    asistenciaModel.registrarLlegada.mockResolvedValue(8);
    asistenciaModel.registrarSalida.mockResolvedValue(1);
    asistenciaModel.buscarPorId.mockResolvedValue(registro());
});

test('Spec 004 · HU-30: registra el verificador de uso «asistencias»', async () => {
    expect(registroDeUsos).toEqual([['asistencias', expect.any(Function)]]);
    asistenciaModel.deEspecialista.mockResolvedValue([{ idAsistencia: 1, fecha: '2026-11-23' }]);
    expect(await registroDeUsos[0][1](1)).toEqual([{ idAsistencia: 1, fecha: '2026-11-23' }]);
});

describe('HU-41 esc.1 · llegada (FR-015)', () => {
    test('Llegar 20 minutos tarde a la primera franja -> retraso con la hora del servidor', async () => {
        const r = await asistenciaService.registrarLlegada({ idEspecialista: 1, horaLlegada: '07:00' }, RECEPCION);
        expect(asistenciaModel.registrarLlegada).toHaveBeenCalledWith({
            idEspecialista: 1, fecha: '2026-11-30', horaLlegada: '08:20', minutosRetraso: 20, observacion: null, idRegistradoPor: 2,
        });
        expect(r).toMatchObject({ retraso: true, horaProgramada: '08:00', minutosTrabajados: null });
    });

    test('14 minutos tarde no es retraso; 15 sí (límite exacto)', async () => {
        asistenciaService.ahora = () => enHora('08:14');
        await asistenciaService.registrarLlegada({ idEspecialista: 1 }, RECEPCION);
        expect(asistenciaModel.registrarLlegada).toHaveBeenLastCalledWith(expect.objectContaining({ minutosRetraso: 0 }));
        asistenciaService.ahora = () => enHora('08:15');
        await asistenciaService.registrarLlegada({ idEspecialista: 1 }, RECEPCION);
        expect(asistenciaModel.registrarLlegada).toHaveBeenLastCalledWith(expect.objectContaining({ minutosRetraso: 15 }));
    });

    test('Sin horario ese día no hay retraso', async () => {
        agenda.franjasDelDia.mockResolvedValue([]);
        await asistenciaService.registrarLlegada({ idEspecialista: 1 }, RECEPCION);
        expect(asistenciaModel.registrarLlegada).toHaveBeenCalledWith(expect.objectContaining({ minutosRetraso: 0 }));
    });

    test('Ya registrada hoy (o carrera con ER_DUP_ENTRY) -> 409 LLEGADA_YA_REGISTRADA', async () => {
        asistenciaModel.buscarDelDia.mockResolvedValue(registro());
        await rechaza(asistenciaService.registrarLlegada({ idEspecialista: 1 }, RECEPCION), 409, 'LLEGADA_YA_REGISTRADA');
        asistenciaModel.buscarDelDia.mockResolvedValue(null);
        asistenciaModel.registrarLlegada.mockRejectedValue(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));
        await rechaza(asistenciaService.registrarLlegada({ idEspecialista: 1 }, RECEPCION), 409, 'LLEGADA_YA_REGISTRADA');
    });

    test('El especialista registra la suya sin enviar id; la de otro -> 403', async () => {
        await asistenciaService.registrarLlegada({}, ROBERTO);
        expect(asistenciaModel.registrarLlegada).toHaveBeenCalledWith(expect.objectContaining({ idEspecialista: 1, idRegistradoPor: 3 }));
        await rechaza(asistenciaService.registrarLlegada({ idEspecialista: 2 }, ROBERTO), 403, 'SIN_PERMISO');
    });

    test('La recepción debe indicar un especialista existente y activo', async () => {
        await rechaza(asistenciaService.registrarLlegada({}, RECEPCION), 422, 'VALIDACION');
        especialistas.obtener.mockResolvedValue(null);
        await rechaza(asistenciaService.registrarLlegada({ idEspecialista: 9 }, RECEPCION), 404, 'ESPECIALISTA_NO_EXISTE');
        especialistas.obtener.mockResolvedValue({ idEspecialista: 9, estado: 'INACTIVO' });
        await rechaza(asistenciaService.registrarLlegada({ idEspecialista: 9 }, RECEPCION), 409, 'ESPECIALISTA_INACTIVO');
    });
});

describe('HU-41 esc.2 · salida', () => {
    test('Calcula el tiempo trabajado', async () => {
        asistenciaService.ahora = () => enHora('17:50');
        asistenciaModel.buscarDelDia.mockResolvedValue(registro());
        asistenciaModel.buscarPorId.mockResolvedValue(registro({ horaSalida: '17:50' }));
        const r = await asistenciaService.registrarSalida({ idEspecialista: 1 }, RECEPCION);
        expect(asistenciaModel.registrarSalida).toHaveBeenCalledWith(8, '17:50', null);
        expect(r.minutosTrabajados).toBe(570);
    });

    test('Sin llegada -> 409 SIN_LLEGADA; con salida -> 409 SALIDA_YA_REGISTRADA', async () => {
        await rechaza(asistenciaService.registrarSalida({ idEspecialista: 1 }, RECEPCION), 409, 'SIN_LLEGADA');
        asistenciaModel.buscarDelDia.mockResolvedValue(registro({ horaSalida: '17:00' }));
        await rechaza(asistenciaService.registrarSalida({ idEspecialista: 1 }, RECEPCION), 409, 'SALIDA_YA_REGISTRADA');
        asistenciaModel.buscarDelDia.mockResolvedValue(registro());
        asistenciaModel.registrarSalida.mockResolvedValue(0);
        await rechaza(asistenciaService.registrarSalida({ idEspecialista: 1 }, RECEPCION), 409, 'SALIDA_YA_REGISTRADA');
    });
});

describe('HU-41 esc.3 · resumen por periodo (FR-016)', () => {
    beforeEach(() => {
        asistenciaService.ahora = () => enHora('10:00', '2026-11-28'); // sábado
        asistenciaModel.listar.mockResolvedValue([registro()]);
        asistenciaModel.contar.mockResolvedValue(4);
        // Lunes a viernes; trabajó 23, 24 (tarde), 25 y 26; el 27 no vino.
        horarioModel.activasDeEspecialista.mockResolvedValue([1, 2, 3, 4, 5].map((diaSemana) => ({ diaSemana })));
        novedadModel.noCanceladasEnRango.mockResolvedValue(new Set());
        asistenciaModel.agregadoPorEspecialista.mockResolvedValue(new Map([[1, { fechas: new Set(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26']), retrasos: 1 }]]));
    });

    test('Días trabajados, retrasos e inasistencias (sin fines de semana)', async () => {
        const { data, meta } = await asistenciaService.listar({ desde: '2026-11-23', hasta: '2026-11-29' }, RECEPCION);
        expect(meta).toEqual({ page: 1, limit: 10, total: 4 });
        expect(data.resumen).toEqual([{
            idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', diasConHorario: 5, diasTrabajados: 4, retrasos: 1, inasistencias: 1, fechasInasistencia: ['2026-11-27'],
        }]);
        expect(data.registros[0]).toMatchObject({ retraso: true });
    });

    test('Los festivos no cuentan como inasistencia (RN-28); una novedad no cancelada sí hace laborable el día', async () => {
        horarioModel.activasDeEspecialista.mockResolvedValue([{ diaSemana: 1 }]);
        novedadModel.noCanceladasEnRango.mockResolvedValue(new Set(['2026-12-05'])); // sábado con novedad
        asistenciaModel.agregadoPorEspecialista.mockResolvedValue(new Map());
        asistenciaService.ahora = () => enHora('10:00', '2026-12-10');
        const { data } = await asistenciaService.listar({ desde: '2026-12-05', hasta: '2026-12-09' }, RECEPCION);
        // 2026-12-07 lunes laborable; 2026-12-08 es festivo (Inmaculada Concepción) pero es martes, sin horario.
        expect(data.resumen[0]).toMatchObject({ diasConHorario: 2, inasistencias: 2, fechasInasistencia: ['2026-12-05', '2026-12-07'] });
    });

    test('Hoy no cuenta como inasistencia y el especialista solo ve lo suyo', async () => {
        asistenciaService.ahora = () => enHora('09:00', '2026-11-27');
        const { data } = await asistenciaService.listar({ desde: '2026-11-27', hasta: '2026-11-27', especialista: '5' }, ROBERTO);
        expect(asistenciaModel.listar).toHaveBeenCalledWith(expect.objectContaining({ idEspecialista: 1 }));
        expect(data.resumen[0]).toMatchObject({ diasConHorario: 0, inasistencias: 0 });
    });

    test('Por defecto, el mes en curso; rango invertido o mayor a 92 días -> 422', async () => {
        const { data } = await asistenciaService.listar({}, RECEPCION);
        expect(data).toMatchObject({ desde: '2026-11-01', hasta: '2026-11-28' });
        await rechaza(asistenciaService.listar({ desde: '2026-11-10', hasta: '2026-11-01' }, RECEPCION), 422, 'VALIDACION');
        await rechaza(asistenciaService.listar({ desde: '2026-01-01', hasta: '2026-11-01' }, RECEPCION), 422, 'VALIDACION');
    });
});
