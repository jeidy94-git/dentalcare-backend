/**
 * Reglas de cita.service con modelo, puertos, festivos, tratamientos y correo simulados (sin MySQL).
 * Spec 008 · RN-14, RN-15, RN-16, RN-28 y RNF-PRI-03 con caso de éxito y de rechazo.
 */
jest.mock('../../src/models/cita.model');
jest.mock('../../src/integraciones', () => ({
    puertos: {
        especialistas: { obtener: jest.fn(), idPorUsuario: jest.fn(), listarActivos: jest.fn() },
        agenda: { franjasDelDia: jest.fn() },
        pacientes: { obtener: jest.fn(), idPorUsuario: jest.fn() },
        alertas: { dePaciente: jest.fn() },
        cobros: { estadoCobro: jest.fn() },
    },
}));
jest.mock('../../src/services/tratamiento.service', () => ({ exigirActivo: jest.fn(), usos: { registrar: jest.fn() }, TIPOS_USO: { CITAS: 'citas' } }));
jest.mock('../../src/services/pendientes.service', () => ({ registrarVerificador: jest.fn(), TIPOS: { CITAS_FUTURAS: 'citas_futuras' } }));
jest.mock('../../src/services/festivos.service', () => ({ exigirNoFestivo: jest.fn(), esFestivo: jest.fn() }));
jest.mock('../../src/services/disponibilidad.service', () => ({ espacios: jest.fn() }));
jest.mock('../../src/services/correo.service', () => ({ enviar: jest.fn() }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));

const citaModel = require('../../src/models/cita.model');
const { puertos } = require('../../src/integraciones');
const tratamientoService = require('../../src/services/tratamiento.service');
const festivos = require('../../src/services/festivos.service');
const disponibilidad = require('../../src/services/disponibilidad.service');
const correo = require('../../src/services/correo.service');
const db = require('../../src/config/database');
const ErrorNegocio = require('../../src/utils/ErrorNegocio');
const citaService = require('../../src/services/cita.service');

const TX = { ejecutarConsulta: jest.fn() };
const AHORA = new Date('2026-12-01T13:00:00Z'); // martes 2026-12-01 08:00 en Bogotá
const LUNES = '2026-12-14';
const VERSION = '2026-12-01T08:00:00.000-05:00';

const PERSONAL = { idUsuario: 2 };
const PACIENTE = { idUsuario: 16 };
const ESPECIALISTA = { idUsuario: 3 };

const TRAT = {
    1: { idTratamiento: 1, nombre: 'Valoración general', precio: 50000, duracionMin: 30, estado: 'ACTIVO' },
    2: { idTratamiento: 2, nombre: 'Limpieza dental profunda', precio: 120000, duracionMin: 45, estado: 'ACTIVO' },
};
const unaCita = (extra = {}) => ({
    idCita: 7, idPaciente: 1, idEspecialista: 1, fecha: LUNES, horaInicio: '09:00', horaFin: '09:45',
    paciente: { idPaciente: 1, nombre: 'Andrés', apellido: 'Galvis' }, especialista: { idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez' },
    descripcion: null, estado: 'PENDIENTE', motivoCancelacion: null, origen: 'RECEPCION', recordatorioEnviado: false, recordatorioIntentos: 0,
    createdAt: VERSION, updatedAt: VERSION, ...extra,
});
const NUEVA = { idPaciente: 1, idEspecialista: 1, fecha: LUNES, horaInicio: '09:00', tratamientos: [2], descripcion: 'Control' };

const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });

beforeEach(() => {
    jest.resetAllMocks();
    citaService.ahora = () => AHORA;
    db.transaccion.mockImplementation(async (cb) => cb(TX));
    festivos.exigirNoFestivo.mockResolvedValue();
    puertos.pacientes.idPorUsuario.mockImplementation(async (id) => (id === 16 ? 1 : null));
    puertos.especialistas.idPorUsuario.mockImplementation(async (id) => (id === 3 ? 1 : null));
    puertos.pacientes.obtener.mockResolvedValue({ idPaciente: 1, nombre: 'Andrés', apellido: 'Galvis', correo: 'andres@x.co', estado: 'ACTIVO' });
    puertos.especialistas.obtener.mockResolvedValue({ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', estado: 'ACTIVO' });
    puertos.agenda.franjasDelDia.mockResolvedValue([{ horaInicio: '08:00', horaFin: '12:00' }, { horaInicio: '14:00', horaFin: '18:00' }]);
    puertos.alertas.dePaciente.mockResolvedValue([]);
    puertos.cobros.estadoCobro.mockResolvedValue({ cobrada: false });
    tratamientoService.exigirActivo.mockImplementation(async (id) => TRAT[id]);
    citaModel.cruces.mockResolvedValue({ especialista: [], paciente: [] });
    citaModel.crear.mockResolvedValue(7);
    citaModel.buscarPorId.mockResolvedValue(unaCita());
    citaModel.tratamientosDe.mockImplementation(async (ids) => new Map(ids.map((id) => [id, [{ ...TRAT[2] }]])));
    citaModel.actualizarConVersion.mockResolvedValue(1);
    citaModel.cambiarEstado.mockResolvedValue(1);
    citaModel.contarTratamientos.mockResolvedValue(1);
    citaModel.quitarTratamiento.mockResolvedValue(1);
    disponibilidad.espacios.mockResolvedValue([{ fecha: LUNES, horaInicio: '10:00', horaFin: '10:45' }]);
    correo.enviar.mockResolvedValue({ modo: 'consola' });
});

// ---------------------------------------------------------------- US1 · HU-56
describe('US1 · crear (HU-56)', () => {
    test('HU-56 esc.1 / FR-001 / FR-004: crea la cita PENDIENTE con la hora de fin propuesta y el precio vigente', async () => {
        const cita = await citaService.crear(NUEVA, PERSONAL);
        expect(citaModel.bloquearEspecialista).toHaveBeenCalledWith(1, TX);
        expect(citaModel.bloquearPaciente).toHaveBeenCalledWith(1, TX);
        expect(citaModel.crear).toHaveBeenCalledWith(
            { idPaciente: 1, idEspecialista: 1, fecha: LUNES, horaInicio: '09:00', horaFin: '09:45', descripcion: 'Control', origen: 'RECEPCION' },
            TX
        );
        expect(citaModel.agregarTratamientos).toHaveBeenCalledWith(7, [{ idTratamiento: 2, precio: 120000 }], TX);
        expect(cita).toMatchObject({ idCita: 7, estado: 'PENDIENTE', total: 120000, recordatorio: 'PENDIENTE' });
        expect(cita.acciones).toContain('editar');
    });

    test('RN-28 / FR-026: en un festivo -> 422 FECHA_FESTIVA (antes de tocar la agenda)', async () => {
        festivos.exigirNoFestivo.mockRejectedValue(new ErrorNegocio(422, 'FECHA_FESTIVA', 'x', { fecha: 'Es festivo: Navidad' }));
        await rechaza(citaService.crear({ ...NUEVA, fecha: '2026-12-25' }, PERSONAL), 422, 'FECHA_FESTIVA');
        expect(db.transaccion).not.toHaveBeenCalled();
    });

    test('FR-001: una fecha u hora pasada -> 422', async () => {
        const error = await citaService.crear({ ...NUEVA, fecha: '2026-12-01', horaInicio: '07:00' }, PERSONAL).catch((e) => e);
        expect(error).toMatchObject({ status: 422 });
        expect(error.detalles).toHaveProperty('fecha');
    });

    test('HU-56 esc.4 / RN-14: campos vacíos, sin tratamiento o con tratamientos repetidos -> 422', async () => {
        const vacio = await citaService.crear({}, PERSONAL).catch((e) => e);
        expect(Object.keys(vacio.detalles).sort()).toEqual(['fecha', 'horaInicio', 'idEspecialista', 'idPaciente', 'tratamientos']);
        expect((await citaService.crear({ ...NUEVA, tratamientos: [2, 2] }, PERSONAL).catch((e) => e)).detalles).toHaveProperty('tratamientos');
    });

    test('FR-001 / RN-07: paciente inexistente -> 404; especialista inactivo -> 409', async () => {
        puertos.pacientes.obtener.mockResolvedValueOnce(null);
        await rechaza(citaService.crear(NUEVA, PERSONAL), 404, 'PACIENTE_NO_EXISTE');
        puertos.especialistas.obtener.mockResolvedValueOnce({ idEspecialista: 1, estado: 'INACTIVO' });
        await rechaza(citaService.crear(NUEVA, PERSONAL), 409, 'ESPECIALISTA_INACTIVO');
    });

    test('RN-12 / RN-14: un tratamiento inactivo -> 409 TRATAMIENTO_INACTIVO', async () => {
        tratamientoService.exigirActivo.mockRejectedValue(new ErrorNegocio(409, 'TRATAMIENTO_INACTIVO', 'inactivo'));
        await rechaza(citaService.crear(NUEVA, PERSONAL), 409, 'TRATAMIENTO_INACTIVO');
    });

    test('HU-56 esc.3 / FR-003: fuera del horario (entre franjas) -> 409 FUERA_DE_HORARIO con las franjas', async () => {
        const error = await citaService.crear({ ...NUEVA, horaInicio: '12:30' }, PERSONAL).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'FUERA_DE_HORARIO' });
        expect(error.detalles.franjas).toHaveLength(2);
        puertos.agenda.franjasDelDia.mockResolvedValue([]);
        await rechaza(citaService.crear(NUEVA, PERSONAL), 409, 'FUERA_DE_HORARIO');
    });

    test('HU-56 esc.2 / RN-14 / FR-002: cruce con otra cita del especialista o del paciente -> 409', async () => {
        citaModel.cruces.mockResolvedValueOnce({ especialista: [3], paciente: [] });
        await rechaza(citaService.crear(NUEVA, PERSONAL), 409, 'CRUCE_ESPECIALISTA');
        citaModel.cruces.mockResolvedValueOnce({ especialista: [], paciente: [4] });
        await rechaza(citaService.crear(NUEVA, PERSONAL), 409, 'CRUCE_PACIENTE');
        expect(citaModel.crear).not.toHaveBeenCalled();
    });

    test('FR-001: una hora de fin anterior o igual al inicio -> 422', async () => {
        await rechaza(citaService.crear({ ...NUEVA, horaFin: '09:00' }, PERSONAL), 422, 'VALIDACION');
    });

    test('RNF-PRI-03: un paciente o un especialista no usan el registro de recepción -> 403', async () => {
        await rechaza(citaService.crear(NUEVA, PACIENTE), 403, 'SIN_PERMISO');
        await rechaza(citaService.crear(NUEVA, ESPECIALISTA), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US5 · HU-60
describe('US5 · actualizar (HU-60)', () => {
    const EDICION = { fecha: '2026-12-15', horaInicio: '10:00', updatedAt: VERSION };

    test('HU-60 esc.1 / FR-009: mueve una cita a más de 2 días a un espacio libre', async () => {
        await citaService.actualizar(7, EDICION, PERSONAL);
        expect(citaModel.cruces).toHaveBeenCalledWith(expect.objectContaining({ fecha: '2026-12-15', horaInicio: '10:00', horaFin: '10:45', excluirId: 7 }), TX);
        expect(citaModel.actualizarConVersion).toHaveBeenCalledWith(7, expect.objectContaining({ fecha: '2026-12-15', horaInicio: '10:00', horaFin: '10:45' }), new Date(VERSION), TX);
    });

    test('HU-60 esc.2 / RN-15 / FR-010: a menos de 2 días -> 409 CITA_PROXIMA que ofrece cancelarla', async () => {
        citaModel.buscarPorId.mockResolvedValue(unaCita({ fecha: '2026-12-02', horaInicio: '09:00' }));
        const error = await citaService.actualizar(7, EDICION, PERSONAL).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'CITA_PROXIMA', detalles: { sugerencia: 'cancelar' } });
    });

    test('RN-15: una cita realizada o cancelada no se edita -> 409 CITA_NO_EDITABLE', async () => {
        citaModel.buscarPorId.mockResolvedValue(unaCita({ estado: 'REALIZADA' }));
        await rechaza(citaService.actualizar(7, EDICION, PERSONAL), 409, 'CITA_NO_EDITABLE');
    });

    test('HU-60 esc.3: el nuevo horario está ocupado -> 409; formulario desactualizado -> 409; festivo -> 422', async () => {
        citaModel.cruces.mockResolvedValueOnce({ especialista: [9], paciente: [] });
        await rechaza(citaService.actualizar(7, EDICION, PERSONAL), 409, 'CRUCE_ESPECIALISTA');
        citaModel.actualizarConVersion.mockResolvedValueOnce(0);
        await rechaza(citaService.actualizar(7, EDICION, PERSONAL), 409, 'DATOS_DESACTUALIZADOS');
        festivos.exigirNoFestivo.mockRejectedValueOnce(new ErrorNegocio(422, 'FECHA_FESTIVA', 'x'));
        await rechaza(citaService.actualizar(7, EDICION, PERSONAL), 422, 'FECHA_FESTIVA');
    });

    test('FR-009: con tratamientos los reemplaza conservando el precio de los que ya estaban', async () => {
        await citaService.actualizar(7, { ...EDICION, tratamientos: [2, 1] }, PERSONAL);
        expect(citaModel.reemplazarTratamientos).toHaveBeenCalledWith(7, [{ idTratamiento: 2, precio: 120000 }, { idTratamiento: 1, precio: 50000 }], TX);
    });
});

// ---------------------------------------------------------------- US7 · HU-62
describe('US7 · cambiarEstado (HU-62)', () => {
    test('HU-62 esc.1 / FR-013: una cita pendiente queda REALIZADA', async () => {
        await citaService.cambiarEstado(7, { estado: 'realizada' }, PERSONAL);
        expect(citaModel.cambiarEstado).toHaveBeenCalledWith(7, 'REALIZADA', null);
    });

    test('HU-62 esc.2: cancelar exige motivo (422) y lo guarda', async () => {
        expect((await citaService.cambiarEstado(7, { estado: 'CANCELADA' }, PERSONAL).catch((e) => e)).detalles).toHaveProperty('motivo');
        await citaService.cambiarEstado(7, { estado: 'CANCELADA', motivo: 'El paciente viaja' }, PERSONAL);
        expect(citaModel.cambiarEstado).toHaveBeenCalledWith(7, 'CANCELADA', 'El paciente viaja');
    });

    test('HU-62 esc.3 / RN-15 / FR-014: una cita realizada o cancelada no cambia de estado -> 409', async () => {
        citaModel.buscarPorId.mockResolvedValue(unaCita({ estado: 'CANCELADA' }));
        await rechaza(citaService.cambiarEstado(7, { estado: 'REALIZADA' }, PERSONAL), 409, 'CITA_NO_EDITABLE');
    });

    test('RNF-PRI-03: el especialista cambia el estado de SU cita; la de otro -> 403; un paciente -> 403', async () => {
        await citaService.cambiarEstado(7, { estado: 'REALIZADA' }, ESPECIALISTA);
        citaModel.buscarPorId.mockResolvedValue(unaCita({ idEspecialista: 2 }));
        await rechaza(citaService.cambiarEstado(7, { estado: 'REALIZADA' }, ESPECIALISTA), 403, 'SIN_PERMISO');
        await rechaza(citaService.cambiarEstado(7, { estado: 'REALIZADA' }, PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US6 · HU-61
describe('US6 · eliminar (HU-61)', () => {
    test('HU-61 esc.1 / FR-011: una cita cancelada sin cobro se elimina', async () => {
        citaModel.buscarPorId.mockResolvedValue(unaCita({ estado: 'CANCELADA' }));
        expect(await citaService.eliminar(7, PERSONAL)).toEqual({ eliminado: true });
        expect(citaModel.eliminar).toHaveBeenCalledWith(7);
    });

    test('HU-61 esc.2 / FR-012: una cita pendiente -> 409 que sugiere cancelarla', async () => {
        await expect(citaService.eliminar(7, PERSONAL)).rejects.toMatchObject({ status: 409, codigo: 'CITA_PENDIENTE', detalles: { sugerencia: 'cancelar' } });
    });

    test('HU-61 esc.3 / FR-012: realizada o cobrada -> 409 CITA_NO_ELIMINABLE', async () => {
        citaModel.buscarPorId.mockResolvedValue(unaCita({ estado: 'REALIZADA' }));
        await rechaza(citaService.eliminar(7, PERSONAL), 409, 'CITA_NO_ELIMINABLE');
        citaModel.buscarPorId.mockResolvedValue(unaCita({ estado: 'CANCELADA' }));
        puertos.cobros.estadoCobro.mockResolvedValue({ cobrada: true });
        await rechaza(citaService.eliminar(7, PERSONAL), 409, 'CITA_NO_ELIMINABLE');
        expect(citaModel.eliminar).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------- US8, US9 · HU-63, HU-64
describe('US8 / US9 · tratamientos de la cita (HU-63, HU-64)', () => {
    test('HU-63 esc.1 / FR-015: agrega tratamientos activos con su precio vigente', async () => {
        await citaService.agregarTratamientos(7, { tratamientos: [1] }, PERSONAL);
        expect(citaModel.agregarTratamientos).toHaveBeenCalledWith(7, [{ idTratamiento: 1, precio: 50000 }]);
    });

    test('HU-63 esc.2 / RN-14: un tratamiento que ya está en la cita -> 409 TRATAMIENTO_REPETIDO', async () => {
        await expect(citaService.agregarTratamientos(7, { tratamientos: [2] }, PERSONAL)).rejects.toMatchObject({
            status: 409, codigo: 'TRATAMIENTO_REPETIDO', detalles: { tratamientos: [2] },
        });
    });

    test('HU-64 esc.2 / RN-14 / FR-016: el único tratamiento no se quita -> 409; uno no asignado -> 404', async () => {
        await rechaza(citaService.quitarTratamiento(7, 2, PERSONAL), 409, 'ULTIMO_TRATAMIENTO');
        await rechaza(citaService.quitarTratamiento(7, 1, PERSONAL), 404, 'TRATAMIENTO_NO_ASIGNADO');
    });
});

// ---------------------------------------------------------------- contrato de integración §3
describe('para otras specs (contrato §3)', () => {
    test('004 / 005: pendientesFuturasDeEspecialista filtra por fecha o por día de la semana', async () => {
        citaModel.pendientesFuturas.mockResolvedValue([unaCita(), unaCita({ idCita: 8, fecha: '2026-12-15' })]);
        expect((await citaService.pendientesFuturasDeEspecialista(1)).map((c) => c.idCita)).toEqual([7, 8]);
        expect(citaModel.pendientesFuturas).toHaveBeenCalledWith({ idEspecialista: 1 }, '2026-12-01 08:00:00');
        expect((await citaService.pendientesFuturasDeEspecialista(1, { diaSemana: 1 })).map((c) => c.idCita)).toEqual([7]);
        expect((await citaService.pendientesFuturasDeEspecialista(1, { fecha: '2026-12-15' })).map((c) => c.idCita)).toEqual([8]);
    });

    test('006: dePaciente con soloFuturas omite las que ya empezaron', async () => {
        citaModel.listar.mockResolvedValue([unaCita(), unaCita({ idCita: 9, fecha: '2026-12-01', horaInicio: '07:00' })]);
        const citas = await citaService.dePaciente(1, { soloFuturas: true });
        expect(citas.map((c) => c.idCita)).toEqual([7]);
        expect(citaModel.listar).toHaveBeenCalledWith(expect.objectContaining({ idPaciente: 1, estado: 'PENDIENTE', desde: '2026-12-01' }));
        expect(citas[0].total).toBe(120000);
    });
});

// ---------------------------------------------------------------- US13, US14 · portal del paciente
describe('US13 / US14 · portal del paciente (HU-68, HU-69)', () => {
    test('HU-68 esc.2 / FR-021: la cita solicitada queda de origen PACIENTE y se envía la confirmación', async () => {
        await citaService.solicitar(PACIENTE, { idEspecialista: 1, idTratamiento: 2, fecha: LUNES, horaInicio: '09:00' });
        expect(citaModel.crear).toHaveBeenCalledWith(expect.objectContaining({ idPaciente: 1, origen: 'PACIENTE' }), TX);
        expect(correo.enviar).toHaveBeenCalledWith(expect.objectContaining({ para: 'andres@x.co' }));
    });

    test('HU-68 esc.3: el espacio ya fue tomado -> 409 con otros espacios en details.alternativas', async () => {
        citaModel.cruces.mockResolvedValueOnce({ especialista: [9], paciente: [] });
        const error = await citaService.solicitar(PACIENTE, { idEspecialista: 1, idTratamiento: 2, fecha: LUNES, horaInicio: '09:00' }).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'CRUCE_ESPECIALISTA' });
        expect(error.detalles.alternativas).toEqual([{ fecha: LUNES, horaInicio: '10:00', horaFin: '10:45' }]);
    });

    test('HU-69 esc.3 / RN-16: a menos de 24 horas no se reprograma ni se cancela -> 409 FUERA_DE_PLAZO', async () => {
        citaModel.buscarPorId.mockResolvedValue(unaCita({ fecha: '2026-12-01', horaInicio: '20:00' }));
        await rechaza(citaService.reprogramar(PACIENTE, 7, { fecha: LUNES, horaInicio: '10:00', updatedAt: VERSION }), 409, 'FUERA_DE_PLAZO');
        await rechaza(citaService.cancelar(PACIENTE, 7, { motivo: 'No puedo asistir' }), 409, 'FUERA_DE_PLAZO');
    });

    test('HU-67 esc.2 / RNF-PRI-03: la cita de otro paciente -> 403; el personal no usa el portal -> 403', async () => {
        citaModel.buscarPorId.mockResolvedValue(unaCita({ idPaciente: 2 }));
        await rechaza(citaService.cancelar(PACIENTE, 7, { motivo: 'No puedo asistir' }), 403, 'SIN_PERMISO');
        await rechaza(citaService.solicitar(PERSONAL, { idEspecialista: 1, idTratamiento: 2, fecha: LUNES, horaInicio: '09:00' }), 403, 'SIN_PERMISO');
    });
});
