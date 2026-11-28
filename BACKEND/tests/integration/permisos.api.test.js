/**
 * Catálogo y asignación de permisos contra MySQL real (dentalcare_test).
 * US8 (HU-08), US9 (HU-09) y US10 (HU-10).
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

const nombresDe = (grupos) => grupos.flatMap((g) => g.permisos.map((p) => p.nombre)).sort();

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US8 · HU-08
describe('US8 · GET /permisos y PUT /roles/:id/permisos (HU-08)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-08 esc.1 / FR-014: catálogo completo agrupado por módulo, sin paginar', async () => {
        const res = await request(app).get('/api/v1/permisos').set(...ADMIN);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.meta).toEqual({ total: 52 });
        expect(res.body.data).toHaveLength(11);
        const cobros = res.body.data.find((g) => g.modulo === 'cobros');
        expect(cobros.permisos.map((p) => p.accion)).toEqual([
            'ver',
            'crear',
            'editar',
            'cambiar_estado',
            'eliminar',
            'anular',
        ]);
    });

    test('HU-08 esc.2: marcar citas.ver y citas.crear deja exactamente esos permisos', async () => {
        const res = await request(app)
            .put(`/api/v1/roles/${AUXILIAR}/permisos`)
            .set(...ADMIN)
            .send({ permisos: [31, 32] });
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(nombresDe(res.body.data)).toEqual(['citas.crear', 'citas.ver']);
    });

    test('HU-08 esc.3 / RN-02 / FR-015: guardar sin ningún permiso -> 422', async () => {
        const res = await request(app).put(`/api/v1/roles/${AUXILIAR}/permisos`).set(...ADMIN).send({ permisos: [] });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toHaveProperty('permisos');
    });

    test('FR-014: un id de permiso inexistente -> 422 PERMISO_NO_EXISTE', async () => {
        const res = await request(app)
            .put(`/api/v1/roles/${AUXILIAR}/permisos`)
            .set(...ADMIN)
            .send({ permisos: [31, 999] });
        esperarError(res, 422, 'PERMISO_NO_EXISTE');
    });

    test('RN-25 / FR-019: dejar al ADMINISTRADOR sin roles.* -> 409 PERMISO_PROTEGIDO', async () => {
        const res = await request(app).put('/api/v1/roles/1/permisos').set(...ADMIN).send({ permisos: [31] });
        esperarError(res, 409, 'PERMISO_PROTEGIDO');
        expect(res.body.error.details.permisos).toHaveLength(5);
    });

    test('FR-004: con un updatedAt viejo -> 409 DATOS_DESACTUALIZADOS', async () => {
        const res = await request(app)
            .put(`/api/v1/roles/${AUXILIAR}/permisos`)
            .set(...ADMIN)
            .send({ permisos: [31], updatedAt: '2020-01-01T00:00:00.000-05:00' });
        esperarError(res, 409, 'DATOS_DESACTUALIZADOS');
    });

    test('SC-002: un paciente sin roles.ver no consulta el catálogo -> 403', async () => {
        esperarError(await request(app).get('/api/v1/permisos').set(...PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US9 · HU-09
describe('US9 · DELETE /roles/:id/permisos/:idPermiso (HU-09)', () => {
    beforeAll(recrearBaseDePruebas);

    const retirar = (idRol, idPermiso) =>
        request(app).delete(`/api/v1/roles/${idRol}/permisos/${idPermiso}`).set(...ADMIN);

    test('HU-09 esc.1 / FR-016: el usuario del rol pierde la función en su siguiente petición', async () => {
        const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
        const actuales = (await request(app).get('/api/v1/roles/2/permisos').set(...ADMIN)).body.data;
        const ids = actuales.flatMap((g) => g.permisos.map((p) => p.idPermiso));
        // Se le concede roles.ver (id 1) a RECEPCIONISTA y se comprueba que lo usa.
        await request(app).put('/api/v1/roles/2/permisos').set(...ADMIN).send({ permisos: [...ids, 1] });
        expect((await request(app).get('/api/v1/permisos').set(...RECEPCION)).status).toBe(200);

        const res = await retirar(2, 1);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true, data: { eliminado: true }, meta: null, error: null });
        esperarError(await request(app).get('/api/v1/permisos').set(...RECEPCION), 403, 'SIN_PERMISO');
    });

    test('HU-09 esc.2 / RN-02 / FR-017: retirar el último permiso -> 409 ULTIMO_PERMISO', async () => {
        expect((await retirar(AUXILIAR, 31)).status).toBe(200); // queda solo pacientes.ver
        esperarError(await retirar(AUXILIAR, 21), 409, 'ULTIMO_PERMISO');
    });

    test('permiso no asignado -> 404 PERMISO_NO_ASIGNADO', async () => {
        esperarError(await retirar(AUXILIAR, 40), 404, 'PERMISO_NO_ASIGNADO');
    });

    test('RN-25 / FR-019: retirar roles.ver del ADMINISTRADOR -> 409 PERMISO_PROTEGIDO', async () => {
        esperarError(await retirar(1, 1), 409, 'PERMISO_PROTEGIDO');
    });

    test(':idPermiso no numérico -> 422', async () => {
        const res = await retirar(AUXILIAR, 'abc');
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toHaveProperty('idPermiso');
    });
});

// ---------------------------------------------------------------- US10 · HU-10
describe('US10 · GET /roles/:id/permisos (HU-10)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-10 esc.1 / FR-018: permisos del rol con su módulo, acción y nombre', async () => {
        const res = await request(app).get('/api/v1/roles/3/permisos').set(...ADMIN);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.map((g) => g.modulo)).toEqual(['citas', 'historia-clinica', 'horarios']);
        expect(nombresDe(res.body.data)).toEqual([
            'citas.cambiar_estado',
            'citas.crear',
            'citas.ver',
            'historia-clinica.crear',
            'historia-clinica.ver',
            'horarios.crear',
            'horarios.ver',
        ]);
        expect(res.body.data[0].permisos[0]).toEqual(
            expect.objectContaining({ idPermiso: 31, accion: 'ver', nombre: 'citas.ver' })
        );
    });

    test('rol inexistente -> 404', async () => {
        esperarError(await request(app).get('/api/v1/roles/999/permisos').set(...ADMIN), 404, 'ROL_NO_EXISTE');
    });
});
