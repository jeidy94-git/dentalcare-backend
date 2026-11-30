/**
 * API de la spec 005 contra MySQL real (dentalcare_test): /horarios, /novedades, /asistencias y
 * /especialistas/me/novedades · HU-32..HU-41 · RN-08, RN-09. Fechas relativas a hoy (sin festivos).
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { proximoDiaHabil } = require('../helpers/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ROBERTO = bearer(USUARIOS.ESPECIALISTA); // especialista 1
const PACIENTE = bearer(USUARIOS.PACIENTE);
const LUNES = proximoDiaHabil(1);
const LUNES_2 = proximoDiaHabil(1, { semanas: 3 });
const LUNES_3 = proximoDiaHabil(1, { semanas: 4 });
const SABADO = proximoDiaHabil(6);

const api = {
    get: (url, auth = ADMIN) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = ADMIN) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = ADMIN) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};
const cita = (fecha, horaInicio, extra = {}) =>
    api.post('/citas', { idPaciente: 1, idEspecialista: 1, fecha, horaInicio, tratamientos: [1], ...extra }, RECEPCION);
const NOVEDAD = (extra = {}) => ({ idEspecialista: 1, fecha: LUNES_2, horaEntrada: '13:00', horaSalida: '18:00', motivo: 'Capacitación en la mañana', ...extra });

let secuencia = 0;
/** Especialista nuevo por la API de la 004 (con su usuario). */
async function nuevoEspecialista() {
    secuencia += 1;
    const n = String(secuencia).padStart(3, '0');
    const res = await api.post('/especialistas', {
        nombre: 'Lucía', apellido: 'Henao', fechaNacimiento: '1992-02-02', fechaContrato: '2025-01-10', tipoDocumento: 'CC',
        numeroDocumento: `1036777${n}`, celular: `3107770${n}`, correo: `lucia${n}@dentalcare.com`, direccion: 'Calle 1',
        ciudad: 'Rionegro', contrasena: 'Especialista2026*', tipo: 'HIGIENISTA', especialidad: 'Higiene oral',
    });
    return res.body.data;
}

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 / US2 · HU-32, HU-33
describe('US1 / US2 · /horarios (HU-32, HU-33)', () => {
    let sabado;
    beforeAll(recrearBaseDePruebas);

    test('HU-32 esc.1 / FR-001: registra franjas del sábado y la agenda las ofrece', async () => {
        const res = await api.post('/horarios', { idEspecialista: 1, diaSemana: 6, horaInicio: '08:00', horaFin: '12:00', consultorio: 'Consultorio 2' });
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        sabado = res.body.data;
        expect(sabado).toMatchObject({ diaSemana: 6, horaInicio: '08:00', horaFin: '12:00', consultorio: 'Consultorio 2', estado: 'ACTIVO' });
        expect((await api.post('/horarios', { idEspecialista: 1, diaSemana: 6, horaInicio: '12:00', horaFin: '14:00' })).status).toBe(201);
        expect((await cita(SABADO, '09:00')).status).toBe(201); // el puerto agenda (005) ofrece el sábado
    });

    test('HU-32 esc.2 / RN-08: franja superpuesta el mismo día -> 409', async () => {
        const res = await api.post('/horarios', { idEspecialista: 1, diaSemana: 6, horaInicio: '10:00', horaFin: '13:00' });
        esperarError(res, 409, 'HORARIO_SUPERPUESTO');
        expect(res.body.error.details.franjas).toHaveLength(2);
    });

    test('HU-32 esc.3 / FR-002: fin <= inicio o fuera de 06:00–21:00 -> 422', async () => {
        esperarError(await api.post('/horarios', { idEspecialista: 1, diaSemana: 7, horaInicio: '10:00', horaFin: '10:00' }), 422, 'VALIDACION');
        esperarError(await api.post('/horarios', { idEspecialista: 1, diaSemana: 7, horaInicio: '05:00', horaFin: '22:00' }), 422, 'VALIDACION');
        esperarError(await api.post('/horarios', { idEspecialista: 999, diaSemana: 7, horaInicio: '08:00', horaFin: '10:00' }), 404, 'ESPECIALISTA_NO_EXISTE');
    });

    test('HU-33 esc.1 / FR-003: filtra por especialista, día y estado', async () => {
        const res = await api.get('/horarios?especialista=1&dia=1', RECEPCION);
        expect(res.status).toBe(200);
        expect(res.body.meta.total).toBe(2);
        expect(res.body.data[0]).toMatchObject({ diaSemana: 1, horaInicio: '08:00', horaFin: '12:00', consultorio: 'Consultorio 1', estado: 'ACTIVO' });
        expect((await api.get('/horarios?estado=inactivo')).body.meta.total).toBe(0);
        expect((await api.get(`/horarios/${sabado.idHorario}`)).body.data.idHorario).toBe(sabado.idHorario);
        esperarError(await api.get('/horarios/999'), 404, 'HORARIO_NO_EXISTE');
    });

    test('HU-33 esc.3 / RN-08: reducir o inactivar una franja con citas que quedarían fuera -> 409 con las citas', async () => {
        const nueva = await cita(LUNES, '10:00');
        expect(nueva.status).toBe(201);
        const lunes = (await api.get('/horarios/1')).body.data;
        const reducir = await api.put('/horarios/1', { diaSemana: 1, horaInicio: '08:00', horaFin: '09:30', updatedAt: lunes.updatedAt }, RECEPCION);
        esperarError(reducir, 409, 'CITAS_AFECTADAS');
        expect(reducir.body.error.details.citas.map((c) => c.idCita)).toContain(nueva.body.data.idCita);
        esperarError(await api.patch('/horarios/1/estado', { estado: 'INACTIVO' }, RECEPCION), 409, 'CITAS_AFECTADAS');
    });

    test('HU-33 esc.2 / FR-004: un cambio que no deja citas fuera se aplica (la recepción puede editar)', async () => {
        const lunes = (await api.get('/horarios/1')).body.data;
        const res = await api.put('/horarios/1', { diaSemana: 1, horaInicio: '08:00', horaFin: '11:30', consultorio: 'Consultorio 3', updatedAt: lunes.updatedAt }, RECEPCION);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ horaFin: '11:30', consultorio: 'Consultorio 3' });
        esperarError(await api.put('/horarios/1', { diaSemana: 1, horaInicio: '08:00', horaFin: '11:00', updatedAt: lunes.updatedAt }), 409, 'DATOS_DESACTUALIZADOS');
    });

    test('DELETE es inactivación lógica; la franja inactiva deja de ofrecerse y puede reactivarse', async () => {
        const res = await api.delete(`/horarios/${sabado.idHorario}`);
        expect(res.status).toBe(409); // tiene la cita del sábado a las 09:00
        await db.ejecutarConsulta("UPDATE CITA SET estado = 'CANCELADA', motivo_cancelacion = 'Prueba de horarios' WHERE fecha = ?", [SABADO]);
        const inactiva = await api.delete(`/horarios/${sabado.idHorario}`);
        expect(inactiva.status).toBe(200);
        expect(inactiva.body.data).toMatchObject({ estado: 'INACTIVO', acciones: ['ver', 'cambiar_estado'] });
        esperarError(await cita(SABADO, '09:00'), 409, 'FUERA_DE_HORARIO');
        expect((await api.patch(`/horarios/${sabado.idHorario}/estado`, { estado: 'ACTIVO' })).body.data.estado).toBe('ACTIVO');
    });

    test('RNF-PRI-03: el especialista ve solo sus franjas y no las configura; el paciente no tiene acceso', async () => {
        const res = await api.get('/horarios?especialista=999', ROBERTO);
        expect(res.status).toBe(200);
        expect(res.body.data.every((h) => h.idEspecialista === 1)).toBe(true);
        esperarError(await api.post('/horarios', { idEspecialista: 1, diaSemana: 7, horaInicio: '08:00', horaFin: '10:00' }, ROBERTO), 403, 'SIN_PERMISO');
        esperarError(await api.get('/horarios', PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US3..US9 · HU-34..HU-40
describe('US3..US9 · /novedades (HU-34..HU-40)', () => {
    let novedad;
    beforeAll(recrearBaseDePruebas);

    test('HU-34 esc.1 / FR-005 / FR-007: queda PENDIENTE y la agenda de ese día usa ese horario', async () => {
        const res = await api.post('/novedades', NOVEDAD());
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        novedad = res.body.data;
        expect(novedad).toMatchObject({ fecha: LUNES_2, horaEntrada: '13:00', horaSalida: '18:00', estado: 'PENDIENTE', citasFueraDeHorario: [] });
        esperarError(await cita(LUNES_2, '09:00'), 409, 'FUERA_DE_HORARIO');
        expect((await cita(LUNES_2, '13:00')).status).toBe(201);
    });

    test('HU-34 esc.2 / RN-09: jornada menor a 3 horas -> 422; otra activa el mismo día -> 409', async () => {
        const corta = await api.post('/novedades', NOVEDAD({ fecha: LUNES_3, horaSalida: '15:30' }));
        esperarError(corta, 422, 'VALIDACION');
        expect(corta.body.error.details.horaSalida).toMatch(/3 horas/);
        esperarError(await api.post('/novedades', NOVEDAD()), 409, 'NOVEDAD_DUPLICADA');
    });

    test('HU-34 esc.3 / FR-007: lista las citas que quedan fuera para reprogramarlas', async () => {
        const temprana = (await cita(LUNES_3, '08:00')).body.data;
        const res = await api.post('/novedades', NOVEDAD({ fecha: LUNES_3 }));
        expect(res.status).toBe(201);
        expect(res.body.data.citasFueraDeHorario.map((c) => c.idCita)).toEqual([temprana.idCita]);
    });

    test('HU-35 / HU-37 / FR-008 / FR-011: lista y busca por especialista, rango y estado', async () => {
        const todas = await api.get('/novedades');
        expect(todas.status).toBe(200);
        expect(todas.body.meta.total).toBe(7); // 5 de la semilla + 2 nuevas
        expect(todas.body.data[0].estado).toMatch(/PENDIENTE|VIGENTE/); // las activas primero
        const rango = await api.get(`/novedades?especialista=1&desde=${LUNES_2}&hasta=${LUNES_2}&estado=pendiente`);
        expect(rango.body.data.map((n) => n.idNovedad)).toEqual([novedad.idNovedad]);
        expect((await api.get('/novedades?desde=2020-01-01&hasta=2020-01-31')).body).toMatchObject({ data: [], meta: { total: 0 } });
        const terminada = (await api.get('/novedades?estado=terminada')).body.data[0];
        expect(terminada.acciones).toEqual(['ver']);
    });

    test('HU-35 esc.2 / FR-009: el especialista solo ve las suyas; el administrador no tiene «mis novedades»', async () => {
        const res = await api.get('/especialistas/me/novedades', ROBERTO);
        expect(res.status).toBe(200);
        expect(res.body.data.every((n) => n.idEspecialista === 1)).toBe(true);
        esperarError(await api.get('/especialistas/me/novedades'), 403, 'SIN_PERMISO');
    });

    test('HU-36 / FR-010: detalle con las citas del día', async () => {
        const res = await api.get(`/novedades/${novedad.idNovedad}`);
        expect(res.status).toBe(200);
        expect(res.body.data.citasDelDia).toHaveLength(1);
        esperarError(await api.get('/novedades/999'), 404, 'NOVEDAD_NO_EXISTE');
    });

    test('HU-38 esc.1 / FR-012: edita la hora de salida de una pendiente', async () => {
        const res = await api.put(`/novedades/${novedad.idNovedad}`, { ...NOVEDAD({ horaSalida: '17:00' }), updatedAt: novedad.updatedAt });
        expect(res.status).toBe(200);
        expect(res.body.data.horaSalida).toBe('17:00');
        novedad = res.body.data;
    });

    test('HU-38 esc.2: una terminada no se edita -> 409', async () => {
        const terminada = (await api.get('/novedades/2')).body.data;
        const res = await api.put('/novedades/2', { ...NOVEDAD({ fecha: LUNES_3 }), updatedAt: terminada.updatedAt });
        esperarError(res, 409, 'NOVEDAD_NO_EDITABLE');
    });

    test('HU-40 esc.1 / esc.2 / RN-09: pendiente -> vigente; no vuelve a pendiente; vigente no se elimina', async () => {
        const vigente = await api.patch(`/novedades/${novedad.idNovedad}/estado`, { estado: 'VIGENTE' });
        expect(vigente.status).toBe(200);
        expect(vigente.body.data).toMatchObject({ estado: 'VIGENTE', acciones: ['ver', 'editar', 'cambiar_estado'] });
        esperarError(await api.patch(`/novedades/${novedad.idNovedad}/estado`, { estado: 'PENDIENTE' }), 409, 'TRANSICION_INVALIDA');
        const borrar = await api.delete(`/novedades/${novedad.idNovedad}`);
        esperarError(borrar, 409, 'NOVEDAD_NO_ELIMINABLE');
        expect(borrar.body.error.details.sugerencia).toBe('cancelar');
    });

    test('HU-39 esc.1 / FR-013: una pendiente se elimina y la agenda vuelve al horario semanal', async () => {
        const pendiente = (await api.get(`/novedades?desde=${LUNES_3}&hasta=${LUNES_3}`)).body.data[0];
        const res = await api.delete(`/novedades/${pendiente.idNovedad}`);
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({ eliminado: true });
        expect((await cita(LUNES_3, '09:00', { idPaciente: 2 })).status).toBe(201);
    });

    test('RNF-PRI-03: el especialista no registra novedades; el paciente no las ve', async () => {
        esperarError(await api.post('/novedades', NOVEDAD({ fecha: LUNES }), ROBERTO), 403, 'SIN_PERMISO');
        esperarError(await api.get('/novedades', PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US10 · HU-41
describe('US10 · /asistencias (HU-41)', () => {
    let lucia;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        lucia = await nuevoEspecialista();
    });

    test('HU-41 esc.1 / FR-015: la recepción registra la llegada con la hora del servidor', async () => {
        const res = await api.post('/asistencias/llegada', { idEspecialista: 1, horaLlegada: '03:00' }, RECEPCION);
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data.horaLlegada).not.toBe('03:00');
        expect(res.body.data).toMatchObject({ idEspecialista: 1, idRegistradoPor: USUARIOS.RECEPCIONISTA, horaSalida: null, retraso: expect.any(Boolean) });
        esperarError(await api.post('/asistencias/llegada', { idEspecialista: 1 }, RECEPCION), 409, 'LLEGADA_YA_REGISTRADA');
    });

    test('HU-41 esc.2: la salida calcula el tiempo trabajado; no se repite', async () => {
        const res = await api.post('/asistencias/salida', { idEspecialista: 1 }, RECEPCION);
        expect(res.status).toBe(200);
        expect(res.body.data.minutosTrabajados).toBeGreaterThanOrEqual(0);
        esperarError(await api.post('/asistencias/salida', { idEspecialista: 1 }, RECEPCION), 409, 'SALIDA_YA_REGISTRADA');
    });

    test('El especialista registra la suya (sin enviar id) y no la de otro', async () => {
        const LUCIA = bearer(lucia.idUsuario);
        esperarError(await api.post('/asistencias/salida', {}, LUCIA), 409, 'SIN_LLEGADA');
        const res = await api.post('/asistencias/llegada', {}, LUCIA);
        expect(res.status).toBe(201);
        expect(res.body.data.idEspecialista).toBe(lucia.idEspecialista);
        esperarError(await api.post('/asistencias/llegada', { idEspecialista: 1 }, LUCIA), 403, 'SIN_PERMISO');
    });

    test('HU-41 esc.3 / FR-016: resumen por especialista con días trabajados, retrasos e inasistencias', async () => {
        const res = await api.get('/asistencias?especialista=1&desde=2026-11-20&hasta=2026-11-27');
        expect(res.status).toBe(200);
        expect(res.body.meta.total).toBe(5);
        expect(res.body.data.resumen).toEqual([expect.objectContaining({
            idEspecialista: 1, diasConHorario: 6, diasTrabajados: 5, retrasos: 1, inasistencias: 1, fechasInasistencia: ['2026-11-27'],
        })]);
        expect(res.body.data.registros.find((r) => r.fecha === '2026-11-24')).toMatchObject({ minutosRetraso: 20, retraso: true, minutosTrabajados: 580 });
        esperarError(await api.get('/asistencias?desde=2026-01-01&hasta=2026-11-27'), 422, 'VALIDACION');
    });

    test('Spec 004 · HU-30: un especialista con asistencias no se elimina -> 409 ESPECIALISTA_EN_USO', async () => {
        await api.patch(`/especialistas/${lucia.idEspecialista}/estado`, { estado: 'INACTIVO' });
        const res = await api.delete(`/especialistas/${lucia.idEspecialista}`);
        esperarError(res, 409, 'ESPECIALISTA_EN_USO');
        expect(res.body.error.details.usos[0].tipo).toBe('asistencias');
    });

    test('El paciente no registra ni consulta asistencias', async () => {
        esperarError(await api.post('/asistencias/llegada', { idEspecialista: 1 }, PACIENTE), 403, 'SIN_PERMISO');
        esperarError(await api.get('/asistencias', PACIENTE), 403, 'SIN_PERMISO');
    });
});
