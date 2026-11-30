/**
 * API /api/v1/tratamientos contra MySQL real (dentalcare_test) · spec 007 · HU-50..HU-55.
 * Cada bloque recrea la BD para no depender del orden de las pruebas.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const PACIENTE = bearer(USUARIOS.PACIENTE);
const BLANQUEAMIENTO = 6; // INACTIVO en la semilla

const api = {
    get: (url, auth = ADMIN) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = ADMIN) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = ADMIN) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};
const RESINA = { nombre: 'Resina en una superficie', precio: 120000, descripcion: 'Resina fotocurable en una cara', duracionMin: 45 };
const nombres = (res) => res.body.data.map((t) => t.nombre);

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 · HU-50
describe('US1 · POST /tratamientos (HU-50)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-50 esc.1 / FR-001 / FR-002: crea el tratamiento activo', async () => {
        const res = await api.post('/tratamientos', RESINA);
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({ ...RESINA, estado: 'ACTIVO' });
        expect(typeof res.body.data.precio).toBe('number');
    });

    test('HU-50 esc.2 / RN-12: nombre ya registrado (sin importar mayúsculas) -> 409', async () => {
        const res = await api.post('/tratamientos', { ...RESINA, nombre: 'RESINA EN UNA SUPERFICIE' });
        esperarError(res, 409, 'TRATAMIENTO_DUPLICADO');
        expect(res.body.error.details).toEqual({ nombre: 'Ya existe' });
    });

    test('HU-50 esc.3 / RN-12: precio menor a $ 1.000 -> 422', async () => {
        const res = await api.post('/tratamientos', { ...RESINA, nombre: 'Sellante', precio: 999 });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details.precio).toMatch(/1\.000/);
    });

    test('FR-001: duración fuera de 15–240 o nombre vacío -> 422', async () => {
        const res = await api.post('/tratamientos', { nombre: '', precio: 50000, duracionMin: 300 });
        esperarError(res, 422, 'VALIDACION');
        expect(Object.keys(res.body.error.details).sort()).toEqual(['duracionMin', 'nombre']);
    });

    test('Solo el Administrador crea: el Recepcionista -> 403', async () => {
        esperarError(await api.post('/tratamientos', { ...RESINA, nombre: 'Otro' }, RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US5 · HU-54
describe('US5 · GET /tratamientos (HU-54)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-54 esc.1 / FR-006: nombre, precio, descripción, duración y estado, con los inactivos diferenciados', async () => {
        const res = await api.get('/tratamientos', RECEPCION);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 6 });
        expect(res.body.data[0]).toEqual(
            expect.objectContaining({ nombre: expect.any(String), precio: expect.any(Number), descripcion: expect.any(String), duracionMin: expect.any(Number), estado: expect.any(String) })
        );
        expect(res.body.data.find((t) => t.idTratamiento === BLANQUEAMIENTO).estado).toBe('INACTIVO');
    });

    test('FR-006: paginación, filtro de estado y detalle por id', async () => {
        expect((await api.get('/tratamientos?page=2&limit=4')).body.data).toHaveLength(2);
        expect(nombres(await api.get('/tratamientos?estado=inactivo'))).toEqual(['Blanqueamiento en consultorio']);
        expect((await api.get('/tratamientos/3', RECEPCION)).body.data).toMatchObject({ nombre: 'Resina estética', precio: 90000 });
    });

    test('HU-54 esc.2: sin tratamientos registrados -> 200 con data vacía y total 0', async () => {
        // Desde las specs 008 y 010 las citas y los cobros referencian tratamientos: se vacían primero.
        await db.ejecutarConsulta('DELETE FROM COBRO');
        await db.ejecutarConsulta('DELETE FROM CITA_TRATAMIENTO');
        await db.ejecutarConsulta('DELETE FROM CITA');
        await db.ejecutarConsulta('DELETE FROM TRATAMIENTO');
        const res = await api.get('/tratamientos');
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual([]);
        expect(res.body.meta.total).toBe(0);
    });

    test('SC: un paciente sin tratamientos.ver -> 403; :id inexistente -> 404; inválido -> 422', async () => {
        esperarError(await api.get('/tratamientos', PACIENTE), 403, 'SIN_PERMISO');
        esperarError(await api.get('/tratamientos/999'), 404, 'TRATAMIENTO_NO_EXISTE');
        esperarError(await api.get('/tratamientos/abc'), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US3 · HU-52
describe('US3 · PATCH /tratamientos/:id/estado (HU-52)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-52 esc.1 / FR-004: al desactivarlo deja de aparecer entre los activos', async () => {
        const res = await api.patch('/tratamientos/3/estado', { estado: 'inactivo' });
        expect(res.status).toBe(200);
        expect(res.body.data.estado).toBe('INACTIVO');
        expect(nombres(await api.get('/tratamientos?estado=ACTIVO'))).not.toContain('Resina estética');
    });

    test('HU-52 esc.2: al activarlo vuelve a ofrecerse', async () => {
        expect((await api.patch(`/tratamientos/${BLANQUEAMIENTO}/estado`, { estado: 'ACTIVO' })).status).toBe(200);
        expect(nombres(await api.get('/tratamientos?estado=ACTIVO'))).toContain('Blanqueamiento en consultorio');
    });

    test('mismo estado -> 409; estado inválido -> 422; el Recepcionista -> 403', async () => {
        esperarError(await api.patch('/tratamientos/1/estado', { estado: 'ACTIVO' }), 409, 'MISMO_ESTADO');
        esperarError(await api.patch('/tratamientos/1/estado', { estado: 'X' }), 422, 'VALIDACION');
        esperarError(await api.patch('/tratamientos/1/estado', { estado: 'INACTIVO' }, RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US2 · HU-51
describe('US2 · GET y PUT /tratamientos/:id (HU-51)', () => {
    beforeAll(recrearBaseDePruebas);
    const editable = ({ nombre, precio, descripcion, duracionMin, updatedAt }) => ({ nombre, precio, descripcion, duracionMin, updatedAt });

    test('HU-51 esc.1 / FR-003: el formulario recibe los datos actuales y guarda cambios válidos', async () => {
        const actual = (await api.get('/tratamientos/2')).body.data;
        const res = await api.put('/tratamientos/2', { ...editable(actual), precio: 130000, duracionMin: 60 });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ precio: 130000, duracionMin: 60 });
        expect(res.body.data.updatedAt).not.toBe(actual.updatedAt);
    });

    test('HU-51 esc.2 / RN-12: precio menor a $ 1.000 -> 422; nombre de otro tratamiento -> 409', async () => {
        const actual = (await api.get('/tratamientos/2')).body.data;
        esperarError(await api.put('/tratamientos/2', { ...editable(actual), precio: 0 }), 422, 'VALIDACION');
        esperarError(await api.put('/tratamientos/2', { ...editable(actual), nombre: 'resina estética' }), 409, 'TRATAMIENTO_DUPLICADO');
    });

    test('FR-003: formulario desactualizado -> 409 DATOS_DESACTUALIZADOS', async () => {
        const viejo = (await api.get('/tratamientos/4')).body.data;
        expect((await api.put('/tratamientos/4', { ...editable(viejo), precio: 360000 })).status).toBe(200);
        esperarError(await api.put('/tratamientos/4', { ...editable(viejo), precio: 370000 }), 409, 'DATOS_DESACTUALIZADOS');
    });

    test('inexistente -> 404; el Recepcionista -> 403', async () => {
        const actual = (await api.get('/tratamientos/1')).body.data;
        esperarError(await api.put('/tratamientos/999', editable(actual)), 404, 'TRATAMIENTO_NO_EXISTE');
        esperarError(await api.put('/tratamientos/1', editable(actual), RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US6 · HU-55
describe('US6 · GET /tratamientos?q&precioMin&precioMax (HU-55)', () => {
    beforeAll(async () => {
        await recrearBaseDePruebas();
        await api.post('/tratamientos', RESINA);
    });

    test('HU-55 esc.1 / FR-007: «resina» con precio máximo de $ 200.000 muestra los coincidentes', async () => {
        expect(nombres(await api.get('/tratamientos?q=resina&precioMax=200000', RECEPCION))).toEqual([
            'Resina en una superficie',
            'Resina estética',
        ]);
        expect(nombres(await api.get('/tratamientos?q=resina&precioMax=100000'))).toEqual(['Resina estética']);
    });

    test('FR-007: precio mínimo y rango sin resultados', async () => {
        expect(nombres(await api.get('/tratamientos?precioMin=400000'))).toEqual(['Blanqueamiento en consultorio', 'Diseño de sonrisa']);
        const vacio = await api.get('/tratamientos?precioMin=2000000');
        expect(vacio.body.data).toEqual([]);
        expect(vacio.body.meta.total).toBe(0);
    });

    test('FR-007: precioMin > precioMax o precio no numérico -> 422; comodines literales', async () => {
        esperarError(await api.get('/tratamientos?precioMin=300000&precioMax=100000'), 422, 'VALIDACION');
        esperarError(await api.get('/tratamientos?precioMax=barato'), 422, 'VALIDACION');
        expect((await api.get('/tratamientos?q=%25')).body.meta.total).toBe(0);
    });
});

// ---------------------------------------------------------------- US4 · HU-53
describe('US4 · DELETE /tratamientos/:id (HU-53)', () => {
    beforeAll(recrearBaseDePruebas);
    test('HU-53 esc.1 / RN-13 / FR-005: un tratamiento nunca usado se elimina del catálogo', async () => {
        const res = await api.delete(`/tratamientos/${BLANQUEAMIENTO}`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true, data: { eliminado: true }, meta: null, error: null });
        esperarError(await api.get(`/tratamientos/${BLANQUEAMIENTO}`), 404, 'TRATAMIENTO_NO_EXISTE');
    });

    test('HU-53 esc.2 / RN-13: usado en citas o cobros -> 409 que ofrece desactivarlo, y no se borra', async () => {
        // Verificador real de la spec 008: el tratamiento 2 está en las citas semilla 1 y 6.
        const res = await api.delete('/tratamientos/2');
        esperarError(res, 409, 'TRATAMIENTO_EN_USO');
        expect(res.body.error.details.sugerencia).toBe('desactivar');
        expect(res.body.error.details.usos).toEqual([
            { tipo: 'citas', cantidad: 2, detalle: expect.arrayContaining([expect.objectContaining({ idCita: 1 }), expect.objectContaining({ idCita: 6 })]) },
        ]);
        expect((await api.get('/tratamientos/2')).status).toBe(200);
    });

    test('inexistente -> 404; el Recepcionista -> 403', async () => {
        esperarError(await api.delete('/tratamientos/999'), 404, 'TRATAMIENTO_NO_EXISTE');
        esperarError(await api.delete('/tratamientos/1', RECEPCION), 403, 'SIN_PERMISO');
    });
});
