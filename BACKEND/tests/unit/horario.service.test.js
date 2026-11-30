/**
 * Reglas de horario.service con modelos y puertos simulados (sin MySQL).
 * Spec 005 · HU-32, HU-33 · RN-08 con caso de éxito y de rechazo · puerto `agenda` (contrato 008 §2).
 */
jest.mock('../../src/models/horario.model');
jest.mock('../../src/models/novedad.model');
jest.mock('../../src/services/cita.service', () => ({ pendientesFuturasDeEspecialista: jest.fn() }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn((fn) => fn({ tx: true })) }));

const horarioModel = require('../../src/models/horario.model');
const novedadModel = require('../../src/models/novedad.model');
const citaService = require('../../src/services/cita.service');
const { puertos, configurar, restaurar } = require('../../src/integraciones');
const horarioService = require('../../src/services/horario.service');

const ADMIN = { idUsuario: 1 };
const ROBERTO = { idUsuario: 3 };
const VERSION = '2026-11-28T10:00:00.000-05:00';
const franja = (extra = {}) => ({
    idHorario: 1, idEspecialista: 1, diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', consultorio: 'Consultorio 1', estado: 'ACTIVO',
    createdAt: VERSION, updatedAt: VERSION, ...extra,
});
const cita = (extra = {}) => ({ idCita: 9, fecha: '2026-12-07', horaInicio: '10:00', horaFin: '10:45', paciente: { idPaciente: 1 }, ...extra });
const DATOS = { idEspecialista: 1, diaSemana: 1, horaInicio: '14:00', horaFin: '18:00', consultorio: 'Consultorio 2' };

const especialistas = {
    obtener: jest.fn(),
    idPorUsuario: jest.fn(async (idUsuario) => (idUsuario === 3 ? 1 : null)),
    listarActivos: jest.fn(),
};
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detallesDe = (promesa) => promesa.catch((e) => e.detalles);

beforeAll(() => configurar('especialistas', especialistas));
afterAll(() => restaurar());

beforeEach(() => {
    jest.clearAllMocks();
    especialistas.obtener.mockResolvedValue({ idEspecialista: 1, estado: 'ACTIVO' });
    horarioModel.buscarPorId.mockResolvedValue(franja());
    horarioModel.activasDelDia.mockResolvedValue([]);
    horarioModel.crear.mockResolvedValue(11);
    horarioModel.actualizarConVersion.mockResolvedValue(1);
    horarioModel.listar.mockResolvedValue([franja()]);
    horarioModel.contar.mockResolvedValue(1);
    novedadModel.activaDelDia.mockResolvedValue(null);
    novedadModel.fechasConNovedadActiva.mockResolvedValue(new Set());
    citaService.pendientesFuturasDeEspecialista.mockResolvedValue([]);
});

// ---------------------------------------------------------------- puerto agenda
describe('Puerto «agenda» (contrato 008 §2, research R-02)', () => {
    test('Sin novedad: las franjas ACTIVAS del día de la semana', async () => {
        horarioModel.activasDelDia.mockResolvedValue([franja(), franja({ idHorario: 2, horaInicio: '14:00', horaFin: '18:00' })]);
        expect(await puertos.agenda.franjasDelDia(1, '2026-12-07')).toEqual([
            { horaInicio: '08:00', horaFin: '12:00' }, { horaInicio: '14:00', horaFin: '18:00' },
        ]);
        expect(horarioModel.activasDelDia).toHaveBeenCalledWith(1, 1); // 2026-12-07 es lunes
    });

    test('FR-007: una novedad PENDIENTE o VIGENTE reemplaza el horario de esa fecha', async () => {
        novedadModel.activaDelDia.mockResolvedValue({ horaEntrada: '13:00', horaSalida: '18:00', estado: 'PENDIENTE' });
        expect(await puertos.agenda.franjasDelDia(1, '2026-12-10')).toEqual([{ horaInicio: '13:00', horaFin: '18:00' }]);
        expect(horarioModel.activasDelDia).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------- US1 · HU-32
describe('US1 · crear (HU-32)', () => {
    test('HU-32 esc.1 / FR-001: registra la franja de la tarde junto a la de la mañana (se tocan sin cruzarse)', async () => {
        horarioModel.activasDelDia.mockResolvedValue([franja({ horaFin: '14:00' })]);
        const r = await horarioService.crear(DATOS, ADMIN);
        expect(horarioModel.bloquearEspecialista).toHaveBeenCalledWith(1, { tx: true });
        expect(horarioModel.crear).toHaveBeenCalledWith({ idEspecialista: 1, diaSemana: 1, horaInicio: '14:00', horaFin: '18:00', consultorio: 'Consultorio 2' }, { tx: true });
        expect(r.acciones).toEqual(['ver', 'editar', 'cambiar_estado']);
    });

    test('HU-32 esc.2 / RN-08: franja superpuesta el mismo día -> 409 HORARIO_SUPERPUESTO', async () => {
        horarioModel.activasDelDia.mockResolvedValue([franja()]);
        const error = await horarioService.crear({ ...DATOS, horaInicio: '10:00', horaFin: '13:00' }, ADMIN).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'HORARIO_SUPERPUESTO', detalles: { franjas: [{ idHorario: 1, horaInicio: '08:00', horaFin: '12:00' }] } });
        expect(horarioModel.crear).not.toHaveBeenCalled();
    });

    test('HU-32 esc.3 / FR-002: fin <= inicio, fuera de 06:00–21:00, día fuera de 1–7 -> 422', async () => {
        expect(await detallesDe(horarioService.crear({ ...DATOS, horaFin: '14:00' }, ADMIN))).toHaveProperty('horaFin');
        const d = await detallesDe(horarioService.crear({ ...DATOS, diaSemana: 8, horaInicio: '05:30', horaFin: '21:30', consultorio: 'x'.repeat(21) }, ADMIN));
        expect(Object.keys(d).sort()).toEqual(['consultorio', 'diaSemana', 'horaFin', 'horaInicio']);
        expect(await detallesDe(horarioService.crear({}, ADMIN))).toEqual(expect.objectContaining({ idEspecialista: 'Obligatorio' }));
    });

    test('Especialista inexistente (404) o inactivo (409)', async () => {
        especialistas.obtener.mockResolvedValue(null);
        await rechaza(horarioService.crear(DATOS, ADMIN), 404, 'ESPECIALISTA_NO_EXISTE');
        especialistas.obtener.mockResolvedValue({ idEspecialista: 1, estado: 'INACTIVO' });
        await rechaza(horarioService.crear(DATOS, ADMIN), 409, 'ESPECIALISTA_INACTIVO');
    });

    test('RNF-PRI-03: un especialista no configura horarios -> 403', async () => {
        await rechaza(horarioService.crear(DATOS, ROBERTO), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US2 · HU-33
describe('US2 · consultar, editar e inactivar (HU-33)', () => {
    test('HU-33 esc.1 / FR-003: filtra por especialista, día y estado', async () => {
        const r = await horarioService.listar({ especialista: '1', dia: '1', estado: 'activo', page: '1', limit: '20' }, ADMIN);
        expect(horarioModel.listar).toHaveBeenCalledWith({ idEspecialista: 1, diaSemana: 1, estado: 'ACTIVO', limit: 20, offset: 0 });
        expect(r.meta).toEqual({ page: 1, limit: 20, total: 1 });
        await rechaza(horarioService.listar({ dia: '9' }, ADMIN), 422, 'VALIDACION');
    });

    test('RNF-PRI-03: el especialista solo ve sus franjas (filtro forzado) y no las de otro (403)', async () => {
        await horarioService.listar({ especialista: '7' }, ROBERTO);
        expect(horarioModel.listar).toHaveBeenCalledWith(expect.objectContaining({ idEspecialista: 1 }));
        horarioModel.buscarPorId.mockResolvedValue(franja({ idEspecialista: 7 }));
        await rechaza(horarioService.obtener(5, ROBERTO), 403, 'SIN_PERMISO');
        await rechaza(horarioService.obtener(5, ADMIN).then(() => horarioModel.buscarPorId.mockResolvedValue(null)).then(() => horarioService.obtener(5, ADMIN)), 404, 'HORARIO_NO_EXISTE');
    });

    test('HU-33 esc.2 / FR-004: sin citas afectadas cambia la hora de fin', async () => {
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue([cita()]); // 10:00–10:45 sigue cabiendo en 08:00–11:00
        await horarioService.actualizar(1, { diaSemana: 1, horaInicio: '08:00', horaFin: '11:00', updatedAt: VERSION }, ADMIN);
        expect(horarioModel.actualizarConVersion).toHaveBeenCalledWith(1, expect.objectContaining({ horaFin: '11:00' }), new Date(VERSION), { tx: true });
    });

    test('HU-33 esc.3 / RN-08: reducir la franja con citas que quedarían por fuera -> 409 CITAS_AFECTADAS', async () => {
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue([cita(), cita({ idCita: 10, horaInicio: '08:00', horaFin: '08:30' })]);
        const error = await horarioService.actualizar(1, { diaSemana: 1, horaInicio: '08:00', horaFin: '10:00', updatedAt: VERSION }, ADMIN).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'CITAS_AFECTADAS' });
        expect(error.detalles.citas.map((c) => c.idCita)).toEqual([9]);
        expect(citaService.pendientesFuturasDeEspecialista).toHaveBeenCalledWith(1, { diaSemana: 1 });
        expect(horarioModel.actualizarConVersion).not.toHaveBeenCalled();
    });

    test('RN-08: la cita que cabe en otra franja del día o cae en una fecha con novedad no bloquea', async () => {
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue([cita(), cita({ idCita: 11, fecha: '2026-12-14' })]);
        novedadModel.fechasConNovedadActiva.mockResolvedValue(new Set(['2026-12-14']));
        horarioModel.activasDelDia.mockResolvedValueOnce([]).mockResolvedValueOnce([franja({ idHorario: 3, horaInicio: '09:30', horaFin: '11:00' })]);
        await horarioService.actualizar(1, { diaSemana: 1, horaInicio: '08:00', horaFin: '09:00', updatedAt: VERSION }, ADMIN);
        expect(horarioModel.actualizarConVersion).toHaveBeenCalled();
    });

    test('Bloqueo optimista y superposición al editar', async () => {
        horarioModel.actualizarConVersion.mockResolvedValue(0);
        await rechaza(horarioService.actualizar(1, { diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', updatedAt: VERSION }, ADMIN), 409, 'DATOS_DESACTUALIZADOS');
        horarioModel.activasDelDia.mockResolvedValue([franja({ idHorario: 2, horaInicio: '11:00', horaFin: '13:00' })]);
        await rechaza(horarioService.actualizar(1, { diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', updatedAt: VERSION }, ADMIN), 409, 'HORARIO_SUPERPUESTO');
        await rechaza(horarioService.actualizar(1, { diaSemana: 1, horaInicio: '08:00', horaFin: '12:00' }, ADMIN), 422, 'VALIDACION');
    });

    test('HU-33 esc.3 / RN-08: inactivar con citas dentro -> 409; sin citas -> INACTIVO (DELETE es lógico)', async () => {
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue([cita()]);
        await rechaza(horarioService.cambiarEstado(1, { estado: 'INACTIVO' }, ADMIN), 409, 'CITAS_AFECTADAS');
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue([]);
        await horarioService.eliminar(1, ADMIN);
        expect(horarioModel.cambiarEstado).toHaveBeenCalledWith(1, 'INACTIVO', { tx: true });
    });

    test('Activar revisa la superposición; mismo estado -> 409; DELETE de una inactiva no cambia nada', async () => {
        horarioModel.buscarPorId.mockResolvedValue(franja({ estado: 'INACTIVO' }));
        horarioModel.activasDelDia.mockResolvedValue([franja({ idHorario: 2, horaInicio: '07:00', horaFin: '09:00' })]);
        await rechaza(horarioService.cambiarEstado(1, { estado: 'ACTIVO' }, ADMIN), 409, 'HORARIO_SUPERPUESTO');
        await rechaza(horarioService.cambiarEstado(1, { estado: 'INACTIVO' }, ADMIN), 409, 'MISMO_ESTADO');
        expect(await horarioService.eliminar(1, ADMIN)).toMatchObject({ estado: 'INACTIVO', acciones: ['ver', 'cambiar_estado'] });
        expect(horarioModel.cambiarEstado).not.toHaveBeenCalled();
    });
});
