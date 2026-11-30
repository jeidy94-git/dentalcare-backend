/**
 * API /api/v1/especialistas contra MySQL real (dentalcare_test) · spec 004 · HU-24..HU-31 · RN-07.
 * Cada bloque recrea la BD para no depender del orden de las pruebas. Fechas relativas a hoy.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { proximoDiaHabil } = require('../helpers/fechas');
const { ahoraBogota, sumarDias, diaSemana } = require('../../src/utils/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ROBERTO = bearer(USUARIOS.ESPECIALISTA); // especialista 1
const LUNES = proximoDiaHabil(1);
const HOY = ahoraBogota().fecha;

const api = {
    get: (url, auth = ADMIN) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = ADMIN) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = ADMIN) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};

let secuencia = 0;
/** Datos válidos y únicos de HU-24. */
function nuevo(extra = {}) {
    secuencia += 1;
    const n = String(secuencia).padStart(3, '0');
    return {
        nombre: 'Valentina', apellido: 'Ríos', fechaNacimiento: '1990-06-20', fechaContrato: HOY, tipoDocumento: 'CC',
        numeroDocumento: `1036999${n}`, celular: `3105550${n}`, correo: `valentina${n}@dentalcare.com`,
        direccion: 'Calle 50 # 40-10', ciudad: 'Rionegro', contrasena: 'Especialista2026*', tipo: 'ODONTOLOGO',
        especialidad: 'Ortodoncia', registroProfesional: `RP-05-${n}`, ...extra,
    };
}

/** Cita PENDIENTE del especialista directamente en la BD (fecha futura). */
async function citaPendiente(idEspecialista, estado = 'PENDIENTE') {
    const fecha = estado === 'PENDIENTE' ? LUNES : sumarDias(HOY, -10);
    const { insertId } = await db.ejecutarConsulta(
        "INSERT INTO CITA (id_paciente, id_especialista, fecha, hora_inicio, hora_fin, estado) VALUES (1, ?, ?, '08:00', '08:30', ?)",
        [idEspecialista, fecha, estado]
    );
    return insertId;
}

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 · HU-24
describe('US1 · POST /especialistas (HU-24)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-24 esc.1 / FR-001: crea el especialista activo y su usuario con rol Especialista (puede iniciar sesión)', async () => {
        const datos = nuevo();
        const res = await api.post('/especialistas', datos);
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            nombre: 'Valentina', correo: datos.correo, tipo: 'ODONTOLOGO', especialidad: 'Ortodoncia', estado: 'ACTIVO',
            colorAgenda: '#0F766E', horario: [], proximasCitas: [],
        });
        expect(JSON.stringify(res.body)).not.toMatch(/contrasena|\$2[aby]\$/);
        const [usuario] = await db.ejecutarConsulta('SELECT id_rol, estado FROM USUARIO WHERE id_usuario = ?', [res.body.data.idUsuario]);
        expect(usuario).toEqual({ id_rol: 3, estado: 'ACTIVO' });
        const login = await request(app).post('/api/v1/auth/login').send({ correo: datos.correo, contrasena: datos.contrasena });
        expect(login.status).toBe(200);
    });

    test('HU-24 esc.2 / RN-07: documento o correo ya registrado -> 409 DUPLICADO', async () => {
        const res = await api.post('/especialistas', nuevo({ correo: 'dr.roberto@dentalcare.com', numeroDocumento: '1010101003' }));
        esperarError(res, 409, 'DUPLICADO');
        expect(Object.keys(res.body.error.details).sort()).toEqual(['correo', 'numeroDocumento']);
    });

    test('HU-24 esc.3 / FR-002: menor de edad o contrato a más de 30 días -> 422', async () => {
        const res = await api.post('/especialistas', nuevo({ fechaNacimiento: sumarDias(HOY, -365 * 10), fechaContrato: sumarDias(HOY, 45) }));
        esperarError(res, 422, 'VALIDACION');
        expect(Object.keys(res.body.error.details).sort()).toEqual(['fechaContrato', 'fechaNacimiento']);
    });

    test('Caso límite: odontólogo sin registro profesional -> 422; el auxiliar no lo requiere -> 201', async () => {
        esperarError(await api.post('/especialistas', nuevo({ registroProfesional: '' })), 422, 'VALIDACION');
        const auxiliar = await api.post('/especialistas', nuevo({ tipo: 'AUXILIAR', registroProfesional: '' }));
        expect(auxiliar.status).toBe(201);
        expect(auxiliar.body.data.registroProfesional).toBeNull();
    });

    test('Solo el Administrador registra: el Recepcionista -> 403', async () => {
        esperarError(await api.post('/especialistas', nuevo(), RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US2 / US3 / US4 · HU-25..HU-27
describe('US2 / US3 / US4 · GET /especialistas (HU-25, HU-26, HU-27)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-25 esc.1 / FR-003: lista con identificación, contacto, tipo, estado y acciones', async () => {
        const res = await api.get('/especialistas');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 1 });
        expect(res.body.data[0]).toMatchObject({
            idEspecialista: 1, nombre: 'Roberto', numeroDocumento: '1010101003', celular: '3009990003',
            correo: 'dr.roberto@dentalcare.com', tipo: 'ODONTOLOGO', estado: 'ACTIVO', acciones: ['ver', 'editar', 'cambiar_estado'],
        });
    });

    test('HU-26 / FR-004: busca por nombre o documento y filtra por estado y tipo', async () => {
        expect((await api.get('/especialistas?q=martínez')).body.meta.total).toBe(1);
        expect((await api.get('/especialistas?q=1010101003')).body.meta.total).toBe(1);
        expect((await api.get('/especialistas?q=nadie')).body).toMatchObject({ data: [], meta: { total: 0 } });
        expect((await api.get('/especialistas?estado=inactivo')).body.meta.total).toBe(0);
        expect((await api.get('/especialistas?tipo=higienista')).body.meta.total).toBe(0);
        esperarError(await api.get('/especialistas?tipo=cirujano'), 422, 'VALIDACION');
    });

    test('HU-27 / FR-005: detalle con datos, horario semanal y próximas citas', async () => {
        const res = await api.get('/especialistas/1');
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ especialidad: 'Endodoncia', registroProfesional: 'RP-05-123456', fechaNacimiento: '1984-03-15' });
        expect(res.body.data.horario).toHaveLength(10);
        expect(Array.isArray(res.body.data.proximasCitas)).toBe(true);
        esperarError(await api.get('/especialistas/999'), 404, 'ESPECIALISTA_NO_EXISTE');
        esperarError(await api.get('/especialistas/abc'), 422, 'VALIDACION');
    });

    test('Las rutas de la 008 en /especialistas siguen funcionando (/me/citas, /:id/disponibilidad)', async () => {
        expect((await api.get('/especialistas/me/citas', ROBERTO)).status).toBe(200);
        expect((await api.get(`/especialistas/1/disponibilidad?fecha=${LUNES}&tratamiento=1`, RECEPCION)).status).toBe(200);
    });

    test('El Recepcionista no tiene especialistas.ver -> 403', async () => {
        esperarError(await api.get('/especialistas', RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US8 · HU-31
describe('US8 · GET /especialistas/me (HU-31)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-31 esc.1 / FR-010: el especialista ve sus datos y su horario', async () => {
        const res = await api.get('/especialistas/me', ROBERTO);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ idEspecialista: 1, nombre: 'Roberto' });
        expect(res.body.data.horario).toHaveLength(10);
    });

    test('RNF-PRI-03: un usuario que no es especialista -> 403', async () => {
        esperarError(await api.get('/especialistas/me'), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US5 · HU-28
describe('US5 · PUT /especialistas/:id (HU-28)', () => {
    let creado;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        creado = (await api.post('/especialistas', nuevo())).body.data;
    });

    test('HU-28 esc.1 / FR-006: cambia celular y especialidad', async () => {
        const res = await api.put(`/especialistas/${creado.idEspecialista}`, { ...nuevo(), correo: creado.correo, numeroDocumento: creado.numeroDocumento, celular: '3115550999', especialidad: 'Periodoncia', updatedAt: creado.updatedAt });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ celular: '3115550999', especialidad: 'Periodoncia' });
        creado = res.body.data;
    });

    test('Bloqueo optimista: versión vieja -> 409 DATOS_DESACTUALIZADOS', async () => {
        const res = await api.put(`/especialistas/${creado.idEspecialista}`, { ...nuevo(), correo: creado.correo, numeroDocumento: creado.numeroDocumento, updatedAt: '2020-01-01T00:00:00.000-05:00' });
        esperarError(res, 409, 'DATOS_DESACTUALIZADOS');
    });

    test('HU-28 esc.2 / RN-07: correo de otro usuario -> 409 DUPLICADO', async () => {
        const res = await api.put(`/especialistas/${creado.idEspecialista}`, { ...nuevo(), correo: 'admin@dentalcare.com', updatedAt: creado.updatedAt });
        esperarError(res, 409, 'DUPLICADO');
    });

    test('HU-28 esc.3: campos vacíos -> 422', async () => {
        esperarError(await api.put(`/especialistas/${creado.idEspecialista}`, { nombre: '' }), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US6 / US7 · HU-29, HU-30
describe('US6 / US7 · PATCH /especialistas/:id/estado y DELETE (HU-29, HU-30)', () => {
    let libre;
    let ocupado;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        libre = (await api.post('/especialistas', nuevo())).body.data;
        ocupado = (await api.post('/especialistas', nuevo())).body.data;
        await citaPendiente(ocupado.idEspecialista);
    });

    test('HU-29 esc.2 / FR-008 / RN-07: con citas pendientes -> 409 con la lista de citas', async () => {
        const res = await api.patch(`/especialistas/${ocupado.idEspecialista}/estado`, { estado: 'INACTIVO' });
        esperarError(res, 409, 'CITAS_POR_REASIGNAR');
        expect(res.body.error.details.citas).toHaveLength(1);
    });

    test('HU-30 esc.2 / RN-07: un especialista activo no se elimina -> 409', async () => {
        esperarError(await api.delete(`/especialistas/${libre.idEspecialista}`), 409, 'ESPECIALISTA_ACTIVO');
    });

    test('HU-29 esc.1 / FR-007: sin citas se inactiva, su usuario también y no se agenda', async () => {
        const res = await api.patch(`/especialistas/${libre.idEspecialista}/estado`, { estado: 'inactivo' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ estado: 'INACTIVO', acciones: ['ver', 'cambiar_estado', 'eliminar'] });
        const [usuario] = await db.ejecutarConsulta('SELECT estado FROM USUARIO WHERE id_usuario = ?', [libre.idUsuario]);
        expect(usuario.estado).toBe('INACTIVO');
        const cita = await api.post('/citas', { idPaciente: 1, idEspecialista: libre.idEspecialista, fecha: LUNES, horaInicio: '09:00', tratamientos: [1] }, RECEPCION);
        esperarError(cita, 409, 'ESPECIALISTA_INACTIVO');
        esperarError(await api.patch(`/especialistas/${libre.idEspecialista}/estado`, { estado: 'INACTIVO' }), 409, 'MISMO_ESTADO');
    });

    test('Un especialista inactivo no se edita -> 409', async () => {
        const res = await api.put(`/especialistas/${libre.idEspecialista}`, { ...nuevo(), updatedAt: libre.updatedAt });
        esperarError(res, 409, 'ESPECIALISTA_INACTIVO');
    });

    test('HU-30 esc.2 / RN-07: inactivo pero con citas registradas -> 409 ESPECIALISTA_CON_CITAS', async () => {
        const otro = (await api.post('/especialistas', nuevo())).body.data;
        await citaPendiente(otro.idEspecialista, 'REALIZADA');
        await api.patch(`/especialistas/${otro.idEspecialista}/estado`, { estado: 'INACTIVO' });
        esperarError(await api.delete(`/especialistas/${otro.idEspecialista}`), 409, 'ESPECIALISTA_CON_CITAS');
    });

    test('HU-30 esc.1 / FR-009: inactivo sin citas -> se elimina con su horario y su usuario', async () => {
        await db.ejecutarConsulta(
            "INSERT INTO HORARIO (id_especialista, dia_semana, hora_inicio, hora_fin, estado) VALUES (?, ?, '08:00', '12:00', 'ACTIVO')",
            [libre.idEspecialista, diaSemana(LUNES)]
        );
        const res = await api.delete(`/especialistas/${libre.idEspecialista}`);
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({ eliminado: true });
        esperarError(await api.get(`/especialistas/${libre.idEspecialista}`), 404, 'ESPECIALISTA_NO_EXISTE');
        expect(await db.ejecutarConsulta('SELECT 1 FROM USUARIO WHERE id_usuario = ?', [libre.idUsuario])).toHaveLength(0);
    });

    test('Reactivar: vuelve a ACTIVO junto con su usuario', async () => {
        await db.ejecutarConsulta("DELETE FROM CITA WHERE id_especialista = ?", [ocupado.idEspecialista]);
        await api.patch(`/especialistas/${ocupado.idEspecialista}/estado`, { estado: 'INACTIVO' });
        const res = await api.patch(`/especialistas/${ocupado.idEspecialista}/estado`, { estado: 'ACTIVO' });
        expect(res.body.data.estado).toBe('ACTIVO');
        const [usuario] = await db.ejecutarConsulta('SELECT estado FROM USUARIO WHERE id_usuario = ?', [ocupado.idUsuario]);
        expect(usuario.estado).toBe('ACTIVO');
    });

    test('Spec 002 · RN-05: el usuario de un especialista no se borra desde /usuarios -> 409 USUARIO_CON_PENDIENTES', async () => {
        await api.patch(`/especialistas/${ocupado.idEspecialista}/estado`, { estado: 'INACTIVO' });
        const res = await api.delete(`/usuarios/${ocupado.idUsuario}`);
        esperarError(res, 409, 'USUARIO_CON_PENDIENTES');
        expect(res.body.error.details.pendientes).toEqual([expect.objectContaining({ tipo: 'especialista' })]);
    });
});
