/**
 * Insumos contra MySQL real · spec 011 · HU-89, HU-90 (contrato: specs/011-insumos/contracts/insumos.api.md).
 * Semilla (sin cambios): no hay insumos; las pruebas los crean. Roberto (usuario 3) es el especialista 1 y la
 * cita 5 (paciente 1) está REALIZADA con él; la cita 1 está PENDIENTE.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { insertarUsuario } = require('../helpers/usuarios');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ROBERTO = bearer(USUARIOS.ESPECIALISTA);
const ANDRES = bearer(USUARIOS.PACIENTE);

const api = {
    get: (url, auth = ADMIN) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = ADMIN) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = ADMIN) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
};
const crearInsumo = async (body) => (await api.post('/insumos', body)).body.data;
const mover = (id, body, auth = ADMIN) => api.post(`/insumos/${id}/movimientos`, body, auth);

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- seguridad
describe('Seguridad (RNF-SEG-04, research R-02)', () => {
    beforeAll(recrearBaseDePruebas);

    test('401 sin token; el paciente y la recepción no ven insumos; solo el administrador crea', async () => {
        esperarError(await request(app).get('/api/v1/insumos'), 401, 'TOKEN_REQUERIDO');
        esperarError(await api.get('/insumos', ANDRES), 403, 'SIN_PERMISO');
        esperarError(await api.get('/insumos', RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await api.post('/insumos', { nombre: 'Gasas', unidad: 'caja' }, ROBERTO), 403, 'SIN_PERMISO');
    });

    test('001: el rol ESPECIALISTA conserva exactamente sus módulos (no se sembraron permisos insumos.*)', async () => {
        const res = await api.get('/roles/3/permisos');
        expect(res.body.data.map((g) => g.modulo)).toEqual(['citas', 'historia-clinica', 'horarios']);
    });
});

// ---------------------------------------------------------------- HU-89
describe('US1 · Catálogo de insumos (HU-89)', () => {
    let anestesia;
    beforeAll(async () => {
        await recrearBaseDePruebas();
    });

    test('esc.1: registrar «Anestesia lidocaína» en unidades con mínimo 5 -> ACTIVO con existencia 0', async () => {
        const res = await api.post('/insumos', { nombre: 'Anestesia lidocaína', unidad: 'Unidad', stockMinimo: 5 });
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        anestesia = res.body.data;
        expect(anestesia).toMatchObject({ nombre: 'Anestesia lidocaína', unidad: 'unidad', existencia: 0, stockMinimo: 5, estado: 'ACTIVO', bajoMinimo: true });
    });

    test('FR-001: nombre único (sin distinguir mayúsculas ni tildes) -> 409; vacío -> 422', async () => {
        const res = await api.post('/insumos', { nombre: 'ANESTESIA LIDOCAINA', unidad: 'caja' });
        esperarError(res, 409, 'DUPLICADO');
        expect(res.body.error.details).toEqual({ nombre: 'Ya está registrado' });
        esperarError(await api.post('/insumos', {}), 422, 'VALIDACION');
    });

    test('esc.2 / FR-002: listado con nombre, unidad, existencia y mínimo; resalta los que están bajo el mínimo', async () => {
        const gasas = await crearInsumo({ nombre: 'Gasas estériles', unidad: 'paquete', stockMinimo: 2 });
        await mover(gasas.idInsumo, { tipo: 'ENTRADA', cantidad: 10 });
        const res = await api.get('/insumos');
        expect(res.status).toBe(200);
        expect(res.body.data.map((i) => [i.nombre, i.existencia, i.stockMinimo, i.bajoMinimo])).toEqual([
            ['Anestesia lidocaína', 0, 5, true],
            ['Gasas estériles', 10, 2, false],
        ]);
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 2 });
        expect((await api.get('/insumos?bajoMinimo=true')).body.data.map((i) => i.nombre)).toEqual(['Anestesia lidocaína']);
        expect((await api.get('/insumos?q=gasa')).body.data.map((i) => i.nombre)).toEqual(['Gasas estériles']);
        esperarError(await api.get('/insumos?estado=BORRADO'), 422, 'VALIDACION');
    });

    test('FR-001: editar nombre, unidad y mínimo; la existencia no se edita', async () => {
        const res = await api.put(`/insumos/${anestesia.idInsumo}`, { nombre: 'Anestesia lidocaína 2%', unidad: 'cartucho', stockMinimo: 8 });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ nombre: 'Anestesia lidocaína 2%', unidad: 'cartucho', stockMinimo: 8, existencia: 0 });
        esperarError(await api.put(`/insumos/${anestesia.idInsumo}`, { nombre: 'X1X', unidad: 'ml', existencia: 99 }), 422, 'VALIDACION');
        esperarError(await api.put('/insumos/999', { nombre: 'Algo', unidad: 'ml' }), 404, 'INSUMO_NO_EXISTE');
        esperarError(await api.put('/insumos/abc', { nombre: 'Algo', unidad: 'ml' }), 422, 'VALIDACION');
    });

    test('FR-001: desactivar y reactivar; el especialista solo ve los activos', async () => {
        const res = await api.patch(`/insumos/${anestesia.idInsumo}/estado`, { estado: 'inactivo' });
        expect(res.body.data.estado).toBe('INACTIVO');
        esperarError(await api.patch(`/insumos/${anestesia.idInsumo}/estado`, { estado: 'INACTIVO' }), 409, 'MISMO_ESTADO');
        expect((await api.get('/insumos', ROBERTO)).body.data.map((i) => i.nombre)).toEqual(['Gasas estériles']);
        esperarError(await api.get(`/insumos/${anestesia.idInsumo}`, ROBERTO), 404, 'INSUMO_NO_EXISTE');
        expect((await api.get(`/insumos/${anestesia.idInsumo}`)).body.data.estado).toBe('INACTIVO');
        expect((await api.patch(`/insumos/${anestesia.idInsumo}/estado`, { estado: 'ACTIVO' })).status).toBe(200);
    });
});

// ---------------------------------------------------------------- HU-90
describe('US2 · Entradas, consumos y ajustes (HU-90, RN-23)', () => {
    let anestesia;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        anestesia = await crearInsumo({ nombre: 'Anestesia lidocaína', unidad: 'unidad', stockMinimo: 5 });
    });

    test('esc.1: una compra de 50 unidades aumenta la existencia en 50', async () => {
        const res = await mover(anestesia.idInsumo, { tipo: 'ENTRADA', cantidad: 50, observacion: 'Factura 1234' });
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data.movimiento).toMatchObject({
            tipo: 'ENTRADA', cantidad: 50, variacion: 50, existenciaResultante: 50, idCita: null, observacion: 'Factura 1234',
            usuario: { idUsuario: 1, nombre: 'Laura' },
        });
        expect(res.body.data.insumo).toMatchObject({ existencia: 50, bajoMinimo: false });
    });

    test('esc.2: el especialista registra 2 unidades en su cita realizada -> baja en 2 y queda asociado a la cita', async () => {
        const res = await mover(anestesia.idInsumo, { tipo: 'CONSUMO', cantidad: 2, idCita: 5 }, ROBERTO);
        expect(res.status).toBe(201);
        expect(res.body.data.movimiento).toMatchObject({ tipo: 'CONSUMO', cantidad: 2, variacion: -2, idCita: 5, usuario: { idUsuario: 3 } });
        expect(res.body.data.insumo.existencia).toBe(48);
    });

    test('R-02: el especialista no consume sin cita, en una cita pendiente ni de otro especialista, ni registra entradas', async () => {
        esperarError(await mover(anestesia.idInsumo, { tipo: 'CONSUMO', cantidad: 1 }, ROBERTO), 422, 'VALIDACION');
        esperarError(await mover(anestesia.idInsumo, { tipo: 'CONSUMO', cantidad: 1, idCita: 1 }, ROBERTO), 409, 'CITA_NO_REALIZADA');
        esperarError(await mover(anestesia.idInsumo, { tipo: 'ENTRADA', cantidad: 1 }, ROBERTO), 403, 'SIN_PERMISO');
        esperarError(await mover(anestesia.idInsumo, { tipo: 'CONSUMO', cantidad: 1, idCita: 999 }, ROBERTO), 404, 'CITA_NO_EXISTE');

        // Otra especialista (Valeria) con su propio token: la cita 5 es de Roberto.
        const idUsuario = await insertarUsuario({ idRol: 3, nombre: 'Valeria' });
        await db.ejecutarConsulta("INSERT INTO ESPECIALISTA (id_usuario, estado) VALUES (?, 'ACTIVO')", [idUsuario]);
        esperarError(await mover(anestesia.idInsumo, { tipo: 'CONSUMO', cantidad: 1, idCita: 5 }, bearer(idUsuario)), 403, 'SIN_PERMISO');
        esperarError(await mover(anestesia.idInsumo, { tipo: 'CONSUMO', cantidad: 1, idCita: 5 }, RECEPCION), 403, 'SIN_PERMISO');
    });

    test('esc.3 / RN-23: un consumo mayor que la existencia -> 409 y la existencia no cambia', async () => {
        const res = await mover(anestesia.idInsumo, { tipo: 'CONSUMO', cantidad: 48.01 });
        esperarError(res, 409, 'EXISTENCIA_INSUFICIENTE');
        expect(res.body.error.details).toEqual({ existencia: 48, solicitado: 48.01 });
        expect((await api.get(`/insumos/${anestesia.idInsumo}`)).body.data.existencia).toBe(48);
    });

    test('RN-23: dos consumos simultáneos que juntos superan la existencia -> uno 201 y otro 409', async () => {
        const gasas = await crearInsumo({ nombre: 'Gasas', unidad: 'unidad' });
        await mover(gasas.idInsumo, { tipo: 'ENTRADA', cantidad: 3 });
        const estados = (await Promise.all([
            mover(gasas.idInsumo, { tipo: 'CONSUMO', cantidad: 2 }), mover(gasas.idInsumo, { tipo: 'CONSUMO', cantidad: 2 }),
        ])).map((r) => r.status).sort();
        expect(estados).toEqual([201, 409]);
        expect((await api.get(`/insumos/${gasas.idInsumo}`)).body.data.existencia).toBe(1);
    });

    test('caso límite: ajuste por inventario físico con observación (resta o suma la diferencia)', async () => {
        let res = await mover(anestesia.idInsumo, { tipo: 'AJUSTE', existenciaFisica: 45.5, observacion: 'Conteo físico de noviembre' });
        expect(res.status).toBe(201);
        expect(res.body.data.movimiento).toMatchObject({ tipo: 'AJUSTE', cantidad: 2.5, variacion: -2.5, existenciaResultante: 45.5 });
        res = await mover(anestesia.idInsumo, { tipo: 'AJUSTE', existenciaFisica: 46, observacion: 'Se encontró media caja' });
        expect(res.body.data.movimiento).toMatchObject({ variacion: 0.5, existenciaResultante: 46 });
        esperarError(await mover(anestesia.idInsumo, { tipo: 'AJUSTE', existenciaFisica: 40 }), 422, 'VALIDACION');
        esperarError(await mover(anestesia.idInsumo, { tipo: 'AJUSTE', existenciaFisica: 46, observacion: 'Sin cambios' }), 409, 'AJUSTE_SIN_DIFERENCIA');
    });

    test('un insumo inactivo no admite movimientos (409) hasta reactivarlo', async () => {
        await api.patch(`/insumos/${anestesia.idInsumo}/estado`, { estado: 'INACTIVO' });
        esperarError(await mover(anestesia.idInsumo, { tipo: 'ENTRADA', cantidad: 1 }), 409, 'INSUMO_INACTIVO');
        esperarError(await mover(anestesia.idInsumo, { tipo: 'AJUSTE', existenciaFisica: 0, observacion: 'Baja total' }), 409, 'INSUMO_INACTIVO');
        await api.patch(`/insumos/${anestesia.idInsumo}/estado`, { estado: 'ACTIVO' });
        expect((await mover(anestesia.idInsumo, { tipo: 'ENTRADA', cantidad: 1 })).status).toBe(201);
    });

    test('HU-90: historial de movimientos del más reciente al más antiguo, con filtros y paginación', async () => {
        const res = await api.get(`/insumos/${anestesia.idInsumo}/movimientos`);
        expect(res.status).toBe(200);
        expect(res.body.data.map((m) => [m.tipo, m.variacion])).toEqual([
            ['ENTRADA', 1], ['AJUSTE', 0.5], ['AJUSTE', -2.5], ['CONSUMO', -2], ['ENTRADA', 50],
        ]);
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 5 });
        expect((await api.get(`/insumos/${anestesia.idInsumo}/movimientos?tipo=consumo`)).body.data.map((m) => m.idCita)).toEqual([5]);
        esperarError(await api.get(`/insumos/${anestesia.idInsumo}/movimientos?desde=2026-12-01&hasta=2026-11-01`), 422, 'VALIDACION');
        esperarError(await api.get(`/insumos/${anestesia.idInsumo}/movimientos`, ROBERTO), 403, 'SIN_PERMISO');
        esperarError(await api.get('/insumos/999/movimientos'), 404, 'INSUMO_NO_EXISTE');
    });

    test('SC-001: la existencia coincide con la suma de los movimientos de cada insumo', async () => {
        const filas = await db.ejecutarConsulta(
            `SELECT i.id_insumo, i.existencia, COALESCE(SUM(m.variacion), 0) AS suma
               FROM INSUMO i LEFT JOIN MOVIMIENTO_INSUMO m ON m.id_insumo = i.id_insumo GROUP BY i.id_insumo, i.existencia`
        );
        expect(filas.length).toBeGreaterThan(0);
        for (const f of filas) expect(Number(f.existencia)).toBe(Number(f.suma));
    });

    test('008: la cita 5 con consumos sigue REALIZADA y la 008 no la elimina (la FK sin ON DELETE nunca choca)', async () => {
        expect((await api.get('/citas/5', RECEPCION)).body.data.estado).toBe('REALIZADA');
        esperarError(await request(app).delete('/api/v1/citas/5').set(...ADMIN), 409, 'CITA_NO_ELIMINABLE');
    });
});

// ---------------------------------------------------------------- para la 012
describe('Para la spec 012 (HU-95): insumoService.masConsumidos y bajoMinimo', () => {
    beforeAll(recrearBaseDePruebas);

    test('más consumidos de la semana y bajo mínimo (solo activos)', async () => {
        const insumoService = require('../../src/services/insumo.service');
        const resina = await crearInsumo({ nombre: 'Resina A2', unidad: 'jeringa', stockMinimo: 3 });
        const guantes = await crearInsumo({ nombre: 'Guantes de nitrilo', unidad: 'caja', stockMinimo: 2 });
        const inactivo = await crearInsumo({ nombre: 'Algodón', unidad: 'rollo', stockMinimo: 10 });
        await mover(resina.idInsumo, { tipo: 'ENTRADA', cantidad: 10 });
        await mover(guantes.idInsumo, { tipo: 'ENTRADA', cantidad: 10 });
        await mover(resina.idInsumo, { tipo: 'CONSUMO', cantidad: 8 });
        await mover(guantes.idInsumo, { tipo: 'CONSUMO', cantidad: 3 });
        await api.patch(`/insumos/${inactivo.idInsumo}/estado`, { estado: 'INACTIVO' });

        const mas = await insumoService.masConsumidos();
        expect(mas.map((i) => [i.nombre, i.consumido])).toEqual([['Resina A2', 8], ['Guantes de nitrilo', 3]]);
        expect((await insumoService.bajoMinimo()).map((i) => [i.nombre, i.existencia])).toEqual([['Resina A2', 2]]);
    });
});
