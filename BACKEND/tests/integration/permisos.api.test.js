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

    test('RN-04 / FR-019: dejar al ADMINISTRADOR sin roles.* -> 409 PERMISO_PROTEGIDO', async () => {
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
