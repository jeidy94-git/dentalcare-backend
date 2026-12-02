/**
 * Reglas de negocio de usuario.service con los modelos simulados (sin MySQL).
 * Cada RN tiene caso de éxito y de rechazo: RN-04, RN-05, RN-26, RN-27 (constitución IV y VI).
 */
jest.mock('../../src/models/usuario.model');
jest.mock('../../src/models/rol.model');
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));

const bcrypt = require('bcryptjs');
const usuarioModel = require('../../src/models/usuario.model');
const rolModel = require('../../src/models/rol.model');
const db = require('../../src/config/database');
const pendientes = require('../../src/services/pendientes.service');
const usuarioService = require('../../src/services/usuario.service');

const VERSION = '2026-11-28T10:00:00.000-05:00';
const TX = { ejecutarConsulta: jest.fn() };

const ROLES = {
    1: { idRol: 1, nombreRol: 'ADMINISTRADOR', esBase: true, estado: 'ACTIVO' },
    2: { idRol: 2, nombreRol: 'RECEPCIONISTA', esBase: true, estado: 'ACTIVO' },
    3: { idRol: 3, nombreRol: 'ESPECIALISTA', esBase: true, estado: 'ACTIVO' },
    4: { idRol: 4, nombreRol: 'PACIENTE', esBase: true, estado: 'ACTIVO' },
    5: { idRol: 5, nombreRol: 'AUXILIAR', esBase: false, estado: 'INACTIVO' },
};

const permisos = (...lista) => new Set(lista);
const ADMIN = {
    idUsuario: 1,
    permisos: permisos('usuarios.ver', 'usuarios.crear', 'usuarios.editar', 'usuarios.cambiar_estado', 'usuarios.eliminar', 'roles.editar'),
};
const RECEPCION = { idUsuario: 2, permisos: permisos('usuarios.ver', 'usuarios.editar', 'usuarios.cambiar_estado') };

const unUsuario = (extra = {}) => ({
    idUsuario: 3,
    nombre: 'Roberto',
    apellido: 'Martínez',
    correo: 'dr.roberto@dentalcare.com',
    tipoDocumento: 'CC',
    numeroDocumento: '1010101003',
    celular: '3009990003',
    direccion: 'Carrera 48 # 45-30',
    ciudad: 'Rionegro',
    idRol: 3,
    nombreRol: 'ESPECIALISTA',
    estado: 'ACTIVO',
    createdAt: VERSION,
    updatedAt: VERSION,
    ...extra,
});
const USUARIO_ADMIN = unUsuario({ idUsuario: 1, nombre: 'Laura', idRol: 1, nombreRol: 'ADMINISTRADOR' });

const DATOS = {
    nombre: ' Valentina ',
    apellido: 'Ríos',
    correo: 'Valentina.Rios@Correo.com',
    tipoDocumento: 'cc',
    numeroDocumento: '1036999001',
    celular: '3105550001',
    direccion: 'Calle 5 # 6-07',
    ciudad: 'Rionegro',
    idRol: 3,
    contrasena: 'Segura2026',
};
const EDICION = { ...DATOS, contrasena: undefined, updatedAt: VERSION };

const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detallesDe = (promesa) => promesa.catch((e) => e.detalles);

beforeEach(() => {
    jest.resetAllMocks();
    pendientes.limpiar();
    db.transaccion.mockImplementation(async (cb) => cb(TX));
    rolModel.buscarPorId.mockImplementation(async (id) => ROLES[id] || null);
    usuarioModel.buscarPorId.mockResolvedValue(unUsuario());
    usuarioModel.buscarDuplicados.mockResolvedValue({ correo: false, numeroDocumento: false, celular: false });
    usuarioModel.crear.mockResolvedValue(30);
    usuarioModel.actualizarConVersion.mockResolvedValue(1);
    usuarioModel.cambiarEstado.mockResolvedValue(1);
    usuarioModel.eliminar.mockResolvedValue(1);
    usuarioModel.bloquearAdministradoresActivos.mockResolvedValue([1, 9]);
    usuarioModel.listar.mockResolvedValue([unUsuario()]);
    usuarioModel.contar.mockResolvedValue(1);
});

// ---------------------------------------------------------------- US1 · HU-11
describe('US1 · crear (HU-11)', () => {
    test('HU-11 esc.1 / FR-001: crea el usuario ACTIVO con hash bcrypt y correo en minúsculas', async () => {
        const creado = await usuarioService.crear(DATOS, ADMIN);
        const guardado = usuarioModel.crear.mock.calls[0][0];
        expect(guardado).toMatchObject({
            nombre: 'Valentina',
            correo: 'valentina.rios@correo.com',
            tipoDocumento: 'CC',
            idRol: 3,
        });
        expect(guardado).not.toHaveProperty('contrasena');
        expect(await bcrypt.compare('Segura2026', guardado.contrasenaHash)).toBe(true);
        expect(guardado.contrasenaHash).toMatch(/^\$2[aby]\$10\$/); // RNF-SEG-02: costo 10
        expect(creado).toEqual(unUsuario());
        expect(JSON.stringify(creado)).not.toMatch(/contrasena/i);
    });

    test('HU-11 esc.2 / RN-04 / FR-002: datos repetidos -> 409 DUPLICADO indicando cuáles', async () => {
        usuarioModel.buscarDuplicados.mockResolvedValue({ correo: true, numeroDocumento: false, celular: true });
        const error = await usuarioService.crear(DATOS, ADMIN).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'DUPLICADO' });
        expect(Object.keys(error.detalles).sort()).toEqual(['celular', 'correo']);
        expect(usuarioModel.crear).not.toHaveBeenCalled();
    });

    test('HU-11 esc.3 / RN-04: campos vacíos y sin rol -> 422 con cada campo', async () => {
        const detalles = await detallesDe(usuarioService.crear({}, ADMIN));
        expect(Object.keys(detalles).sort()).toEqual(
            ['apellido', 'celular', 'ciudad', 'contrasena', 'correo', 'direccion', 'idRol', 'nombre', 'numeroDocumento', 'tipoDocumento'].sort()
        );
    });

    test('HU-11: rol inexistente o inactivo -> 422 idRol', async () => {
        for (const idRol of [99, 5]) {
            const error = await usuarioService.crear({ ...DATOS, idRol }, ADMIN).catch((e) => e);
            expect(error).toMatchObject({ status: 422 });
            expect(error.detalles).toHaveProperty('idRol');
        }
    });

    test('HU-11: contraseña débil -> 422 (8–30, una mayúscula y un número)', async () => {
        for (const contrasena of ['Corta1', 'sinmayuscula1', 'SinNumeroAqui', `A1${'x'.repeat(29)}`]) {
            const detalles = await detallesDe(usuarioService.crear({ ...DATOS, contrasena }, ADMIN));
            expect(detalles).toHaveProperty('contrasena');
        }
    });

    test('HU-11: celular fuera de 10–12 dígitos, tipo de documento o correo inválidos -> 422', async () => {
        const detalles = await detallesDe(
            usuarioService.crear({ ...DATOS, celular: '310555', tipoDocumento: 'NIT', correo: 'no-es-correo' }, ADMIN)
        );
        expect(Object.keys(detalles).sort()).toEqual(['celular', 'correo', 'tipoDocumento']);
    });

    test('RN-26 / FR-013: crear un ADMINISTRADOR sin roles.editar -> 403', async () => {
        const conCrear = { idUsuario: 5, permisos: permisos('usuarios.crear') };
        const error = await usuarioService.crear({ ...DATOS, idRol: 1 }, conCrear).catch((e) => e);
        expect(error).toMatchObject({ status: 403, codigo: 'SIN_PERMISO', detalles: { requeridos: ['roles.editar'] } });
        expect(usuarioModel.crear).not.toHaveBeenCalled();
    });

    test('RN-26: con roles.editar sí crea un ADMINISTRADOR', async () => {
        await usuarioService.crear({ ...DATOS, idRol: 1 }, ADMIN);
        expect(usuarioModel.crear).toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------- US2 / US3 · HU-12, HU-13
describe('US2 / US3 · listar (HU-12, HU-13)', () => {
    test('FR-003: pagina y normaliza los filtros', async () => {
        const r = await usuarioService.listar({ q: ' 1036 ', estado: 'activo', rol: '4', page: '2', limit: '5' });
        expect(usuarioModel.listar).toHaveBeenCalledWith({ q: '1036', estado: 'ACTIVO', rol: 4, limit: 5, offset: 5 });
        expect(usuarioModel.contar).toHaveBeenCalledWith({ q: '1036', estado: 'ACTIVO', rol: 4 });
        expect(r.meta).toEqual({ page: 2, limit: 5, total: 1 });
    });

    test('FR-004: estado o rol inválidos -> 422', async () => {
        await rechaza(usuarioService.listar({ estado: 'borrado' }), 422, 'VALIDACION');
        await rechaza(usuarioService.listar({ rol: 'abc' }), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US6 · HU-16
describe('US6 · cambiarEstado (HU-16)', () => {
    test('HU-16 esc.1 / FR-008: inactiva al usuario en una transacción', async () => {
        await usuarioService.cambiarEstado(3, { estado: 'inactivo' }, RECEPCION);
        expect(usuarioModel.cambiarEstado).toHaveBeenCalledWith(3, 'INACTIVO', TX);
    });

    test('HU-16 esc.2: activa a un usuario inactivo', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(unUsuario({ estado: 'INACTIVO' }));
        await usuarioService.cambiarEstado(3, { estado: 'ACTIVO' }, RECEPCION);
        expect(usuarioModel.cambiarEstado).toHaveBeenCalledWith(3, 'ACTIVO', TX);
    });

    test('mismo estado -> 409 MISMO_ESTADO; estado inválido -> 422', async () => {
        await rechaza(usuarioService.cambiarEstado(3, { estado: 'ACTIVO' }, RECEPCION), 409, 'MISMO_ESTADO');
        await rechaza(usuarioService.cambiarEstado(3, { estado: 'PAUSADO' }, RECEPCION), 422, 'VALIDACION');
    });

    test('RN-03: activar un usuario cuyo rol está inactivo -> 409 ROL_INACTIVO', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(unUsuario({ estado: 'INACTIVO', idRol: 5, nombreRol: 'AUXILIAR' }));
        await rechaza(usuarioService.cambiarEstado(3, { estado: 'ACTIVO' }, RECEPCION), 409, 'ROL_INACTIVO');
    });

    test('RN-26 / FR-013: cambiar el estado de un administrador sin roles.editar -> 403', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(USUARIO_ADMIN);
        await rechaza(usuarioService.cambiarEstado(1, { estado: 'INACTIVO' }, RECEPCION), 403, 'SIN_PERMISO');
    });

    test('RN-27 / FR-014: inactivar al último administrador activo -> 409 ULTIMO_ADMINISTRADOR', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(USUARIO_ADMIN);
        usuarioModel.bloquearAdministradoresActivos.mockResolvedValue([1]);
        await rechaza(usuarioService.cambiarEstado(1, { estado: 'INACTIVO' }, ADMIN), 409, 'ULTIMO_ADMINISTRADOR');
        expect(usuarioModel.bloquearAdministradoresActivos).toHaveBeenCalledWith(TX);
        expect(usuarioModel.cambiarEstado).not.toHaveBeenCalled();
    });

    test('RN-27: si queda otro administrador activo, sí se inactiva', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(USUARIO_ADMIN);
        await usuarioService.cambiarEstado(1, { estado: 'INACTIVO' }, ADMIN);
        expect(usuarioModel.cambiarEstado).toHaveBeenCalledWith(1, 'INACTIVO', TX);
    });

    test('HU-16 esc.3: con citas futuras -> 409 CITAS_POR_REASIGNAR con la lista', async () => {
        pendientes.registrarVerificador(pendientes.TIPOS.CITAS_FUTURAS, async () => [{ idCita: 7 }, { idCita: 8 }]);
        const error = await usuarioService.cambiarEstado(3, { estado: 'INACTIVO' }, RECEPCION).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'CITAS_POR_REASIGNAR', detalles: { citas: [{ idCita: 7 }, { idCita: 8 }] } });
        expect(usuarioModel.cambiarEstado).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------- US5 · HU-15
describe('US5 · actualizar (HU-15)', () => {
    test('HU-15 esc.1 / FR-006: actualiza con la versión leída', async () => {
        await usuarioService.actualizar(3, { ...EDICION, celular: '3115550002' }, RECEPCION);
        expect(usuarioModel.actualizarConVersion).toHaveBeenCalledWith(
            3,
            expect.objectContaining({ celular: '3115550002', correo: 'valentina.rios@correo.com', idRol: 3 }),
            new Date(VERSION),
            TX
        );
        expect(usuarioModel.buscarDuplicados).toHaveBeenCalledWith(expect.any(Object), 3);
    });

    test('HU-15 esc.2 / RN-05 / FR-007: un usuario inactivo no se edita -> 409 USUARIO_INACTIVO', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(unUsuario({ estado: 'INACTIVO' }));
        await rechaza(usuarioService.actualizar(3, EDICION, RECEPCION), 409, 'USUARIO_INACTIVO');
    });

    test('HU-15 esc.3 / RN-04: duplicado -> 409; campo vacío -> 422', async () => {
        await rechaza(usuarioService.actualizar(3, { ...EDICION, nombre: '' }, RECEPCION), 422, 'VALIDACION');
        usuarioModel.buscarDuplicados.mockResolvedValue({ correo: false, numeroDocumento: true, celular: false });
        await rechaza(usuarioService.actualizar(3, EDICION, RECEPCION), 409, 'DUPLICADO');
    });

    test('HU-15 esc.4 / FR-007: versión vieja -> 409 DATOS_DESACTUALIZADOS; sin updatedAt -> 422', async () => {
        await rechaza(usuarioService.actualizar(3, { ...EDICION, updatedAt: undefined }, RECEPCION), 422, 'VALIDACION');
        usuarioModel.actualizarConVersion.mockResolvedValue(0);
        await rechaza(usuarioService.actualizar(3, EDICION, RECEPCION), 409, 'DATOS_DESACTUALIZADOS');
    });

    test('RN-26 / FR-013: cambiar el rol sin roles.editar -> 403', async () => {
        await rechaza(usuarioService.actualizar(3, { ...EDICION, idRol: 4 }, RECEPCION), 403, 'SIN_PERMISO');
        expect(usuarioModel.actualizarConVersion).not.toHaveBeenCalled();
    });

    test('RN-26: editar una cuenta de administrador sin roles.editar -> 403', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(USUARIO_ADMIN);
        await rechaza(usuarioService.actualizar(1, { ...EDICION, idRol: 1 }, RECEPCION), 403, 'SIN_PERMISO');
    });

    test('RN-26: con roles.editar sí cambia el rol', async () => {
        await usuarioService.actualizar(3, { ...EDICION, idRol: 4 }, ADMIN);
        expect(usuarioModel.actualizarConVersion).toHaveBeenCalledWith(3, expect.objectContaining({ idRol: 4 }), expect.any(Date), TX);
    });

    test('RN-27 / FR-014: quitarle el rol al último administrador -> 409 ULTIMO_ADMINISTRADOR', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(USUARIO_ADMIN);
        usuarioModel.bloquearAdministradoresActivos.mockResolvedValue([1]);
        await rechaza(usuarioService.actualizar(1, { ...EDICION, idRol: 3 }, ADMIN), 409, 'ULTIMO_ADMINISTRADOR');
    });

    test('no se puede asignar un rol inactivo -> 422', async () => {
        await rechaza(usuarioService.actualizar(3, { ...EDICION, idRol: 5 }, ADMIN), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US8 · HU-18
describe('US8 · perfil (HU-18)', () => {
    const PACIENTE = { idUsuario: 16, permisos: permisos('citas.ver') };

    test('HU-18 esc.1: devuelve los datos del usuario autenticado', async () => {
        await usuarioService.obtenerPerfil(PACIENTE);
        expect(usuarioModel.buscarPorId).toHaveBeenCalledWith(16);
    });

    test('HU-18 esc.2 / FR-011: el rol y el estado no se pueden cambiar desde el perfil', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(unUsuario({ idUsuario: 16, idRol: 4, nombreRol: 'PACIENTE' }));
        await usuarioService.actualizarPerfil(PACIENTE, { ...EDICION, idRol: 1, estado: 'INACTIVO' });
        const [id, datos] = usuarioModel.actualizarConVersion.mock.calls[0];
        expect(id).toBe(16);
        expect(datos.idRol).toBe(4);
        expect(datos).not.toHaveProperty('estado');
    });

    test('HU-18 esc.3: campo vacío -> 422', async () => {
        await rechaza(usuarioService.actualizarPerfil(PACIENTE, { ...EDICION, celular: '' }), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US7 · HU-17
describe('US7 · eliminar (HU-17)', () => {
    test('HU-17 esc.1 / RN-05 / FR-010: un usuario inactivo sin pendientes se elimina', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(unUsuario({ estado: 'INACTIVO' }));
        expect(await usuarioService.eliminar(3, ADMIN)).toEqual({ eliminado: true });
        expect(usuarioModel.eliminar).toHaveBeenCalledWith(3);
    });

    test('HU-17 esc.2 / RN-05: un usuario activo -> 409 USUARIO_ACTIVO', async () => {
        await rechaza(usuarioService.eliminar(3, ADMIN), 409, 'USUARIO_ACTIVO');
        expect(usuarioModel.eliminar).not.toHaveBeenCalled();
    });

    test('HU-17 esc.2 / RN-05: con acciones pendientes -> 409 USUARIO_CON_PENDIENTES', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(unUsuario({ estado: 'INACTIVO' }));
        pendientes.registrarVerificador(pendientes.TIPOS.COBROS_PENDIENTES, async () => [{ idVenta: 2 }]);
        const error = await usuarioService.eliminar(3, ADMIN).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'USUARIO_CON_PENDIENTES' });
        expect(error.detalles.pendientes[0]).toMatchObject({ tipo: 'cobros_pendientes', cantidad: 1 });
    });

    test('RN-26: eliminar una cuenta de administrador sin roles.editar -> 403', async () => {
        usuarioModel.buscarPorId.mockResolvedValue({ ...USUARIO_ADMIN, estado: 'INACTIVO' });
        const conEliminar = { idUsuario: 5, permisos: permisos('usuarios.eliminar') };
        await rechaza(usuarioService.eliminar(1, conEliminar), 403, 'SIN_PERMISO');
    });

    test('usuario inexistente -> 404', async () => {
        usuarioModel.buscarPorId.mockResolvedValue(null);
        await rechaza(usuarioService.eliminar(99, ADMIN), 404, 'USUARIO_NO_EXISTE');
    });
});
