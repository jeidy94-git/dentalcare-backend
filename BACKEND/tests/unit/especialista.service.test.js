/**
 * Reglas de especialista.service con los modelos simulados (sin MySQL).
 * Spec 004 · HU-24..HU-31 · RN-07 con caso de éxito y de rechazo.
 */
jest.mock('../../src/models/especialista.model');
jest.mock('../../src/models/usuario.model');
jest.mock('../../src/models/rol.model');
jest.mock('../../src/services/cita.service', () => ({ pendientesFuturasDeEspecialista: jest.fn() }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn((fn) => fn({ tx: true })) }));

const especialistaModel = require('../../src/models/especialista.model');
const usuarioModel = require('../../src/models/usuario.model');
const rolModel = require('../../src/models/rol.model');
const citaService = require('../../src/services/cita.service');
const pendientes = require('../../src/services/pendientes.service');
const { puertos, restaurar } = require('../../src/integraciones');
const especialistaService = require('../../src/services/especialista.service');

const HOY = new Date('2026-11-29T15:00:00-05:00');
const VERSION = '2026-11-28T10:00:00.000-05:00';
const unEspecialista = (extra = {}) => ({
    idEspecialista: 1, idUsuario: 3, nombre: 'Roberto', apellido: 'Martínez', tipoDocumento: 'CC', numeroDocumento: '1010101003',
    celular: '3009990003', correo: 'dr.roberto@dentalcare.com', direccion: 'Carrera 48', ciudad: 'Rionegro',
    fechaNacimiento: '1984-03-15', fechaContrato: '2019-02-01', tipo: 'ODONTOLOGO', especialidad: 'Endodoncia',
    registroProfesional: 'RP-05-123456', colorAgenda: '#0F766E', estado: 'ACTIVO', estadoUsuario: 'ACTIVO',
    createdAt: VERSION, updatedAt: VERSION, ...extra,
});
const DATOS = {
    nombre: 'Valentina', apellido: 'Ríos', fechaNacimiento: '1990-06-20', fechaContrato: '2026-12-01', tipoDocumento: 'cc',
    numeroDocumento: '1036999001', celular: '3105550001', correo: 'Valentina.Rios@DentalCare.com', direccion: 'Calle 50 # 40-10',
    ciudad: 'Rionegro', contrasena: 'Especialista2026*', tipo: 'odontologo', especialidad: 'Ortodoncia', registroProfesional: 'RP-05-777',
};
const CITA = { idCita: 1, fecha: '2026-12-01', horaInicio: '09:00', paciente: { idPaciente: 1, nombre: 'Andrés' }, estado: 'PENDIENTE' };

const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detallesDe = (promesa) => promesa.catch((e) => e.detalles);

beforeEach(() => {
    jest.clearAllMocks();
    especialistaService.ahora = () => HOY;
    especialistaService.usos.limpiar();
    especialistaModel.buscarPorId.mockResolvedValue(unEspecialista());
    especialistaModel.buscarPorUsuario.mockResolvedValue(unEspecialista());
    especialistaModel.crear.mockResolvedValue(7);
    especialistaModel.actualizarConVersion.mockResolvedValue(1);
    especialistaModel.listar.mockResolvedValue([unEspecialista()]);
    especialistaModel.contar.mockResolvedValue(1);
    especialistaModel.contarCitas.mockResolvedValue(0);
    especialistaModel.horarioSemanal.mockResolvedValue([{ idHorario: 1, diaSemana: 1, horaInicio: '08:00', horaFin: '12:00' }]);
    usuarioModel.crear.mockResolvedValue(30);
    usuarioModel.buscarDuplicados.mockResolvedValue({ correo: false, numeroDocumento: false, celular: false });
    usuarioModel.buscarPorId.mockResolvedValue({ idUsuario: 3, idRol: 3, updatedAt: VERSION });
    rolModel.buscarPorNombre.mockResolvedValue({ idRol: 3, nombreRol: 'ESPECIALISTA', estado: 'ACTIVO' });
    citaService.pendientesFuturasDeEspecialista.mockResolvedValue([]);
});

// ---------------------------------------------------------------- integración
describe('Integración con las specs 002 y 008', () => {
    afterAll(() => restaurar('especialistas'));

    test('Contrato 008 §2: configura el puerto «especialistas» con la forma del contrato', async () => {
        expect(await puertos.especialistas.obtener(1)).toEqual({ idEspecialista: 1, idUsuario: 3, nombre: 'Roberto', apellido: 'Martínez', estado: 'ACTIVO' });
        expect(await puertos.especialistas.idPorUsuario(3)).toBe(1);
        especialistaModel.buscarPorUsuario.mockResolvedValue(null);
        expect(await puertos.especialistas.idPorUsuario(99)).toBeNull();
        especialistaModel.buscarPorId.mockResolvedValue(null);
        expect(await puertos.especialistas.obtener(99)).toBeNull();
        expect(await puertos.especialistas.listarActivos()).toHaveLength(1);
        expect(especialistaModel.listar).toHaveBeenCalledWith(expect.objectContaining({ estado: 'ACTIVO' }));
    });

    test('RN-05 (002): un usuario con ficha de especialista queda con pendiente «especialista»', async () => {
        const lista = await pendientes.buscar(3);
        expect(lista).toEqual([expect.objectContaining({ tipo: 'especialista', cantidad: 1 })]);
        especialistaModel.buscarPorUsuario.mockResolvedValue(null);
        expect(await pendientes.buscar(16)).toEqual([]);
    });
});

// ---------------------------------------------------------------- US1 · HU-24
describe('US1 · crear (HU-24)', () => {
    test('HU-24 esc.1 / FR-001: crea usuario (rol Especialista) y especialista en una transacción', async () => {
        const r = await especialistaService.crear(DATOS);
        expect(usuarioModel.crear).toHaveBeenCalledWith(
            expect.objectContaining({ idRol: 3, correo: 'valentina.rios@dentalcare.com', tipoDocumento: 'CC', contrasenaHash: expect.stringMatching(/^\$2[aby]\$10\$/) }),
            { tx: true }
        );
        expect(especialistaModel.crear).toHaveBeenCalledWith(
            { idUsuario: 30, tipo: 'ODONTOLOGO', especialidad: 'Ortodoncia', registroProfesional: 'RP-05-777', fechaNacimiento: '1990-06-20', fechaContrato: '2026-12-01', colorAgenda: '#0F766E' },
            { tx: true }
        );
        expect(r).toMatchObject({ idEspecialista: 1, horario: expect.any(Array), proximasCitas: [] });
        expect(r).not.toHaveProperty('estadoUsuario');
        expect(JSON.stringify(r)).not.toMatch(/contrasena|\$2[aby]\$/);
    });

    test('HU-24 esc.2 / RN-07: documento o correo ya registrado -> 409 DUPLICADO', async () => {
        usuarioModel.buscarDuplicados.mockResolvedValue({ correo: true, numeroDocumento: true, celular: false });
        const error = await especialistaService.crear(DATOS).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'DUPLICADO', detalles: { correo: 'Ya está registrado', numeroDocumento: 'Ya está registrado' } });
        expect(usuarioModel.crear).not.toHaveBeenCalled();
    });

    test('HU-24 esc.3 / FR-002: menor de edad y contrato a más de 30 días -> 422', async () => {
        const detalles = await detallesDe(especialistaService.crear({ ...DATOS, fechaNacimiento: '2010-01-01', fechaContrato: '2027-01-15' }));
        expect(detalles.fechaNacimiento).toMatch(/18/);
        expect(detalles.fechaContrato).toMatch(/30 días/);
        await expect(especialistaService.crear({ ...DATOS, fechaNacimiento: '2008-11-29', fechaContrato: '2026-12-29' })).resolves.toBeDefined(); // límites exactos
    });

    test('HU-24 esc.3: campos vacíos, tipo o documento no permitidos -> 422 con todos los campos', async () => {
        const detalles = await detallesDe(especialistaService.crear({}));
        expect(Object.keys(detalles)).toEqual(expect.arrayContaining([
            'nombre', 'apellido', 'correo', 'tipoDocumento', 'numeroDocumento', 'celular', 'fechaNacimiento', 'fechaContrato', 'tipo', 'especialidad', 'contrasena',
        ]));
        expect(await detallesDe(especialistaService.crear({ ...DATOS, tipoDocumento: 'TI' }))).toHaveProperty('tipoDocumento');
        expect(await detallesDe(especialistaService.crear({ ...DATOS, tipo: 'cirujano' }))).toHaveProperty('tipo');
        expect(await detallesDe(especialistaService.crear({ ...DATOS, colorAgenda: 'rojo' }))).toHaveProperty('colorAgenda');
        expect(await detallesDe(especialistaService.crear({ ...DATOS, contrasena: 'debil' }))).toHaveProperty('contrasena');
    });

    test('Caso límite: el odontólogo sin registro profesional se rechaza; el higienista no lo requiere', async () => {
        expect(await detallesDe(especialistaService.crear({ ...DATOS, registroProfesional: '' }))).toHaveProperty('registroProfesional');
        expect(await detallesDe(especialistaService.crear({ ...DATOS, tipo: 'especialista', registroProfesional: '' }))).toHaveProperty('registroProfesional');
        await especialistaService.crear({ ...DATOS, tipo: 'HIGIENISTA', registroProfesional: '', colorAgenda: '#115e59' });
        expect(especialistaModel.crear).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'HIGIENISTA', registroProfesional: null, colorAgenda: '#115E59' }), { tx: true });
    });

    test('El rol Especialista inactivo impide registrar -> 409 ROL_INACTIVO', async () => {
        rolModel.buscarPorNombre.mockResolvedValue({ idRol: 3, estado: 'INACTIVO' });
        await rechaza(especialistaService.crear(DATOS), 409, 'ROL_INACTIVO');
    });
});

// ---------------------------------------------------------------- US2 / US3 · HU-25, HU-26
describe('US2 / US3 · listar y buscar (HU-25, HU-26)', () => {
    test('FR-003 / FR-004: pagina, normaliza filtros y entrega acciones según el estado', async () => {
        especialistaModel.listar.mockResolvedValue([unEspecialista(), unEspecialista({ idEspecialista: 2, estado: 'INACTIVO' })]);
        const r = await especialistaService.listar({ q: ' roberto ', estado: 'activo', tipo: 'odontologo', page: '2', limit: '5' });
        expect(especialistaModel.listar).toHaveBeenCalledWith({ q: 'roberto', estado: 'ACTIVO', tipo: 'ODONTOLOGO', limit: 5, offset: 5 });
        expect(r.meta).toEqual({ page: 2, limit: 5, total: 1 });
        expect(r.data[0].acciones).toEqual(['ver', 'editar', 'cambiar_estado']);
        expect(r.data[1].acciones).toEqual(['ver', 'cambiar_estado', 'eliminar']);
    });

    test('HU-26: estado o tipo inválidos -> 422', async () => {
        expect(Object.keys(await detallesDe(especialistaService.listar({ estado: 'x', tipo: 'y' })))).toEqual(['estado', 'tipo']);
    });

    test('HU-25 esc.2: sin especialistas -> data vacía', async () => {
        especialistaModel.listar.mockResolvedValue([]);
        especialistaModel.contar.mockResolvedValue(0);
        expect(await especialistaService.listar()).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0 } });
    });
});

// ---------------------------------------------------------------- US4 / US8 · HU-27, HU-31
describe('US4 / US8 · detalle y mi información (HU-27, HU-31)', () => {
    test('HU-27 / FR-005: detalle con horario semanal y próximas citas (máximo 10)', async () => {
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue(Array.from({ length: 12 }, (_, i) => ({ ...CITA, idCita: i + 1 })));
        const r = await especialistaService.detalle(1);
        expect(r.horario).toHaveLength(1);
        expect(r.proximasCitas).toHaveLength(10);
    });

    test('404 ESPECIALISTA_NO_EXISTE', async () => {
        especialistaModel.buscarPorId.mockResolvedValue(null);
        await rechaza(especialistaService.detalle(99), 404, 'ESPECIALISTA_NO_EXISTE');
    });

    test('HU-31 / FR-010: el especialista ve sus datos y su horario', async () => {
        const r = await especialistaService.miInformacion({ idUsuario: 3 });
        expect(r).toMatchObject({ idEspecialista: 1, horario: expect.any(Array) });
        expect(r).not.toHaveProperty('proximasCitas');
    });

    test('HU-31: un usuario sin ficha de especialista -> 403', async () => {
        especialistaModel.buscarPorUsuario.mockResolvedValue(null);
        await rechaza(especialistaService.miInformacion({ idUsuario: 1 }), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US5 · HU-28
describe('US5 · editar (HU-28)', () => {
    const EDICION = { ...DATOS, contrasena: undefined, celular: '3105550099', especialidad: 'Periodoncia', updatedAt: VERSION };

    test('HU-28 esc.1 / FR-006: guarda datos profesionales (con versión) y personales del usuario', async () => {
        await especialistaService.actualizar(1, EDICION);
        expect(especialistaModel.actualizarConVersion).toHaveBeenCalledWith(1, expect.objectContaining({ especialidad: 'Periodoncia' }), new Date(VERSION), { tx: true });
        expect(usuarioModel.actualizarConVersion).toHaveBeenCalledWith(3, expect.objectContaining({ celular: '3105550099', idRol: 3 }), new Date(VERSION), { tx: true });
        expect(usuarioModel.buscarDuplicados).toHaveBeenCalledWith(expect.any(Object), 3);
    });

    test('HU-28 esc.2 / RN-07: documento o correo de otro usuario -> 409 DUPLICADO', async () => {
        usuarioModel.buscarDuplicados.mockResolvedValue({ correo: true, numeroDocumento: false, celular: false });
        await rechaza(especialistaService.actualizar(1, EDICION), 409, 'DUPLICADO');
    });

    test('HU-28 esc.3: campos vacíos o sin updatedAt -> 422', async () => {
        const detalles = await detallesDe(especialistaService.actualizar(1, { ...EDICION, nombre: '', updatedAt: undefined }));
        expect(detalles).toHaveProperty('nombre');
        expect(detalles).toHaveProperty('updatedAt');
    });

    test('Bloqueo optimista: versión vieja -> 409 DATOS_DESACTUALIZADOS', async () => {
        especialistaModel.actualizarConVersion.mockResolvedValue(0);
        await rechaza(especialistaService.actualizar(1, EDICION), 409, 'DATOS_DESACTUALIZADOS');
        expect(usuarioModel.actualizarConVersion).not.toHaveBeenCalled();
    });

    test('Un especialista inactivo no se edita -> 409', async () => {
        especialistaModel.buscarPorId.mockResolvedValue(unEspecialista({ estado: 'INACTIVO' }));
        await rechaza(especialistaService.actualizar(1, EDICION), 409, 'ESPECIALISTA_INACTIVO');
    });
});

// ---------------------------------------------------------------- US6 · HU-29
describe('US6 · cambiar estado (HU-29)', () => {
    test('HU-29 esc.1 / FR-007: sin citas pendientes se inactiva junto con su usuario', async () => {
        await especialistaService.cambiarEstado(1, { estado: 'inactivo' });
        expect(especialistaModel.bloquear).toHaveBeenCalledWith(1, { tx: true });
        expect(especialistaModel.cambiarEstado).toHaveBeenCalledWith(1, 'INACTIVO', { tx: true });
        expect(usuarioModel.cambiarEstado).toHaveBeenCalledWith(3, 'INACTIVO', { tx: true });
    });

    test('HU-29 esc.2 / FR-008 / RN-07: con citas pendientes -> 409 con la lista de citas', async () => {
        citaService.pendientesFuturasDeEspecialista.mockResolvedValue([CITA]);
        const error = await especialistaService.cambiarEstado(1, { estado: 'INACTIVO' }).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'CITAS_POR_REASIGNAR', detalles: { citas: [{ idCita: 1, fecha: '2026-12-01', horaInicio: '09:00', paciente: CITA.paciente }] } });
        expect(especialistaModel.cambiarEstado).not.toHaveBeenCalled();
    });

    test('Activar reactiva también al usuario; el mismo estado -> 409; estado inválido -> 422', async () => {
        especialistaModel.buscarPorId.mockResolvedValue(unEspecialista({ estado: 'INACTIVO' }));
        await especialistaService.cambiarEstado(1, { estado: 'ACTIVO' });
        expect(usuarioModel.cambiarEstado).toHaveBeenCalledWith(3, 'ACTIVO', { tx: true });
        await rechaza(especialistaService.cambiarEstado(1, { estado: 'INACTIVO' }), 409, 'MISMO_ESTADO');
        await rechaza(especialistaService.cambiarEstado(1, { estado: 'BORRADO' }), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US7 · HU-30
describe('US7 · eliminar (HU-30)', () => {
    beforeEach(() => especialistaModel.buscarPorId.mockResolvedValue(unEspecialista({ estado: 'INACTIVO' })));

    test('HU-30 esc.1 / FR-009: inactivo sin citas ni registros -> se elimina con su usuario', async () => {
        expect(await especialistaService.eliminar(1)).toEqual({ eliminado: true });
        expect(especialistaModel.eliminar).toHaveBeenCalledWith(1, { tx: true });
        expect(usuarioModel.eliminar).toHaveBeenCalledWith(3, { tx: true });
    });

    test('HU-30 esc.2 / RN-07: activo -> 409 ESPECIALISTA_ACTIVO', async () => {
        especialistaModel.buscarPorId.mockResolvedValue(unEspecialista());
        await rechaza(especialistaService.eliminar(1), 409, 'ESPECIALISTA_ACTIVO');
    });

    test('HU-30 esc.2 / RN-07: con citas -> 409 ESPECIALISTA_CON_CITAS', async () => {
        especialistaModel.contarCitas.mockResolvedValue(3);
        await rechaza(especialistaService.eliminar(1), 409, 'ESPECIALISTA_CON_CITAS');
        expect(especialistaModel.eliminar).not.toHaveBeenCalled();
    });

    test('HU-30 esc.2: con historias clínicas (verificador de la 009) -> 409 ESPECIALISTA_EN_USO', async () => {
        especialistaService.usos.registrar('historias_clinicas', async () => [{ idHistoria: 1 }]);
        const error = await especialistaService.eliminar(1).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'ESPECIALISTA_EN_USO', detalles: { usos: [{ tipo: 'historias_clinicas', cantidad: 1, detalle: [{ idHistoria: 1 }] }] } });
    });
});
