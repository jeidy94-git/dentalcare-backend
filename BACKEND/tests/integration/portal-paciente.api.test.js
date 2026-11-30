/**
 * Portal del paciente · Mis datos contra MySQL real · spec 006 · HU-49 (research R-08, RNF-PRI-03).
 * Andrés (usuario 16) es el paciente 1; su ficha en línea no tiene PACIENTE_FICHA (R-07).
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, CONTRASENAS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ANDRES = bearer(USUARIOS.PACIENTE);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);

const get = (auth = ANDRES) => request(app).get('/api/v1/pacientes/me').set(...auth);
const put = (body, auth = ANDRES) => request(app).put('/api/v1/pacientes/me').set(...auth).send(body);

beforeAll(recrearBaseDePruebas);
afterAll(async () => {
    await db.cerrarConexion();
});

describe('US8 · GET /pacientes/me (HU-49 esc. 1)', () => {
    test('ve su información personal y de contacto, sin acciones del personal', async () => {
        const res = await get();
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            idPaciente: 1, nombre: 'Andrés', apellido: 'Galvis', numeroDocumento: '1036000101', correo: 'andres.galvis@gmail.com',
            celular: '3001110001', estado: 'ACTIVO', fichaCompleta: false,
        });
        expect(res.body.data).not.toHaveProperty('acciones');
        expect(res.body.data).not.toHaveProperty('nombreRol');
    });

    test('RNF-PRI-03: el personal no usa este portal; sin token -> 401', async () => {
        esperarError(await get(RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await request(app).get('/api/v1/pacientes/me'), 401, 'TOKEN_REQUERIDO');
    });
});

describe('US8 · PUT /pacientes/me (HU-49 esc. 2)', () => {
    test('actualiza celular y dirección; puede seguir iniciando sesión con su correo', async () => {
        const res = await put({ celular: '3001118888', direccion: 'Carrera 70 # 10-20' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ celular: '3001118888', direccion: 'Carrera 70 # 10-20', ciudad: 'Rionegro' });
        expect((await get()).body.data.celular).toBe('3001118888');
        const login = await request(app).post('/api/v1/auth/login').send({ correo: 'andres.galvis@gmail.com', contrasena: CONTRASENAS.PACIENTE });
        expect(login.status).toBe(200);
    });

    test('el documento y el correo no son editables por el paciente (R-08)', async () => {
        const res = await put({ numeroDocumento: '999999', correo: 'otro@x.co' });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toMatchObject({ numeroDocumento: 'No puede modificar este dato', correo: 'No puede modificar este dato' });
        expect((await get()).body.data).toMatchObject({ numeroDocumento: '1036000101', correo: 'andres.galvis@gmail.com' });
    });

    test('celular de otra persona -> 409 DUPLICADO; cuerpo vacío o inválido -> 422', async () => {
        const res = await put({ celular: '3001110002' }); // Carolina
        esperarError(res, 409, 'DUPLICADO');
        expect(res.body.error.details).toEqual({ celular: 'Ya está registrado' });
        esperarError(await put({}), 422, 'VALIDACION');
        esperarError(await put({ celular: '12' }), 422, 'VALIDACION');
    });

    test('R-07: sin ficha completa no puede registrar la EPS (409); con ficha sí', async () => {
        esperarError(await put({ eps: 'Nueva EPS' }), 409, 'FICHA_INCOMPLETA');
        const completa = await request(app).put('/api/v1/pacientes/1').set(...RECEPCION).send({
            nombre: 'Andrés', apellido: 'Galvis', tipoDocumento: 'CC', numeroDocumento: '1036000101', correo: 'andres.galvis@gmail.com',
            celular: '3001118888', direccion: 'Carrera 70 # 10-20', ciudad: 'Rionegro', fechaNacimiento: '1992-07-21',
            eps: 'Sura', contactoEmergencia: 'Marta Galvis', telefonoEmergencia: '3001112233',
        });
        expect(completa.status).toBe(200);
        const res = await put({ eps: 'Nueva EPS', telefonoEmergencia: '6045310000' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ eps: 'Nueva EPS', contactoEmergencia: 'Marta Galvis', telefonoEmergencia: '6045310000', fichaCompleta: true });
    });
});
