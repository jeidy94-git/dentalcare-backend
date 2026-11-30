/**
 * API /api/v1/usuarios contra MySQL real (dentalcare_test) · spec 002 · HU-11..HU-18.
 * Cada bloque recrea la BD para no depender del orden de las pruebas.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { insertarUsuario } = require('../helpers/usuarios');
const { proximoDiaHabil } = require('../helpers/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const PACIENTE = bearer(USUARIOS.PACIENTE);
const SOFIA = 4; // especialista INACTIVA de la semilla

const api = {
    get: (url, auth = ADMIN) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = ADMIN) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = ADMIN) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};

const NUEVO = {
    nombre: 'Valentina',
    apellido: 'Ríos',
    correo: 'Valentina.Rios@gmail.com',
    tipoDocumento: 'CC',
    numeroDocumento: '1036999001',
    celular: '3105550001',
    direccion: 'Calle 5 # 6-07',
    ciudad: 'Rionegro',
    idRol: 3,
    contrasena: 'Segura2026',
};

/** Ningún dato de autenticación en la respuesta (RNF-SEG-02, FR-005). */
const sinContrasena = (body) => expect(JSON.stringify(body)).not.toMatch(/contrasena|password|\$2[aby]\$/i);

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 · HU-11
describe('US1 · POST /usuarios (HU-11)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-11 esc.1 / FR-001: registra un usuario activo -> 201 sin la contraseña', async () => {
        const res = await api.post('/usuarios', NUEVO);
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            nombre: 'Valentina',
            correo: 'valentina.rios@gmail.com',
            idRol: 3,
            nombreRol: 'ESPECIALISTA',
            estado: 'ACTIVO',
        });
        sinContrasena(res.body);
        const [{ contrasena_hash: hash }] = await db.ejecutarConsulta('SELECT contrasena_hash FROM USUARIO WHERE id_usuario = ?', [
            res.body.data.idUsuario,
        ]);
        expect(hash).toMatch(/^\$2[aby]\$10\$/);
    });

    test('HU-11 esc.2 / RN-04 / FR-002: correo, celular o documento repetidos -> 409 indicando cuál', async () => {
        const res = await api.post('/usuarios', {
            ...NUEVO,
            correo: 'ADMIN@dentalcare.com',
            numeroDocumento: '1036000101',
            celular: '3229998888',
        });
        esperarError(res, 409, 'DUPLICADO');
        expect(Object.keys(res.body.error.details).sort()).toEqual(['correo', 'numeroDocumento']);

        const celular = await api.post('/usuarios', { ...NUEVO, correo: 'otro@x.co', numeroDocumento: '777777', celular: '3009990001' });
        expect(Object.keys(celular.body.error.details)).toEqual(['celular']);
    });

    test('HU-11 esc.3: campos vacíos o sin rol -> 422 con el error de cada campo', async () => {
        const res = await api.post('/usuarios', { nombre: 'Sin datos' });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toEqual(
            expect.objectContaining({ idRol: expect.any(String), correo: expect.any(String), contrasena: expect.any(String) })
        );
    });

    test('HU-11: rol inactivo -> 422 idRol', async () => {
        await db.ejecutarConsulta("UPDATE ROL SET estado = 'INACTIVO' WHERE id_rol = 5");
        const res = await api.post('/usuarios', { ...NUEVO, correo: 'aux@x.co', numeroDocumento: '55555', celular: '3101112222', idRol: 5 });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toHaveProperty('idRol');
    });

    test('SC: el Recepcionista no registra usuarios (sin usuarios.crear) -> 403', async () => {
        esperarError(await api.post('/usuarios', NUEVO, RECEPCION), 403, 'SIN_PERMISO');
    });

    test('RN-26 / FR-013: con usuarios.crear pero sin roles.editar no se crea un ADMINISTRADOR -> 403', async () => {
        const rol = await api.post('/roles', { nombreRol: 'Coordinador', permisos: [6, 7] }); // usuarios.ver, usuarios.crear
        const idCoordinador = await insertarUsuario({ idRol: rol.body.data.idRol });
        const res = await api.post(
            '/usuarios',
            { ...NUEVO, correo: 'nuevo.admin@x.co', numeroDocumento: '66666', celular: '3101113333', idRol: 1 },
            bearer(idCoordinador)
        );
        esperarError(res, 403, 'SIN_PERMISO');
        expect(res.body.error.details.requeridos).toEqual(['roles.editar']);
    });
});

// ---------------------------------------------------------------- US2 · HU-12
describe('US2 · GET /usuarios (HU-12)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-12 esc.1 / FR-003: tabla con los datos de cada usuario, rol y estado, sin contraseña', async () => {
        const res = await api.get('/usuarios', RECEPCION);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 6 });
        expect(res.body.data[0]).toEqual(
            expect.objectContaining({
                nombre: expect.any(String),
                apellido: expect.any(String),
                numeroDocumento: expect.any(String),
                correo: expect.any(String),
                celular: expect.any(String),
                nombreRol: expect.any(String),
                estado: expect.any(String),
            })
        );
        expect(res.body.data.find((u) => u.idUsuario === SOFIA).estado).toBe('INACTIVO');
        sinContrasena(res.body);
    });

    test('FR-003: paginación', async () => {
        const res = await api.get('/usuarios?page=2&limit=4');
        expect(res.body.meta).toEqual({ page: 2, limit: 4, total: 6 });
        expect(res.body.data).toHaveLength(2);
    });

    test('SC-002 de la spec 001: un paciente sin usuarios.ver -> 403', async () => {
        esperarError(await api.get('/usuarios', PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US3 · HU-13
describe('US3 · GET /usuarios?q&rol&estado (HU-13)', () => {
    beforeAll(recrearBaseDePruebas);
    const ids = (res) => res.body.data.map((u) => u.idUsuario).sort((a, b) => a - b);

    test('HU-13 esc.1 / FR-004: «1036» devuelve solo los usuarios cuyos campos lo contienen', async () => {
        expect(ids(await api.get('/usuarios?q=1036', RECEPCION))).toEqual([16, 17]);
    });

    test('FR-004: busca por correo, celular y nombre de rol; filtra por rol y estado', async () => {
        expect(ids(await api.get('/usuarios?q=hotmail'))).toEqual([17]);
        expect(ids(await api.get('/usuarios?q=3009990002'))).toEqual([2]);
        expect(ids(await api.get('/usuarios?q=especialista'))).toEqual([3, 4]);
        expect(ids(await api.get('/usuarios?rol=4'))).toEqual([16, 17]);
        expect(ids(await api.get('/usuarios?estado=inactivo'))).toEqual([SOFIA]);
    });

    test('HU-13 esc.2: sin coincidencias -> 200 con data vacía; comodines literales', async () => {
        const res = await api.get('/usuarios?q=zzz');
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual([]);
        expect(res.body.meta.total).toBe(0);
        expect((await api.get('/usuarios?q=%25')).body.meta.total).toBe(0);
    });

    test('FR-004: estado o rol inválidos -> 422', async () => {
        esperarError(await api.get('/usuarios?estado=borrado'), 422, 'VALIDACION');
        esperarError(await api.get('/usuarios?rol=abc'), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US4 · HU-14
describe('US4 · GET /usuarios/:id (HU-14)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-14 esc.1 / FR-005: todos los datos excepto la contraseña', async () => {
        const res = await api.get('/usuarios/16', RECEPCION);
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({
            idUsuario: 16,
            nombre: 'Andrés',
            apellido: 'Galvis',
            correo: 'andres.galvis@gmail.com',
            tipoDocumento: 'CC',
            numeroDocumento: '1036000101',
            celular: '3001110001',
            direccion: 'Calle 10 # 43-12',
            ciudad: 'Rionegro',
            idRol: 4,
            nombreRol: 'PACIENTE',
            estado: 'ACTIVO',
            createdAt: expect.stringMatching(/-05:00$/),
            updatedAt: expect.stringMatching(/-05:00$/),
        });
    });

    test('HU-14 esc.2: usuario inexistente -> 404 con mensaje claro; :id inválido -> 422', async () => {
        const res = await api.get('/usuarios/999');
        esperarError(res, 404, 'USUARIO_NO_EXISTE');
        expect(res.body.error.message).toBe('Usuario no encontrado');
        esperarError(await api.get('/usuarios/abc'), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US5 · HU-15
describe('US5 · PUT /usuarios/:id (HU-15)', () => {
    beforeAll(recrearBaseDePruebas);
    const leer = async (id) => (await api.get(`/usuarios/${id}`)).body.data;
    const editable = (u) => {
        const { idUsuario, nombreRol, estado, createdAt, ...resto } = u; // eslint-disable-line no-unused-vars
        return resto;
    };

    test('HU-15 esc.1 / FR-006: cambiar celular y ciudad de un usuario activo', async () => {
        const actual = await leer(17);
        const res = await api.put('/usuarios/17', { ...editable(actual), celular: '3125550017', ciudad: 'Medellín' }, RECEPCION);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ celular: '3125550017', ciudad: 'Medellín' });
        expect(res.body.data.updatedAt).not.toBe(actual.updatedAt);
    });

    test('HU-15 esc.2 / RN-05 / FR-007: un usuario inactivo no se edita -> 409 USUARIO_INACTIVO', async () => {
        const sofia = await leer(SOFIA);
        esperarError(await api.put(`/usuarios/${SOFIA}`, editable(sofia)), 409, 'USUARIO_INACTIVO');
    });

    test('HU-15 esc.3 / RN-04: duplicado -> 409; campo vacío -> 422', async () => {
        const actual = await leer(16);
        esperarError(await api.put('/usuarios/16', { ...editable(actual), correo: 'admin@dentalcare.com' }), 409, 'DUPLICADO');
        esperarError(await api.put('/usuarios/16', { ...editable(actual), apellido: '' }), 422, 'VALIDACION');
    });

    test('HU-15 esc.4 / FR-007: formulario desactualizado -> 409 DATOS_DESACTUALIZADOS', async () => {
        const viejo = await leer(16);
        expect((await api.put('/usuarios/16', { ...editable(viejo), ciudad: 'Marinilla' })).status).toBe(200);
        esperarError(await api.put('/usuarios/16', { ...editable(viejo), ciudad: 'Guarne' }), 409, 'DATOS_DESACTUALIZADOS');
    });

    test('RN-26 / FR-013: el Recepcionista no cambia roles ni edita cuentas de administrador -> 403', async () => {
        const paciente = await leer(16);
        esperarError(await api.put('/usuarios/16', { ...editable(paciente), idRol: 1 }, RECEPCION), 403, 'SIN_PERMISO');
        const admin = await leer(1);
        esperarError(await api.put('/usuarios/1', { ...editable(admin), ciudad: 'Bogotá' }, RECEPCION), 403, 'SIN_PERMISO');
    });

    test('RN-27 / FR-014: quitarle el rol al único administrador -> 409 ULTIMO_ADMINISTRADOR', async () => {
        const admin = await leer(1);
        esperarError(await api.put('/usuarios/1', { ...editable(admin), idRol: 2 }), 409, 'ULTIMO_ADMINISTRADOR');
    });
});

// ---------------------------------------------------------------- US6 · HU-16
describe('US6 · PATCH /usuarios/:id/estado (HU-16)', () => {
    // Desde la spec 008 Roberto (usuario 3) tiene citas futuras: estas pruebas usan otro especialista sin citas.
    let idSinCitas;
    let SIN_CITAS;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        idSinCitas = await insertarUsuario({ idRol: 3, correo: 'especialista.libre@dentalcare.com' });
        SIN_CITAS = bearer(idSinCitas);
    });

    test('HU-16 esc.1 / FR-008 / FR-009: inactivado no puede actuar en su siguiente petición', async () => {
        expect((await api.get('/usuarios/me', SIN_CITAS)).status).toBe(200);
        const res = await api.patch(`/usuarios/${idSinCitas}/estado`, { estado: 'inactivo' }, RECEPCION);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.estado).toBe('INACTIVO');
        esperarError(await api.get('/usuarios/me', SIN_CITAS), 401, 'SESION_INVALIDA');
    });

    test('HU-16 esc.2: al activarlo recupera el acceso', async () => {
        expect((await api.patch(`/usuarios/${idSinCitas}/estado`, { estado: 'ACTIVO' }, RECEPCION)).status).toBe(200);
        expect((await api.get('/usuarios/me', SIN_CITAS)).status).toBe(200);
    });

    test('HU-16 esc.3 (con la spec 008): un especialista con citas futuras -> 409 CITAS_POR_REASIGNAR con la lista', async () => {
        const fecha = proximoDiaHabil(3);
        const r = await db.ejecutarConsulta(
            "INSERT INTO CITA (id_paciente, id_especialista, fecha, hora_inicio, hora_fin, estado) VALUES (1, 1, ?, '09:00', '09:30', 'PENDIENTE')",
            [fecha]
        );
        await db.ejecutarConsulta('INSERT INTO CITA_TRATAMIENTO (id_cita, id_tratamiento, precio) VALUES (?, 1, 50000)', [r.insertId]);

        const res = await api.patch('/usuarios/3/estado', { estado: 'INACTIVO' }, RECEPCION);
        esperarError(res, 409, 'CITAS_POR_REASIGNAR');
        expect(res.body.error.details.citas).toEqual(
            expect.arrayContaining([expect.objectContaining({ idCita: r.insertId, fecha, horaInicio: '09:00' })])
        );
        expect((await api.get('/usuarios/3')).body.data.estado).toBe('ACTIVO');
    });

    test('RN-27 / FR-014: inactivar al único administrador -> 409 ULTIMO_ADMINISTRADOR', async () => {
        esperarError(await api.patch('/usuarios/1/estado', { estado: 'INACTIVO' }), 409, 'ULTIMO_ADMINISTRADOR');
    });

    test('RN-27: con otro administrador activo sí se puede', async () => {
        const otro = await insertarUsuario({ idRol: 1, correo: 'admin2@dentalcare.com' });
        expect((await api.patch(`/usuarios/${otro}/estado`, { estado: 'INACTIVO' })).status).toBe(200);
    });

    test('RN-26 / FR-013: el Recepcionista no inactiva a un administrador -> 403', async () => {
        esperarError(await api.patch('/usuarios/1/estado', { estado: 'INACTIVO' }, RECEPCION), 403, 'SIN_PERMISO');
    });

    test('RN-03: activar un usuario cuyo rol está inactivo -> 409 ROL_INACTIVO', async () => {
        const id = await insertarUsuario({ idRol: 5, estado: 'INACTIVO' });
        await db.ejecutarConsulta("UPDATE ROL SET estado = 'INACTIVO' WHERE id_rol = 5");
        esperarError(await api.patch(`/usuarios/${id}/estado`, { estado: 'ACTIVO' }), 409, 'ROL_INACTIVO');
    });

    test('mismo estado -> 409; estado inválido -> 422; paciente -> 403', async () => {
        esperarError(await api.patch('/usuarios/16/estado', { estado: 'ACTIVO' }), 409, 'MISMO_ESTADO');
        esperarError(await api.patch('/usuarios/16/estado', { estado: 'X' }), 422, 'VALIDACION');
        esperarError(await api.patch('/usuarios/17/estado', { estado: 'INACTIVO' }, PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US8 · HU-18
describe('US8 · GET y PUT /usuarios/me (HU-18)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-18 esc.1 / FR-011: el paciente ve sus datos completos (sin permisos usuarios.*)', async () => {
        const res = await api.get('/usuarios/me', PACIENTE);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ idUsuario: 16, nombre: 'Andrés', nombreRol: 'PACIENTE' });
        sinContrasena(res.body);
    });

    test('HU-18 esc.2 / FR-011: edita celular y dirección; el rol y el estado no cambian', async () => {
        const yo = (await api.get('/usuarios/me', PACIENTE)).body.data;
        const res = await api.put(
            '/usuarios/me',
            { ...yo, celular: '3135550016', direccion: 'Carrera 1 # 2-03', idRol: 1, estado: 'INACTIVO' },
            PACIENTE
        );
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ celular: '3135550016', direccion: 'Carrera 1 # 2-03', idRol: 4, estado: 'ACTIVO' });
    });

    test('HU-18 esc.3: campo vacío -> 422; sin updatedAt -> 422', async () => {
        const yo = (await api.get('/usuarios/me', PACIENTE)).body.data;
        esperarError(await api.put('/usuarios/me', { ...yo, ciudad: '' }, PACIENTE), 422, 'VALIDACION');
        esperarError(await api.put('/usuarios/me', { ...yo, updatedAt: undefined }, PACIENTE), 422, 'VALIDACION');
    });

    test('sin token -> 401', async () => {
        esperarError(await request(app).get('/api/v1/usuarios/me'), 401, 'TOKEN_REQUERIDO');
    });
});

// ---------------------------------------------------------------- US7 · HU-17
describe('US7 · DELETE /usuarios/:id (HU-17)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-17 esc.1 / RN-05 / FR-010: un usuario inactivo sin pendientes se elimina', async () => {
        const res = await api.delete(`/usuarios/${SOFIA}`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true, data: { eliminado: true }, meta: null, error: null });
        esperarError(await api.get(`/usuarios/${SOFIA}`), 404, 'USUARIO_NO_EXISTE');
    });

    test('HU-17 esc.2 / RN-05: un usuario activo no se elimina -> 409 USUARIO_ACTIVO', async () => {
        esperarError(await api.delete('/usuarios/2'), 409, 'USUARIO_ACTIVO');
    });

    test('solo el Administrador elimina (sin usuarios.eliminar -> 403); inexistente -> 404', async () => {
        esperarError(await api.delete('/usuarios/17', RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await api.delete('/usuarios/999'), 404, 'USUARIO_NO_EXISTE');
    });
});
