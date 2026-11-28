/**
 * API /api/v1/roles contra MySQL real (dentalcare_test).
 * Cada escenario de aceptación de la spec 001 con su caso de éxito y de error (constitución VI).
 * Cada bloque recrea la BD para no depender del orden de las pruebas.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const PACIENTE = bearer(USUARIOS.PACIENTE);
const AUXILIAR = 5;

const api = {
    get: (url, auth = ADMIN) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = ADMIN) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = ADMIN) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 · HU-01
describe('US1 · POST /roles (HU-01)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-01 esc.1: crea el rol con sus permisos -> 201 con el detalle', async () => {
        const res = await api.post('/roles', {
            nombreRol: 'Higienista',
            descripcion: 'Profilaxis y limpieza dental',
            permisos: [31, 32],
        });
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            nombreRol: 'HIGIENISTA',
            descripcion: 'Profilaxis y limpieza dental',
            esBase: false,
            estado: 'ACTIVO',
            usuarios: [],
            totalUsuariosActivos: 0,
        });
        expect(res.body.data.modulos).toEqual([
            {
                modulo: 'citas',
                permisos: [
                    expect.objectContaining({ idPermiso: 31, nombre: 'citas.ver' }),
                    expect.objectContaining({ idPermiso: 32, nombre: 'citas.crear' }),
                ],
            },
        ]);
        expect(res.body.data.updatedAt).toMatch(/-05:00$/);
    });

    test('HU-01 esc.2 / RN-02: nombre ya registrado (sin importar mayúsculas) -> 409 ROL_DUPLICADO', async () => {
        const res = await api.post('/roles', { nombreRol: 'higienista', permisos: [31] });
        esperarError(res, 409, 'ROL_DUPLICADO');
        expect(res.body.error.message).toBe('Ya existe un rol con ese nombre');
    });

    test('HU-01 esc.3: campos vacíos y ningún permiso -> 422 con el error de cada campo', async () => {
        const res = await api.post('/roles', { nombreRol: '', permisos: [] });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toEqual(
            expect.objectContaining({ nombreRol: expect.any(String), permisos: expect.any(String) })
        );
    });

    test('HU-01 esc.3: nombre de más de 40 caracteres -> 422', async () => {
        const res = await api.post('/roles', { nombreRol: 'x'.repeat(41), permisos: [31] });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toHaveProperty('nombreRol');
    });

    test('sin cuerpo JSON -> 422 (no 500)', async () => {
        esperarError(await request(app).post('/api/v1/roles').set(...ADMIN), 422, 'VALIDACION');
    });

    test('SC-002: un paciente sin roles.crear -> 403 SIN_PERMISO', async () => {
        esperarError(await api.post('/roles', { nombreRol: 'Otro', permisos: [31] }, PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US2 · HU-02
describe('US2 · GET y PUT /roles/:id (HU-02)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-02 esc.1: el formulario recibe datos, permisos actuales y updatedAt', async () => {
        const res = await api.get(`/roles/${AUXILIAR}`);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({ idRol: AUXILIAR, nombreRol: 'AUXILIAR', esBase: false });
        expect(res.body.data.modulos.map((g) => g.modulo)).toEqual(['citas', 'pacientes']);
        expect(res.body.data.updatedAt).toEqual(expect.any(String));
    });

    test('HU-02 esc.2: cambios válidos -> 200 con un updatedAt nuevo', async () => {
        const { updatedAt } = (await api.get(`/roles/${AUXILIAR}`)).body.data;
        const res = await api.put(`/roles/${AUXILIAR}`, {
            nombreRol: 'Auxiliar odontológico',
            descripcion: 'Apoyo en consulta',
            permisos: [31, 32, 21],
            updatedAt,
        });
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({ nombreRol: 'AUXILIAR ODONTOLÓGICO', descripcion: 'Apoyo en consulta' });
        expect(res.body.data.updatedAt).not.toBe(updatedAt);
        expect(res.body.data.modulos.flatMap((g) => g.permisos.map((p) => p.idPermiso)).sort()).toEqual([21, 31, 32]);
    });

    test('HU-02 esc.3 / FR-004: otro usuario modificó el rol -> 409 DATOS_DESACTUALIZADOS', async () => {
        const { updatedAt } = (await api.get(`/roles/${AUXILIAR}`)).body.data;
        const primero = await api.put(`/roles/${AUXILIAR}`, { nombreRol: 'Auxiliar A', updatedAt });
        expect(primero.status).toBe(200);
        const segundo = await api.put(`/roles/${AUXILIAR}`, { nombreRol: 'Auxiliar B', updatedAt });
        esperarError(segundo, 409, 'DATOS_DESACTUALIZADOS');
    });

    test('HU-02 esc.4: campo vacío -> 422; nombre duplicado -> 409', async () => {
        const { updatedAt } = (await api.get(`/roles/${AUXILIAR}`)).body.data;
        esperarError(await api.put(`/roles/${AUXILIAR}`, { nombreRol: '', updatedAt }), 422, 'VALIDACION');
        esperarError(await api.put(`/roles/${AUXILIAR}`, { nombreRol: 'recepcionista', updatedAt }), 409, 'ROL_DUPLICADO');
    });

    test('FR-004: PUT sin updatedAt -> 422', async () => {
        const res = await api.put(`/roles/${AUXILIAR}`, { nombreRol: 'Auxiliar' });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toHaveProperty('updatedAt');
    });

    test('RN-04 / FR-019: quitarle roles.* al ADMINISTRADOR al editar -> 409 PERMISO_PROTEGIDO', async () => {
        const { updatedAt } = (await api.get('/roles/1')).body.data;
        const res = await api.put('/roles/1', { nombreRol: 'ADMINISTRADOR', permisos: [31], updatedAt });
        esperarError(res, 409, 'PERMISO_PROTEGIDO');
    });

    test('RN-01: renombrar un rol base -> 409 ROL_BASE', async () => {
        const { updatedAt } = (await api.get('/roles/2')).body.data;
        esperarError(await api.put('/roles/2', { nombreRol: 'Recepción', updatedAt }), 409, 'ROL_BASE');
    });
});

// ---------------------------------------------------------------- US6 · HU-06
describe('US6 · PATCH /roles/:id/estado (HU-06)', () => {
    beforeAll(async () => {
        await recrearBaseDePruebas();
        // Tres usuarios activos con el rol AUXILIAR (mismo hash bcrypt válido de la semilla).
        for (const n of [1, 2, 3]) {
            await db.ejecutarConsulta(
                `INSERT INTO USUARIO (id_rol, email, password_hash)
                 SELECT ?, ?, password_hash FROM USUARIO WHERE id_usuario = 1`,
                [AUXILIAR, `auxiliar${n}@dentalcare.com`]
            );
        }
    });

    const estadosUsuarios = async () =>
        (await db.ejecutarConsulta('SELECT estado FROM USUARIO WHERE id_rol = ?', [AUXILIAR])).map((f) => f.estado);

    test('HU-06 esc.1 / RN-03: inactivar un rol con 3 usuarios inactiva rol y usuarios', async () => {
        const detalle = (await api.get(`/roles/${AUXILIAR}`)).body.data;
        expect(detalle.totalUsuariosActivos).toBe(3); // dato para el mensaje de confirmación (FR-010)

        const res = await api.patch(`/roles/${AUXILIAR}/estado`, { estado: 'inactivo' });
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.usuariosInactivados).toBe(3);
        expect(res.body.data.rol.estado).toBe('INACTIVO');
        expect(await estadosUsuarios()).toEqual(['INACTIVO', 'INACTIVO', 'INACTIVO']);
    });

    test('HU-03 esc.2: un rol inactivo no se puede editar -> 409 ROL_INACTIVO', async () => {
        const { updatedAt } = (await api.get(`/roles/${AUXILIAR}`)).body.data;
        esperarError(await api.put(`/roles/${AUXILIAR}`, { nombreRol: 'Auxiliar', updatedAt }), 409, 'ROL_INACTIVO');
    });

    test('HU-06 esc.2: activar el rol no reactiva a sus usuarios', async () => {
        const res = await api.patch(`/roles/${AUXILIAR}/estado`, { estado: 'ACTIVO' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ usuariosInactivados: 0, rol: { estado: 'ACTIVO' } });
        expect(await estadosUsuarios()).toEqual(['INACTIVO', 'INACTIVO', 'INACTIVO']);
    });

    test('HU-06 esc.3 / RN-01 / FR-011: inactivar un rol base -> 409 ROL_BASE', async () => {
        esperarError(await api.patch('/roles/2/estado', { estado: 'INACTIVO' }), 409, 'ROL_BASE');
    });

    test('mismo estado -> 409; estado inválido -> 422', async () => {
        esperarError(await api.patch(`/roles/${AUXILIAR}/estado`, { estado: 'ACTIVO' }), 409, 'MISMO_ESTADO');
        esperarError(await api.patch(`/roles/${AUXILIAR}/estado`, { estado: 'PAUSADO' }), 422, 'VALIDACION');
    });

    test('SC-002: un paciente sin roles.cambiar_estado -> 403', async () => {
        esperarError(await api.patch(`/roles/${AUXILIAR}/estado`, { estado: 'INACTIVO' }, PACIENTE), 403, 'SIN_PERMISO');
    });
});
