/**
 * Pacientes contra MySQL real · spec 006 · HU-42 a HU-48 (contrato: specs/006-pacientes/contracts/pacientes.api.md).
 * Semilla: paciente 1 = Andrés (usuario 16, con citas y cobros), paciente 2 = Carolina (usuario 17). Ninguno tiene
 * PACIENTE_FICHA: son registros en línea de la 003 (research R-07). La 006 no siembra pacientes: los crea aquí.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const correo = require('../../src/services/correo.service');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { proximoDiaHabil } = require('../helpers/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ANDRES = bearer(USUARIOS.PACIENTE);

const api = {
    get: (url, auth = RECEPCION) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = RECEPCION) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = RECEPCION) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = RECEPCION) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};

let secuencia = 0;
/** Paciente adulto válido con documento, correo y celular únicos. */
function adulto(extra = {}) {
    secuencia += 1;
    const n = String(secuencia).padStart(3, '0');
    return {
        nombre: 'Lucía', apellido: 'Restrepo Gil', tipoDocumento: 'CC', numeroDocumento: `1036000${n}9`,
        fechaNacimiento: '1990-05-14', sexo: 'F', correo: `lucia.restrepo${n}@gmail.com`, celular: `3005550${n}`,
        direccion: 'Calle 49 # 50-12', ciudad: 'Rionegro', eps: 'Sura', contactoEmergencia: 'Mario Restrepo',
        telefonoEmergencia: '3005550999', autorizaDatosSensibles: true, ...extra,
    };
}
const ACUDIENTE = { nombre: 'Diana Mejía', tipoDocumento: 'CC', numeroDocumento: '43.000.111', parentesco: 'Madre', celular: '3004440001' };
const crearPaciente = async (extra) => (await api.post('/pacientes', adulto(extra))).body.data;

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- seguridad
describe('Seguridad (RNF-SEG-04, RNF-PRI-03)', () => {
    beforeAll(recrearBaseDePruebas);

    test('401 sin token; 403 al paciente en las rutas del personal; 403 a la recepción al eliminar', async () => {
        esperarError(await request(app).get('/api/v1/pacientes'), 401, 'TOKEN_REQUERIDO');
        esperarError(await api.get('/pacientes', ANDRES), 403, 'SIN_PERMISO');
        esperarError(await api.get('/pacientes/1', ANDRES), 403, 'SIN_PERMISO');
        esperarError(await api.post('/pacientes', adulto(), ANDRES), 403, 'SIN_PERMISO');
        esperarError(await api.delete('/pacientes/1', RECEPCION), 403, 'SIN_PERMISO');
    });

    test('001 · HU-04: el rol PACIENTE sigue sin permisos pacientes.*', async () => {
        const rol = (await api.get('/roles/4', ADMIN)).body.data;
        expect(rol.modulos.map((m) => m.modulo)).toEqual(['citas']);
    });
});

// ---------------------------------------------------------------- HU-42
describe('US1 · POST /pacientes (HU-42)', () => {
    beforeAll(recrearBaseDePruebas);

    test('esc.1: crea el paciente ACTIVO con su cuenta (rol PACIENTE) y su ficha; documento normalizado', async () => {
        const datos = adulto({ numeroDocumento: '1.036.000.501' });
        const res = await api.post('/pacientes', datos);
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        const p = res.body.data;
        expect(p).toMatchObject({
            nombre: 'Lucía', apellido: 'Restrepo Gil', tipoDocumento: 'CC', numeroDocumento: '1036000501',
            correo: datos.correo, fechaNacimiento: '1990-05-14', sexo: 'F', eps: 'Sura', acudiente: null,
            menorDeEdad: false, estado: 'ACTIVO', fichaCompleta: true, autorizaDatosSensibles: true,
            alertas: [], proximasCitas: [], saldoPendiente: 0,
            acciones: { editar: true, cambiarEstado: true, eliminar: false }, // la recepción no tiene pacientes.eliminar
        });
        expect(p.edad).toBeGreaterThanOrEqual(36);
        const usuario = (await api.get(`/usuarios/${p.idUsuario}`, ADMIN)).body.data;
        expect(usuario).toMatchObject({ nombreRol: 'PACIENTE', estado: 'ACTIVO', numeroDocumento: '1036000501' });
        const [bitacora] = await db.ejecutarConsulta(
            "SELECT id_usuario FROM LOG_AUDITORIA WHERE accion = 'CREAR_PACIENTE' AND id_entidad = ?", [p.idPaciente]
        );
        expect(bitacora.id_usuario).toBe(USUARIOS.RECEPCIONISTA);
    });

    test('R-04: nadie conoce la contraseña de la cuenta creada por la recepción', async () => {
        const datos = adulto();
        await api.post('/pacientes', datos);
        const login = await request(app).post('/api/v1/auth/login').send({ correo: datos.correo, contrasena: 'Paciente2026*' });
        esperarError(login, 401, 'CREDENCIALES_INVALIDAS');
    });

    test('esc.2: documento o correo ya registrado -> 409 DUPLICADO con el campo', async () => {
        let res = await api.post('/pacientes', adulto({ numeroDocumento: '1036000101' })); // Andrés
        esperarError(res, 409, 'DUPLICADO');
        expect(res.body.error.details).toEqual({ numeroDocumento: 'Ya está registrado' });
        res = await api.post('/pacientes', adulto({ correo: 'andres.galvis@gmail.com' }));
        esperarError(res, 409, 'DUPLICADO');
        expect(res.body.error.details).toEqual({ correo: 'Ya está registrado' });
    });

    test('esc.3: menor sin acudiente -> 422; con acudiente -> 201 con el acudiente', async () => {
        const menor = adulto({ tipoDocumento: 'TI', fechaNacimiento: '2014-03-08', nombre: 'Sara' });
        let res = await api.post('/pacientes', menor);
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details.acudiente).toMatch(/menores de 18/);

        res = await api.post('/pacientes', { ...menor, acudiente: ACUDIENTE });
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({
            menorDeEdad: true,
            acudiente: { nombre: 'Diana Mejía', tipoDocumento: 'CC', numeroDocumento: '43000111', parentesco: 'Madre', celular: '3004440001' },
        });
    });

    test('esc.4: campos vacíos -> 422 con todos los campos; R-03: RC y nombre largo con mensajes claros', async () => {
        let res = await api.post('/pacientes', {});
        esperarError(res, 422, 'VALIDACION');
        expect(Object.keys(res.body.error.details)).toEqual(expect.arrayContaining(['nombre', 'correo', 'fechaNacimiento', 'eps', 'autorizaDatosSensibles']));
        res = await api.post('/pacientes', adulto({ tipoDocumento: 'RC', nombre: 'Maximiliano Alejandro' }));
        expect(res.body.error.details.tipoDocumento).toMatch(/registro civil/);
        expect(res.body.error.details.nombre).toBe('Máximo 20 caracteres');
    });

    test('R-05: el paciente creado por la recepción no se registra de nuevo (409 de la 003) y activa su cuenta con «Olvidé mi contraseña»', async () => {
        const datos = adulto();
        await api.post('/pacientes', datos);
        const registro = await request(app).post('/api/v1/auth/registro').send({
            ...datos, contrasena: 'MiClave2026', confirmacion: 'MiClave2026',
        });
        esperarError(registro, 409, 'DUPLICADO');

        correo.vaciarBandeja();
        expect((await request(app).post('/api/v1/auth/recuperar').send({ correo: datos.correo })).status).toBe(200);
        const [mensaje] = correo.bandeja();
        expect(mensaje.para).toBe(datos.correo);
        const token = mensaje.texto.match(/restablecer\.html\?token=([A-Za-z0-9_-]+)/)[1];
        const restablecer = await request(app).post('/api/v1/auth/restablecer').send({ token, contrasena: 'MiClave2026', confirmacion: 'MiClave2026' });
        expect(restablecer.status).toBe(200);
        const login = await request(app).post('/api/v1/auth/login').send({ correo: datos.correo, contrasena: 'MiClave2026' });
        expect(login.status).toBe(200);
        expect(login.body.data.usuario.nombreRol).toBe('PACIENTE');
    });
});

// ---------------------------------------------------------------- HU-43 / HU-44
describe('US2 / US3 · GET /pacientes (HU-43, HU-44)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-43 esc.1: lista con nombre, apellido, documento, celular y estado, paginada', async () => {
        const res = await api.get('/pacientes');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toEqual([
            {
                idPaciente: 1, nombre: 'Andrés', apellido: 'Galvis', tipoDocumento: 'CC', numeroDocumento: '1036000101',
                celular: '3001110001', estado: 'ACTIVO', fichaCompleta: false,
            },
            expect.objectContaining({ idPaciente: 2, nombre: 'Carolina', apellido: 'Villa' }),
        ]);
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 2 });
    });

    test('HU-44 esc.1: por documento con puntos, por nombre y por celular; esc.2: sin coincidencias -> []', async () => {
        const ids = async (q) => (await api.get(`/pacientes?q=${encodeURIComponent(q)}`)).body.data.map((p) => p.idPaciente);
        expect(await ids('1.036.000.101')).toEqual([1]);
        expect(await ids('carolina vi')).toEqual([2]);
        expect(await ids('3001110002')).toEqual([2]);
        expect(await ids('%')).toEqual([]); // el comodín de LIKE se escapa
        const vacia = await api.get('/pacientes?q=zzzz');
        expect(vacia.body).toEqual({ ok: true, data: [], meta: { page: 1, limit: 10, total: 0 }, error: null });
    });

    test('filtro por estado; estado inválido -> 422', async () => {
        expect((await api.get('/pacientes?estado=inactivo')).body.data).toEqual([]);
        esperarError(await api.get('/pacientes?estado=BORRADO'), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- HU-45
describe('US4 · GET /pacientes/:id (HU-45)', () => {
    beforeAll(recrearBaseDePruebas);

    test('esc.1: datos, alertas, próximas citas pendientes y saldo (sin anulados); ficha en línea incompleta', async () => {
        const res = await api.get('/pacientes/1');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            idPaciente: 1, idUsuario: 16, nombre: 'Andrés', correo: 'andres.galvis@gmail.com', fichaCompleta: false,
            fechaNacimiento: null, edad: null, menorDeEdad: null, alertas: [], saldoPendiente: 1500000,
            acciones: { editar: true, cambiarEstado: true, eliminar: false },
        });
        for (const cita of res.body.data.proximasCitas) expect(cita.estado).toBe('PENDIENTE');
    });

    test('esc.2 / FR-007: la recepción no ve diagnósticos ni evoluciones', async () => {
        expect(JSON.stringify((await api.get('/pacientes/1')).body)).not.toMatch(/diagnostic|evoluci/i);
    });

    test('404 inexistente; 422 id inválido', async () => {
        esperarError(await api.get('/pacientes/999'), 404, 'PACIENTE_NO_EXISTE');
        esperarError(await api.get('/pacientes/abc'), 422, 'VALIDACION');
    });

    test('rutas de la 008 y la 010 en /pacientes siguen funcionando', async () => {
        expect((await api.get('/pacientes/me/citas', ANDRES)).status).toBe(200);
        expect((await api.get('/pacientes/me/cobros', ANDRES)).status).toBe(200);
        expect((await api.get('/pacientes/1/citas?estado=REALIZADA')).status).toBe(200);
    });
});

// ---------------------------------------------------------------- HU-46
describe('US5 · PUT /pacientes/:id (HU-46)', () => {
    beforeAll(recrearBaseDePruebas);

    test('esc.1: cambia el celular; la 008 y la 010 ven el mismo dato (una sola fuente, R-02)', async () => {
        const res = await api.put('/pacientes/1', adulto({
            nombre: 'Andrés Felipe', apellido: 'Galvis', numeroDocumento: '1036000101', correo: 'andres.galvis@gmail.com',
            celular: '3001119999', direccion: 'Calle 10 # 43-12',
        }));
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ nombre: 'Andrés Felipe', celular: '3001119999', fichaCompleta: true, eps: 'Sura' });
        expect((await api.get('/citas/1')).body.data.paciente.nombre).toBe('Andrés Felipe');
        expect((await api.get('/cobros/1')).body.data.paciente.nombre).toBe('Andrés Felipe');
    });

    test('esc.2: campos vacíos -> 422; celular o documento de otro -> 409 DUPLICADO', async () => {
        esperarError(await api.put('/pacientes/2', { nombre: '' }), 422, 'VALIDACION');
        const res = await api.put('/pacientes/2', adulto({
            nombre: 'Carolina', apellido: 'Villa', numeroDocumento: '1036000102', correo: 'carolina.villa@hotmail.com', celular: '3001119999',
        }));
        esperarError(res, 409, 'DUPLICADO');
        expect(res.body.error.details).toEqual({ celular: 'Ya está registrado' });
    });

    test('404 inexistente', async () => {
        esperarError(await api.put('/pacientes/999', adulto()), 404, 'PACIENTE_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- HU-47
describe('US6 · PATCH /pacientes/:id/estado (HU-47)', () => {
    let paciente;
    let idCita;

    beforeAll(async () => {
        await recrearBaseDePruebas();
        paciente = await crearPaciente();
        const cita = await api.post('/citas', {
            idPaciente: paciente.idPaciente, idEspecialista: 1, fecha: proximoDiaHabil(2), horaInicio: '09:00', tratamientos: [2], descripcion: 'Control',
        });
        expect(cita.status).toBe(201);
        idCita = cita.body.data.idCita;
    });

    test('esc.2: con citas pendientes y sin confirmar -> 409 con la lista; nada cambia', async () => {
        const res = await api.patch(`/pacientes/${paciente.idPaciente}/estado`, { estado: 'INACTIVO' });
        esperarError(res, 409, 'PACIENTE_CON_CITAS_PENDIENTES');
        expect(res.body.error.details.citas).toEqual([expect.objectContaining({ idCita, estado: 'PENDIENTE' })]);
        expect((await api.get(`/pacientes/${paciente.idPaciente}`)).body.data.estado).toBe('ACTIVO');
    });

    test('esc.1 y esc.2: con confirmar -> INACTIVO y la cita se cancela por la 008', async () => {
        const res = await api.patch(`/pacientes/${paciente.idPaciente}/estado`, { estado: 'inactivo', confirmar: true });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ estado: 'INACTIVO', citasCanceladas: [idCita], proximasCitas: [], acciones: { editar: false } });
        expect((await api.get(`/citas/${idCita}`)).body.data).toMatchObject({ estado: 'CANCELADA', motivoCancelacion: 'Paciente inactivado' });
    });

    test('FR-010: un inactivo no recibe citas ni cobros; no se edita; mismo estado -> 409', async () => {
        const id = paciente.idPaciente;
        esperarError(await api.post('/citas', {
            idPaciente: id, idEspecialista: 1, fecha: proximoDiaHabil(3), horaInicio: '10:00', tratamientos: [2],
        }), 409, 'PACIENTE_INACTIVO');
        esperarError(await api.post('/cobros', {
            idPaciente: id, tratamientos: [{ idTratamiento: 3 }], formaPago: 'CONTADO', pagos: [{ metodo: 'EFECTIVO', valor: 90000 }],
        }), 409, 'PACIENTE_INACTIVO');
        esperarError(await api.put(`/pacientes/${id}`, adulto()), 409, 'PACIENTE_INACTIVO');
        esperarError(await api.patch(`/pacientes/${id}/estado`, { estado: 'INACTIVO' }), 409, 'MISMO_ESTADO');
        expect((await api.get('/pacientes?estado=INACTIVO')).body.data.map((p) => p.idPaciente)).toEqual([id]);
    });

    test('se puede reactivar; estado inválido -> 422', async () => {
        esperarError(await api.patch(`/pacientes/${paciente.idPaciente}/estado`, { estado: 'BORRADO' }), 422, 'VALIDACION');
        const res = await api.patch(`/pacientes/${paciente.idPaciente}/estado`, { estado: 'ACTIVO' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ estado: 'ACTIVO', citasCanceladas: [] });
    });
});

// ---------------------------------------------------------------- HU-48
describe('US7 · DELETE /pacientes/:id (HU-48)', () => {
    beforeAll(recrearBaseDePruebas);

    test('esc.2: con citas y cobros -> 409 PACIENTE_CON_REGISTROS y sugerencia de inactivar', async () => {
        const res = await api.delete('/pacientes/1');
        esperarError(res, 409, 'PACIENTE_CON_REGISTROS');
        expect(res.body.error.message).toMatch(/15 años/);
        expect(res.body.error.details).toEqual({
            usos: [{ tipo: 'citas', cantidad: 3 }, { tipo: 'cobros', cantidad: 3 }],
            sugerencia: 'INACTIVAR',
        });
    });

    test('esc.1: sin registros -> se elimina con su ficha, su acudiente y su cuenta', async () => {
        const p = await crearPaciente({ tipoDocumento: 'TI', fechaNacimiento: '2015-01-01', acudiente: ACUDIENTE });
        expect((await api.get(`/pacientes/${p.idPaciente}`, ADMIN)).body.data.acciones.eliminar).toBe(true);
        const res = await api.delete(`/pacientes/${p.idPaciente}`);
        expect(res.body).toEqual({ ok: true, data: { eliminado: true }, meta: null, error: null });
        esperarError(await api.get(`/pacientes/${p.idPaciente}`), 404, 'PACIENTE_NO_EXISTE');
        esperarError(await api.get(`/usuarios/${p.idUsuario}`, ADMIN), 404, 'USUARIO_NO_EXISTE');
        const [{ satelites }] = await db.ejecutarConsulta(
            `SELECT (SELECT COUNT(*) FROM PACIENTE_FICHA WHERE id_paciente = ?) + (SELECT COUNT(*) FROM PACIENTE_ACUDIENTE WHERE id_paciente = ?) AS satelites`,
            [p.idPaciente, p.idPaciente]
        );
        expect(Number(satelites)).toBe(0);
    });

    test('404 inexistente', async () => {
        esperarError(await api.delete('/pacientes/999'), 404, 'PACIENTE_NO_EXISTE');
    });
});
