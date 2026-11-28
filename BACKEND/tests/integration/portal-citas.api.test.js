/**
 * Portales del especialista y del paciente contra MySQL real · spec 008 · HU-66..HU-69 · RNF-PRI-03.
 * Los correos quedan en la bandeja en memoria (CORREO_MODO=consola).
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const correo = require('../../src/services/correo.service');
const citaService = require('../../src/services/cita.service');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { insertarUsuario } = require('../helpers/usuarios');
const { proximoDiaHabil, proximaNavidad } = require('../helpers/fechas');
const { inicioDe, diaSemana } = require('../../src/utils/fechas');

const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ROBERTO = bearer(USUARIOS.ESPECIALISTA); // especialista 1
const ANDRES = bearer(USUARIOS.PACIENTE); //     paciente 1
const CAROLINA = bearer(17); //                  paciente 2
const LUNES = proximoDiaHabil(1);

const get = (url, auth) => request(app).get(`/api/v1${url}`).set(...auth);
const enviar = (metodo, url, body, auth) => request(app)[metodo](`/api/v1${url}`).set(...auth).send(body);
const solicitud = (extra = {}) => ({ idEspecialista: 1, idTratamiento: 1, fecha: LUNES, horaInicio: '09:00', ...extra });

/** Crea un segundo especialista con horario los lunes. */
async function segundoEspecialista() {
    const idUsuario = await insertarUsuario({ idRol: 3, correo: `esp${Date.now()}@dentalcare.com`, nombre: 'Lucía', apellido: 'Henao' });
    const { insertId } = await db.ejecutarConsulta("INSERT INTO ESPECIALISTA (id_usuario, estado) VALUES (?, 'ACTIVO')", [idUsuario]);
    await db.ejecutarConsulta("INSERT INTO HORARIO (id_especialista, dia_semana, hora_inicio, hora_fin, estado) VALUES (?, ?, '08:00', '12:00', 'ACTIVO')", [insertId, diaSemana(LUNES)]);
    return { idUsuario, idEspecialista: insertId };
}

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US11 · HU-66
describe('US11 · mi agenda como especialista (HU-66)', () => {
    let otra;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        await enviar('post', '/citas', { idPaciente: 1, idEspecialista: 1, fecha: LUNES, horaInicio: '08:00', tratamientos: [1] }, RECEPCION);
        const lucia = await segundoEspecialista();
        otra = (await enviar('post', '/citas', { idPaciente: 2, idEspecialista: lucia.idEspecialista, fecha: LUNES, horaInicio: '10:00', tratamientos: [1] }, RECEPCION)).body.data;
    });

    test('HU-66 esc.1 / FR-018: el especialista ve solo sus citas del día o la semana', async () => {
        const res = await get(`/especialistas/me/citas?desde=${LUNES}&hasta=${LUNES}`, ROBERTO);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.length).toBeGreaterThan(0);
        expect(res.body.data.every((c) => c.especialista.idEspecialista === 1)).toBe(true);
        expect((await get(`/citas?desde=${LUNES}&hasta=${LUNES}`, ROBERTO)).body.data.every((c) => c.especialista.idEspecialista === 1)).toBe(true);
    });

    test('HU-66 esc.2 / RNF-PRI-03: abre el detalle de su cita (alertas e idPaciente); la de otro especialista -> 403', async () => {
        const [suya] = (await get(`/especialistas/me/citas?desde=${LUNES}&hasta=${LUNES}`, ROBERTO)).body.data;
        const detalle = await get(`/citas/${suya.idCita}`, ROBERTO);
        expect(detalle.status).toBe(200);
        expect(detalle.body.data).toEqual(expect.objectContaining({ alertas: [], paciente: expect.objectContaining({ idPaciente: 1 }) }));
        esperarError(await get(`/citas/${otra.idCita}`, ROBERTO), 403, 'SIN_PERMISO');
    });

    test('RNF-PRI-03: quien no es especialista no tiene agenda propia -> 403', async () => {
        esperarError(await get('/especialistas/me/citas', RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US12 · HU-67
describe('US12 · mis citas como paciente (HU-67)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-67 esc.1 / FR-019: el paciente ve solo sus citas', async () => {
        const res = await get('/pacientes/me/citas', ANDRES);
        expect(res.status).toBe(200);
        expect(res.body.data.length).toBeGreaterThan(0);
        expect(res.body.data.every((c) => c.paciente.idPaciente === 1)).toBe(true);
        expect((await get('/citas', ANDRES)).body.data.every((c) => c.paciente.idPaciente === 1)).toBe(true);
    });

    test('HU-67 esc.2 / RNF-PRI-03: la cita de otro paciente -> 403', async () => {
        esperarError(await get('/citas/2', ANDRES), 403, 'SIN_PERMISO'); // cita semilla de Carolina
        esperarError(await get('/citas/2/tratamientos', ANDRES), 403, 'SIN_PERMISO');
    });

    test('RNF-PRI-03: el personal no tiene portal de paciente -> 403', async () => {
        esperarError(await get('/pacientes/me/citas', RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US13 · HU-68
describe('US13 · solicitar una cita como paciente (HU-68)', () => {
    beforeAll(recrearBaseDePruebas);
    beforeEach(() => correo.vaciarBandeja());

    test('HU-68 esc.1 / FR-020: solo los espacios libres dentro del horario del especialista', async () => {
        const res = await get(`/disponibilidad?tratamiento=1&especialista=1&desde=${LUNES}&hasta=${LUNES}`, ANDRES);
        expect(res.status).toBe(200);
        expect(res.body.data[0]).toEqual({ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', fecha: LUNES, horaInicio: '08:00', horaFin: '08:30' });
        expect(res.body.data.every((e) => (e.horaInicio >= '08:00' && e.horaFin <= '12:00') || (e.horaInicio >= '14:00' && e.horaFin <= '18:00'))).toBe(true);
        esperarError(await get('/disponibilidad?especialista=1', ANDRES), 422, 'VALIDACION');
    });

    test('HU-68 esc.2 / FR-021: confirma un espacio libre -> cita PENDIENTE de origen PACIENTE y correo', async () => {
        const res = await enviar('post', '/pacientes/me/citas', solicitud(), ANDRES);
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({ origen: 'PACIENTE', estado: 'PENDIENTE', paciente: { idPaciente: 1 }, horaFin: '09:30' });
        expect(correo.bandeja()).toEqual([expect.objectContaining({ para: 'andres.galvis@gmail.com', asunto: expect.stringMatching(/cita/i) })]);
        const libres = (await get(`/disponibilidad?tratamiento=1&especialista=1&desde=${LUNES}&hasta=${LUNES}`, ANDRES)).body.data.map((e) => e.horaInicio);
        expect(libres).not.toContain('09:00');
    });

    test('HU-68 esc.3: otro paciente tomó el espacio un instante antes -> 409 con otros espacios', async () => {
        const res = await enviar('post', '/pacientes/me/citas', solicitud(), CAROLINA);
        esperarError(res, 409, 'CRUCE_ESPECIALISTA');
        expect(res.body.error.details.alternativas.length).toBeGreaterThan(0);
        expect(res.body.error.details.alternativas.map((e) => e.horaInicio)).not.toContain('09:00');
    });

    test('HU-68 esc.4 / FR-002: ya tiene una cita pendiente a esa hora (con otro especialista) -> 409', async () => {
        const lucia = await segundoEspecialista();
        esperarError(await enviar('post', '/pacientes/me/citas', solicitud({ idEspecialista: lucia.idEspecialista }), ANDRES), 409, 'CRUCE_PACIENTE');
    });

    test('RN-28 / FR-026: en un festivo -> 422 FECHA_FESTIVA', async () => {
        esperarError(await enviar('post', '/pacientes/me/citas', solicitud({ fecha: proximaNavidad() }), ANDRES), 422, 'FECHA_FESTIVA');
    });
});

// ---------------------------------------------------------------- US14 · HU-69
describe('US14 · reprogramar o cancelar mi cita (HU-69)', () => {
    let cita;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        cita = (await enviar('post', '/pacientes/me/citas', solicitud({ horaInicio: '10:00' }), ANDRES)).body.data;
    });
    beforeEach(() => correo.vaciarBandeja());
    afterEach(() => {
        citaService.ahora = () => new Date();
    });

    test('HU-69 esc.1 / FR-022 / FR-023: a más de 24 horas la reprograma a otro espacio libre y recibe confirmación', async () => {
        const res = await enviar('put', `/pacientes/me/citas/${cita.idCita}`, { fecha: LUNES, horaInicio: '11:00', updatedAt: cita.updatedAt }, ANDRES);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ horaInicio: '11:00', horaFin: '11:30' });
        expect(correo.bandeja()).toHaveLength(1);
        cita = res.body.data;
    });

    test('HU-69 esc.3 / RN-16: a menos de 24 horas debe llamar al consultorio -> 409 FUERA_DE_PLAZO', async () => {
        citaService.ahora = () => new Date(inicioDe(cita.fecha, cita.horaInicio).getTime() - 10 * 3600 * 1000);
        const res = await enviar('patch', `/pacientes/me/citas/${cita.idCita}/cancelacion`, { motivo: 'No puedo asistir' }, ANDRES);
        esperarError(res, 409, 'FUERA_DE_PLAZO');
        expect(res.body.error.message).toMatch(/consultorio/i);
        esperarError(await enviar('put', `/pacientes/me/citas/${cita.idCita}`, { fecha: LUNES, horaInicio: '08:00', updatedAt: cita.updatedAt }, ANDRES), 409, 'FUERA_DE_PLAZO');
    });

    test('RN-28 / RNF-PRI-03: reprogramar a un festivo -> 422; la cita de otro paciente -> 403', async () => {
        esperarError(await enviar('put', `/pacientes/me/citas/${cita.idCita}`, { fecha: proximaNavidad(), horaInicio: '09:00', updatedAt: cita.updatedAt }, ANDRES), 422, 'FECHA_FESTIVA');
        esperarError(await enviar('patch', `/pacientes/me/citas/${cita.idCita}/cancelacion`, { motivo: 'No es mía' }, CAROLINA), 403, 'SIN_PERMISO');
    });

    test('HU-69 esc.2 / FR-022 / FR-023: a más de 24 horas la cancela con motivo, se libera el espacio y recibe correo', async () => {
        const res = await enviar('patch', `/pacientes/me/citas/${cita.idCita}/cancelacion`, { motivo: 'Tengo un viaje de trabajo' }, ANDRES);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ estado: 'CANCELADA', motivoCancelacion: 'Tengo un viaje de trabajo' });
        expect(correo.bandeja()).toHaveLength(1);
        const libres = (await get(`/disponibilidad?tratamiento=1&especialista=1&desde=${LUNES}&hasta=${LUNES}`, ANDRES)).body.data.map((e) => e.horaInicio);
        expect(libres).toContain('11:00');
    });
});
