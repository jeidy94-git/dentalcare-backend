/**
 * Reglas de novedad.service con modelos y puertos simulados (sin MySQL).
 * Spec 005 · HU-34..HU-40 · RN-09 con caso de éxito y de rechazo.
 */
jest.mock('../../src/models/novedad.model');
jest.mock('../../src/models/horario.model');
jest.mock('../../src/services/cita.service', () => ({ pendientesFuturasDeEspecialista: jest.fn(), listar: jest.fn() }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn((fn) => fn({ tx: true })) }));

const novedadModel = require('../../src/models/novedad.model');
const horarioModel = require('../../src/models/horario.model');
const citaService = require('../../src/services/cita.service');
const { configurar, restaurar } = require('../../src/integraciones');
const novedadService = require('../../src/services/novedad.service');

const ADMIN = { idUsuario: 1 };
const ROBERTO = { idUsuario: 3 };
const HOY = new Date('2026-11-29T10:00:00-05:00');
const VERSION = '2026-11-28T10:00:00.000-05:00';
const novedad = (extra = {}) => ({
    idNovedad: 6, idEspecialista: 1, especialista: { idEspecialista: 1 }, fecha: '2026-12-10', horaEntrada: '13:00', horaSalida: '18:00',
    motivo: 'Capacitación en la mañana', estado: 'PENDIENTE', createdAt: VERSION, updatedAt: VERSION, ...extra,
});
const DATOS = { idEspecialista: 1, fecha: '2026-12-10', horaEntrada: '13:00', horaSalida: '18:00', motivo: 'Capacitación en la mañana' };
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
    novedadService.ahora = () => HOY;
    especialistas.obtener.mockResolvedValue({ idEspecialista: 1, estado: 'ACTIVO' });
    novedadModel.buscarPorId.mockResolvedValue(novedad());
    novedadModel.activaDelDia.mockResolvedValue(null);
    novedadModel.crear.mockResolvedValue(6);
    novedadModel.actualizarConVersion.mockResolvedValue(1);
    novedadModel.cambiarEstado.mockResolvedValue(1);
    novedadModel.eliminar.mockResolvedValue(1);
    novedadModel.listar.mockResolvedValue([novedad()]);
    novedadModel.contar.mockResolvedValue(1);
    citaService.pendientesFuturasDeEspecialista.mockResolvedValue([]);
    citaService.listar.mockResolvedValue({ data: [{ idCita: 4 }], meta: {} });
});

// ---------------------------------------------------------------- US3 · HU-34
describe('US3 · registrar (HU-34)', () => {
    test('HU-34 esc.1 / FR-005: queda PENDIENTE con sus acciones', async () => {
        const r = await novedadService.crear(DATOS, ADMIN);
        expect(horarioModel.bloquearEspecialista).toHaveBeenCalledWith(1, { tx: true });
        expect(novedadModel.crear).toHaveBeenCalledWith(DATOS, { tx: true });
        expect(r).toMatchObject({ estado: 'PENDIENTE', acciones: ['ver', 'editar', 'cambiar_estado', 'eliminar'], citasFueraDeHorario: [] });
    });

    test('HU-34 esc.2 / RN-09 / FR-006: jornada menor a 3 horas -> 422 (3 horas exactas sí)', async () => {
        expect((await detallesDe(novedadService.crear({ ...DATOS, horaSalida: '15:59' }, ADMIN))).horaSalida).toMatch(/3 horas/);
        expect(await detallesDe(novedadService.crear({ ...DATOS, horaSalida: '12:00' }, ADMIN))).toHaveProperty('horaSalida');
        await expect(novedadService.crear({ ...DATOS, horaSalida: '16:00' }, ADMIN)).resolves.toBeDefined();
    });

    test('FR-006: todos los campos y fecha no pasada -> 422', async () => {
        expect(Object.keys(await detallesDe(novedadService.crear({}, ADMIN))).sort()).toEqual(['fecha', 'horaEntrada', 'horaSalida', 'idEspecialista', 'motivo']);
        expect(await detallesDe(novedadService.crear({ ...DATOS, fecha: '2026-11-28' }, ADMIN))).toHaveProperty('fecha');
    });

    test('HU-34 esc.3 / FR-007: lista las citas pendientes que quedan fuera del nuevo horario', async () => {
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue([
            { idCita: 4, fecha: '2026-12-10', horaInicio: '08:00', horaFin: '08:30', paciente: { idPaciente: 2 } },
            { idCita: 7, fecha: '2026-12-10', horaInicio: '14:00', horaFin: '14:30', paciente: { idPaciente: 1 } },
        ]);
        const r = await novedadService.crear(DATOS, ADMIN);
        expect(citaService.pendientesFuturasDeEspecialista).toHaveBeenCalledWith(1, { fecha: '2026-12-10' });
        expect(r.citasFueraDeHorario.map((c) => c.idCita)).toEqual([4]);
    });

    test('Una sola novedad activa por especialista y fecha -> 409 NOVEDAD_DUPLICADA', async () => {
        novedadModel.activaDelDia.mockResolvedValue(novedad({ idNovedad: 1 }));
        await rechaza(novedadService.crear(DATOS, ADMIN), 409, 'NOVEDAD_DUPLICADA');
    });

    test('Especialista inactivo (409) y especialista como actor (403)', async () => {
        await rechaza(novedadService.crear(DATOS, ROBERTO), 403, 'SIN_PERMISO');
        especialistas.obtener.mockResolvedValue({ idEspecialista: 1, estado: 'INACTIVO' });
        await rechaza(novedadService.crear(DATOS, ADMIN), 409, 'ESPECIALISTA_INACTIVO');
    });
});

// ---------------------------------------------------------------- US4 / US5 / US6 · HU-35..HU-37
describe('US4 / US5 / US6 · listar, detalle y buscar (HU-35, HU-36, HU-37)', () => {
    test('HU-37 / FR-011: filtra por especialista, rango y estado', async () => {
        const r = await novedadService.listar({ especialista: '1', desde: '2026-12-01', hasta: '2026-12-31', estado: 'pendiente' }, ADMIN);
        expect(novedadModel.listar).toHaveBeenCalledWith({ idEspecialista: 1, desde: '2026-12-01', hasta: '2026-12-31', estado: 'PENDIENTE', limit: 10, offset: 0 });
        expect(r.data[0].acciones).toContain('eliminar');
        await rechaza(novedadService.listar({ desde: '2026-12-31', hasta: '2026-12-01' }, ADMIN), 422, 'VALIDACION');
    });

    test('HU-35 esc.2 / FR-009: el especialista solo ve las suyas (también en /novedades)', async () => {
        await novedadService.misNovedades(ROBERTO, { especialista: '9' });
        expect(novedadModel.listar).toHaveBeenCalledWith(expect.objectContaining({ idEspecialista: 1 }));
        await rechaza(novedadService.misNovedades(ADMIN), 403, 'SIN_PERMISO');
    });

    test('HU-35 esc.1: las canceladas y terminadas solo permiten ver', async () => {
        novedadModel.listar.mockResolvedValue([novedad({ estado: 'CANCELADA' }), novedad({ estado: 'VIGENTE' })]);
        const { data } = await novedadService.listar({}, ADMIN);
        expect(data.map((n) => n.acciones)).toEqual([['ver'], ['ver', 'editar', 'cambiar_estado']]);
    });

    test('HU-36 / FR-010: detalle con las citas del especialista ese día; de otro especialista -> 403', async () => {
        const r = await novedadService.obtener(6, ADMIN);
        expect(citaService.listar).toHaveBeenCalledWith({ fecha: '2026-12-10', especialista: 1, limit: 100 }, ADMIN);
        expect(r.citasDelDia).toEqual([{ idCita: 4 }]);
        novedadModel.buscarPorId.mockResolvedValue(novedad({ idEspecialista: 2 }));
        await rechaza(novedadService.obtener(6, ROBERTO), 403, 'SIN_PERMISO');
        novedadModel.buscarPorId.mockResolvedValue(null);
        await rechaza(novedadService.obtener(99, ADMIN), 404, 'NOVEDAD_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US7 · HU-38
describe('US7 · editar (HU-38)', () => {
    test('HU-38 esc.1 / FR-012: una pendiente se edita con versión', async () => {
        await novedadService.actualizar(6, { ...DATOS, horaSalida: '17:00', updatedAt: VERSION }, ADMIN);
        expect(novedadModel.activaDelDia).toHaveBeenCalledWith(1, '2026-12-10', 6, { tx: true });
        expect(novedadModel.actualizarConVersion).toHaveBeenCalledWith(6, expect.objectContaining({ horaSalida: '17:00' }), new Date(VERSION), { tx: true });
    });

    test('HU-38 esc.2: una cancelada o terminada no se edita -> 409', async () => {
        novedadModel.buscarPorId.mockResolvedValue(novedad({ estado: 'TERMINADA' }));
        await rechaza(novedadService.actualizar(6, { ...DATOS, updatedAt: VERSION }, ADMIN), 409, 'NOVEDAD_NO_EDITABLE');
    });

    test('Versión vieja -> 409 DATOS_DESACTUALIZADOS', async () => {
        novedadModel.actualizarConVersion.mockResolvedValue(0);
        await rechaza(novedadService.actualizar(6, { ...DATOS, updatedAt: VERSION }, ADMIN), 409, 'DATOS_DESACTUALIZADOS');
    });
});

// ---------------------------------------------------------------- US8 / US9 · HU-39, HU-40
describe('US8 / US9 · eliminar y cambiar estado (HU-39, HU-40)', () => {
    test('HU-39 esc.1 / FR-013: una pendiente se elimina', async () => {
        expect(await novedadService.eliminar(6, ADMIN)).toEqual({ eliminado: true });
    });

    test('HU-39 esc.2: vigente o terminada -> 409 con sugerencia de cancelar', async () => {
        novedadModel.buscarPorId.mockResolvedValue(novedad({ estado: 'VIGENTE' }));
        const error = await novedadService.eliminar(6, ADMIN).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'NOVEDAD_NO_ELIMINABLE', detalles: { sugerencia: 'cancelar' } });
    });

    test('HU-40 esc.1 / RN-09: PENDIENTE -> VIGENTE', async () => {
        await novedadService.cambiarEstado(6, { estado: 'vigente' }, ADMIN);
        expect(novedadModel.cambiarEstado).toHaveBeenCalledWith(6, 'VIGENTE', 'PENDIENTE');
    });

    test('HU-40 esc.2 / RN-09: no vuelve a un estado anterior; cancelada y terminada son finales', async () => {
        novedadModel.buscarPorId.mockResolvedValue(novedad({ estado: 'VIGENTE' }));
        const error = await novedadService.cambiarEstado(6, { estado: 'PENDIENTE' }, ADMIN).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'TRANSICION_INVALIDA', detalles: { permitidos: ['TERMINADA', 'CANCELADA'] } });
        await expect(novedadService.cambiarEstado(6, { estado: 'TERMINADA' }, ADMIN)).resolves.toBeDefined();
        novedadModel.buscarPorId.mockResolvedValue(novedad({ estado: 'CANCELADA' }));
        await rechaza(novedadService.cambiarEstado(6, { estado: 'VIGENTE' }, ADMIN), 409, 'TRANSICION_INVALIDA');
        await rechaza(novedadService.cambiarEstado(6, { estado: 'CANCELADA' }, ADMIN), 409, 'MISMO_ESTADO');
        await rechaza(novedadService.cambiarEstado(6, { estado: 'OTRO' }, ADMIN), 422, 'VALIDACION');
    });

    test('Carrera: el estado cambió entre la lectura y la escritura -> 409', async () => {
        novedadModel.cambiarEstado.mockResolvedValue(0);
        await rechaza(novedadService.cambiarEstado(6, { estado: 'VIGENTE' }, ADMIN), 409, 'DATOS_DESACTUALIZADOS');
    });
});
