/**
 * Reglas de negocio de rol.service con los modelos simulados (sin MySQL).
 * Cada RN tiene caso de éxito y de rechazo (constitución IV y VI).
 */
jest.mock('../../src/models/rol.model');
jest.mock('../../src/models/permiso.model');
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));

const rolModel = require('../../src/models/rol.model');
const permisoModel = require('../../src/models/permiso.model');
const db = require('../../src/config/database');
const rolService = require('../../src/services/rol.service');

const VERSION = '2026-11-27T10:00:00.000-05:00';
const TX = { ejecutarConsulta: jest.fn() };

const unRol = (extra = {}) => ({
    idRol: 5,
    nombreRol: 'AUXILIAR',
    descripcion: 'Apoyo clínico',
    esBase: false,
    estado: 'ACTIVO',
    createdAt: VERSION,
    updatedAt: VERSION,
    ...extra,
});
const ADMIN = unRol({ idRol: 1, nombreRol: 'ADMINISTRADOR', esBase: true });

const unPermiso = (idPermiso, nombre) => {
    const [modulo, accion] = nombre.split('.');
    return { idPermiso, modulo, accion, nombre, descripcion: nombre };
};
const ROLES_TODOS = ['roles.ver', 'roles.crear', 'roles.editar', 'roles.cambiar_estado', 'roles.eliminar'].map((n, i) =>
    unPermiso(i + 1, n)
);
const CITAS_VER = unPermiso(31, 'citas.ver');
const CITAS_CREAR = unPermiso(32, 'citas.crear');
const CATALOGO = [...ROLES_TODOS, CITAS_VER, CITAS_CREAR];

const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });

beforeEach(() => {
    jest.resetAllMocks();
    db.transaccion.mockImplementation(async (callback) => callback(TX));
    rolModel.buscarPorId.mockResolvedValue(unRol());
    rolModel.buscarPorNombre.mockResolvedValue(null);
    rolModel.listarUsuarios.mockResolvedValue([]);
    rolModel.crear.mockResolvedValue(6);
    rolModel.actualizarConVersion.mockResolvedValue(1);
    rolModel.tocar.mockResolvedValue(1);
    rolModel.cambiarEstado.mockResolvedValue(1);
    rolModel.inactivarUsuarios.mockResolvedValue(0);
    rolModel.contarUsuarios.mockResolvedValue({ total: 0, activos: 0 });
    permisoModel.listarPorRol.mockResolvedValue([CITAS_VER]);
    permisoModel.buscarPorIds.mockImplementation(async (ids) => CATALOGO.filter((p) => ids.includes(p.idPermiso)));
    permisoModel.contarDeRol.mockResolvedValue(1);
    permisoModel.quitarDeRol.mockResolvedValue(1);
});

// ---------------------------------------------------------------- US1 · HU-01
describe('US1 · crear (HU-01)', () => {
    const datos = { nombreRol: '  Higienista ', descripcion: 'Profilaxis', permisos: [31, 32, 31] };

    test('HU-01 esc.1 / FR-001: crea el rol y sus permisos en una transacción', async () => {
        const detalle = await rolService.crear(datos);
        expect(db.transaccion).toHaveBeenCalledTimes(1);
        expect(rolModel.crear).toHaveBeenCalledWith(
            { nombreRol: 'HIGIENISTA', descripcion: 'Profilaxis', estado: 'ACTIVO' },
            TX
        );
        expect(permisoModel.reemplazarDeRol).toHaveBeenCalledWith(6, [31, 32], TX);
        expect(detalle).toHaveProperty('modulos');
    });

    test('FR-001: acepta estado INACTIVO en minúsculas', async () => {
        await rolService.crear({ ...datos, estado: 'inactivo' });
        expect(rolModel.crear).toHaveBeenCalledWith(expect.objectContaining({ estado: 'INACTIVO' }), TX);
    });

    test('RN-02 / FR-002: nombre duplicado -> 409 ROL_DUPLICADO', async () => {
        rolModel.buscarPorNombre.mockResolvedValue(unRol({ idRol: 9, nombreRol: 'HIGIENISTA' }));
        await rechaza(rolService.crear(datos), 409, 'ROL_DUPLICADO');
        expect(db.transaccion).not.toHaveBeenCalled();
    });

    test('RN-02 / FR-015: sin permisos -> 422 con details.permisos', async () => {
        const error = await rolService.crear({ ...datos, permisos: [] }).catch((e) => e);
        expect(error).toMatchObject({ status: 422, codigo: 'VALIDACION' });
        expect(error.detalles).toHaveProperty('permisos');
    });

    test('HU-01 esc.3: nombre vacío o de más de 40 caracteres -> 422 nombreRol', async () => {
        for (const nombreRol of ['', 'x'.repeat(41), 'ab']) {
            const error = await rolService.crear({ ...datos, nombreRol }).catch((e) => e);
            expect(error).toMatchObject({ status: 422 });
            expect(error.detalles).toHaveProperty('nombreRol');
        }
    });

    test('HU-01 esc.3: descripción de más de 120 caracteres -> 422', async () => {
        await rechaza(rolService.crear({ ...datos, descripcion: 'x'.repeat(121) }), 422, 'VALIDACION');
    });

    test('FR-014: permiso inexistente -> 422 PERMISO_NO_EXISTE', async () => {
        await rechaza(rolService.crear({ ...datos, permisos: [31, 999] }), 422, 'PERMISO_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US2 · HU-02
describe('US2 · actualizar (HU-02)', () => {
    const datos = { nombreRol: 'Auxiliar clínico', descripcion: 'Nueva', updatedAt: VERSION };

    test('HU-02 esc.2 / FR-003: actualiza con la versión leída (bloqueo optimista)', async () => {
        await rolService.actualizar(5, datos);
        expect(rolModel.actualizarConVersion).toHaveBeenCalledWith(
            5,
            { nombreRol: 'AUXILIAR CLÍNICO', descripcion: 'Nueva' },
            new Date(VERSION),
            TX
        );
        expect(permisoModel.reemplazarDeRol).not.toHaveBeenCalled();
    });

    test('FR-003: con permisos, también los reemplaza en la misma transacción', async () => {
        await rolService.actualizar(5, { ...datos, permisos: [31, 32] });
        expect(permisoModel.reemplazarDeRol).toHaveBeenCalledWith(5, [31, 32], TX);
    });

    test('HU-02 esc.3 / FR-004: versión distinta -> 409 DATOS_DESACTUALIZADOS', async () => {
        rolModel.actualizarConVersion.mockResolvedValue(0);
        await rechaza(rolService.actualizar(5, datos), 409, 'DATOS_DESACTUALIZADOS');
    });

    test('FR-004: sin updatedAt -> 422 con details.updatedAt', async () => {
        const error = await rolService.actualizar(5, { ...datos, updatedAt: undefined }).catch((e) => e);
        expect(error).toMatchObject({ status: 422 });
        expect(error.detalles).toHaveProperty('updatedAt');
    });

    test('RN-01: renombrar un rol base -> 409 ROL_BASE', async () => {
        rolModel.buscarPorId.mockResolvedValue(unRol({ idRol: 2, nombreRol: 'RECEPCIONISTA', esBase: true }));
        await rechaza(rolService.actualizar(2, datos), 409, 'ROL_BASE');
    });

    test('RN-01: un rol base sí puede cambiar su descripción', async () => {
        rolModel.buscarPorId.mockResolvedValue(unRol({ idRol: 2, nombreRol: 'RECEPCIONISTA', esBase: true }));
        await rolService.actualizar(2, { ...datos, nombreRol: 'recepcionista' });
        expect(rolModel.actualizarConVersion).toHaveBeenCalled();
    });

    test('HU-03 esc.2: un rol inactivo no se edita -> 409 ROL_INACTIVO', async () => {
        rolModel.buscarPorId.mockResolvedValue(unRol({ estado: 'INACTIVO' }));
        await rechaza(rolService.actualizar(5, datos), 409, 'ROL_INACTIVO');
    });

    test('HU-02 esc.4 / FR-005: nombre duplicado -> 409, campo vacío -> 422', async () => {
        await rechaza(rolService.actualizar(5, { ...datos, nombreRol: '' }), 422, 'VALIDACION');
        rolModel.buscarPorNombre.mockResolvedValue(unRol({ idRol: 2 }));
        await rechaza(rolService.actualizar(5, datos), 409, 'ROL_DUPLICADO');
    });

    test('rol inexistente -> 404 ROL_NO_EXISTE', async () => {
        rolModel.buscarPorId.mockResolvedValue(null);
        await rechaza(rolService.actualizar(99, datos), 404, 'ROL_NO_EXISTE');
    });

    test('RN-04 / FR-019: permisos que le quitan roles.editar al ADMINISTRADOR -> 409 PERMISO_PROTEGIDO', async () => {
        rolModel.buscarPorId.mockResolvedValue(ADMIN);
        const sinEditar = ROLES_TODOS.filter((p) => p.nombre !== 'roles.editar').map((p) => p.idPermiso);
        const error = await rolService
            .actualizar(1, { ...datos, nombreRol: 'ADMINISTRADOR', permisos: sinEditar })
            .catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'PERMISO_PROTEGIDO' });
        expect(error.detalles.permisos).toEqual(['roles.editar']);
    });
});

// ---------------------------------------------------------------- US6 · HU-06
describe('US6 · cambiarEstado (HU-06)', () => {
    test('HU-06 esc.1 / RN-03 / FR-010: inactivar un rol con 3 usuarios los inactiva en la misma transacción', async () => {
        rolModel.inactivarUsuarios.mockResolvedValue(3);
        const r = await rolService.cambiarEstado(5, { estado: 'inactivo' });
        expect(rolModel.cambiarEstado).toHaveBeenCalledWith(5, 'INACTIVO', TX);
        expect(rolModel.inactivarUsuarios).toHaveBeenCalledWith(5, TX);
        expect(r.usuariosInactivados).toBe(3);
    });

    test('HU-06 esc.2: activar NO reactiva a los usuarios', async () => {
        rolModel.buscarPorId.mockResolvedValue(unRol({ estado: 'INACTIVO' }));
        const r = await rolService.cambiarEstado(5, { estado: 'ACTIVO' });
        expect(rolModel.inactivarUsuarios).not.toHaveBeenCalled();
        expect(r.usuariosInactivados).toBe(0);
    });

    test('HU-06 esc.3 / RN-01 / FR-011: inactivar un rol base -> 409 ROL_BASE', async () => {
        rolModel.buscarPorId.mockResolvedValue(ADMIN);
        await rechaza(rolService.cambiarEstado(1, { estado: 'INACTIVO' }), 409, 'ROL_BASE');
        expect(db.transaccion).not.toHaveBeenCalled();
    });

    test('mismo estado -> 409 MISMO_ESTADO', async () => {
        await rechaza(rolService.cambiarEstado(5, { estado: 'ACTIVO' }), 409, 'MISMO_ESTADO');
    });

    test('estado inválido o ausente -> 422', async () => {
        await rechaza(rolService.cambiarEstado(5, { estado: 'BORRADO' }), 422, 'VALIDACION');
        await rechaza(rolService.cambiarEstado(5, {}), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US8 · HU-08
describe('US8 · reemplazarPermisos (HU-08)', () => {
    test('HU-08 esc.2 / FR-014: deja exactamente citas.ver y citas.crear y actualiza la versión', async () => {
        await rolService.reemplazarPermisos(5, { permisos: [31, 32] });
        expect(rolModel.tocar).toHaveBeenCalledWith(5, null, TX);
        expect(permisoModel.reemplazarDeRol).toHaveBeenCalledWith(5, [31, 32], TX);
    });

    test('FR-004: con updatedAt viejo -> 409 DATOS_DESACTUALIZADOS', async () => {
        rolModel.tocar.mockResolvedValue(0);
        await rechaza(
            rolService.reemplazarPermisos(5, { permisos: [31], updatedAt: VERSION }),
            409,
            'DATOS_DESACTUALIZADOS'
        );
        expect(permisoModel.reemplazarDeRol).not.toHaveBeenCalled();
    });

    test('HU-08 esc.3 / RN-02 / FR-015: lista vacía -> 422', async () => {
        await rechaza(rolService.reemplazarPermisos(5, { permisos: [] }), 422, 'VALIDACION');
    });

    test('id de permiso inexistente -> 422 PERMISO_NO_EXISTE', async () => {
        await rechaza(rolService.reemplazarPermisos(5, { permisos: [31, 777] }), 422, 'PERMISO_NO_EXISTE');
    });

    test('rol inactivo -> 409 ROL_INACTIVO', async () => {
        rolModel.buscarPorId.mockResolvedValue(unRol({ estado: 'INACTIVO' }));
        await rechaza(rolService.reemplazarPermisos(5, { permisos: [31] }), 409, 'ROL_INACTIVO');
    });

    test('RN-04 / FR-019: ADMINISTRADOR sin algún roles.* -> 409 PERMISO_PROTEGIDO', async () => {
        rolModel.buscarPorId.mockResolvedValue(ADMIN);
        await rechaza(rolService.reemplazarPermisos(1, { permisos: [31, 32] }), 409, 'PERMISO_PROTEGIDO');
    });

    test('RN-04: ADMINISTRADOR conservando todos los roles.* sí se puede modificar', async () => {
        rolModel.buscarPorId.mockResolvedValue(ADMIN);
        await rolService.reemplazarPermisos(1, { permisos: [1, 2, 3, 4, 5, 31] });
        expect(permisoModel.reemplazarDeRol).toHaveBeenCalledWith(1, [1, 2, 3, 4, 5, 31], TX);
    });
});
