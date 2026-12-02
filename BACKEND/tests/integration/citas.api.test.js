/**
 * API /api/v1/citas (recepción y administración) contra MySQL real (dentalcare_test) · spec 008 · HU-56..HU-65.
 * Fechas dinámicas (siempre hábiles y futuras, nunca festivas). Cada bloque recrea la BD.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const citaService = require('../../src/services/cita.service');
const { configurar, restaurar } = require('../../src/integraciones');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { insertarUsuario } = require('../helpers/usuarios');
const { proximoDiaHabil, proximaNavidad } = require('../helpers/fechas');
const { inicioDe } = require('../../src/utils/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const PACIENTE = bearer(USUARIOS.PACIENTE);
const LUNES = proximoDiaHabil(1);
// Encadenadas: LUNES < MARTES < MIERCOLES aunque hoy sea martes o miércoles (HU-57 esc.2 y HU-59 usan rangos desde LUNES).
const MARTES = proximoDiaHabil(2, { despuesDe: LUNES });
const MIERCOLES = proximoDiaHabil(3, { despuesDe: MARTES });

const api = {
    get: (url, auth = RECEPCION) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = RECEPCION) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = RECEPCION) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = RECEPCION) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};
const nueva = (extra = {}) => ({ idPaciente: 1, idEspecialista: 1, fecha: LUNES, horaInicio: '09:00', tratamientos: [2], descripcion: 'Control', ...extra });
const crear = async (extra) => (await api.post('/citas', nueva(extra))).body.data;

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 · HU-56
describe('US1 · POST /citas y disponibilidad (HU-56)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-56 esc.1 / FR-001 / FR-004: crea la cita pendiente con la hora de fin propuesta', async () => {
        const res = await api.post('/citas', nueva());
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            fecha: LUNES, horaInicio: '09:00', horaFin: '09:45', estado: 'PENDIENTE', origen: 'RECEPCION', total: 120000,
            paciente: { idPaciente: 1, nombre: 'Andrés' }, especialista: { idEspecialista: 1, nombre: 'Roberto' },
            tratamientos: [expect.objectContaining({ idTratamiento: 2, precio: 120000 })],
        });
    });

    test('HU-56 esc.2 / RN-14 / SC-001: una cita que se cruza con otra del especialista -> 409', async () => {
        esperarError(await api.post('/citas', nueva({ idPaciente: 2, horaInicio: '09:30' })), 409, 'CRUCE_ESPECIALISTA');
        expect((await api.post('/citas', nueva({ idPaciente: 2, horaInicio: '09:45' }))).status).toBe(201); // solo se tocan
    });

    test('SC-001: dos solicitudes simultáneas por el mismo espacio -> exactamente una se crea', async () => {
        const [a, b] = await Promise.all([api.post('/citas', nueva({ horaInicio: '11:00', tratamientos: [1] })), api.post('/citas', nueva({ idPaciente: 2, horaInicio: '11:00', tratamientos: [1] }))]);
        expect([a.status, b.status].sort()).toEqual([201, 409]);
    });

    test('HU-56 esc.3 / FR-003: fuera del horario o en una novedad que lo excluye -> 409 con el horario disponible', async () => {
        const entreFranjas = await api.post('/citas', nueva({ horaInicio: '12:30' }));
        esperarError(entreFranjas, 409, 'FUERA_DE_HORARIO');
        expect(entreFranjas.body.error.details.franjas).toEqual([{ horaInicio: '08:00', horaFin: '12:00' }, { horaInicio: '14:00', horaFin: '18:00' }]);

        await db.ejecutarConsulta(
            "INSERT INTO NOVEDAD (id_especialista, fecha, hora_entrada, hora_salida, motivo, estado) VALUES (1, ?, '08:00', '11:00', 'Capacitación', 'VIGENTE')",
            [MIERCOLES]
        );
        const conNovedad = await api.post('/citas', nueva({ fecha: MIERCOLES, horaInicio: '14:00' }));
        esperarError(conNovedad, 409, 'FUERA_DE_HORARIO');
        expect(conNovedad.body.error.details.franjas).toEqual([{ horaInicio: '08:00', horaFin: '11:00' }]);
    });

    test('HU-56 esc.4: campos vacíos o sin tratamiento -> 422', async () => {
        const res = await api.post('/citas', { idPaciente: 1, idEspecialista: 1, fecha: LUNES, horaInicio: '10:00', tratamientos: [] });
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toHaveProperty('tratamientos');
    });

    test('RN-28 / FR-026: en un festivo (Navidad) -> 422 FECHA_FESTIVA con el nombre del festivo', async () => {
        const res = await api.post('/citas', nueva({ fecha: proximaNavidad() }));
        esperarError(res, 422, 'FECHA_FESTIVA');
        expect(res.body.error.details.fecha).toBe('Es festivo: Navidad');
    });

    test('RN-07 / RN-12: especialista inactivo o tratamiento inactivo -> 409', async () => {
        const idUsuario = await insertarUsuario({ idRol: 3, correo: 'esp.inactivo@dentalcare.com' });
        const { insertId } = await db.ejecutarConsulta("INSERT INTO ESPECIALISTA (id_usuario, estado) VALUES (?, 'INACTIVO')", [idUsuario]);
        esperarError(await api.post('/citas', nueva({ idEspecialista: insertId })), 409, 'ESPECIALISTA_INACTIVO');
        esperarError(await api.post('/citas', nueva({ horaInicio: '15:00', tratamientos: [6] })), 409, 'TRATAMIENTO_INACTIVO');
    });

    test('FR-020 (HU-56): disponibilidad del especialista cada 15 min, sin el espacio ocupado; un festivo no tiene', async () => {
        const res = await api.get(`/especialistas/1/disponibilidad?fecha=${LUNES}&tratamiento=1`);
        expect(res.status).toBe(200);
        const inicios = res.body.data.map((e) => e.horaInicio);
        expect(inicios).toContain('08:00');
        expect(inicios).not.toContain('09:00');
        expect(inicios).not.toContain('11:00');
        expect(res.body.data[0]).toEqual({ fecha: LUNES, horaInicio: '08:00', horaFin: '08:30' });
        expect((await api.get(`/especialistas/1/disponibilidad?fecha=${proximaNavidad()}&duracion=30`)).body.data).toEqual([]);
    });

    test('RNF-PRI-03: un paciente no usa el registro de recepción -> 403', async () => {
        esperarError(await api.post('/citas', nueva({ horaInicio: '16:00' }), PACIENTE), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US2, US4 · HU-57, HU-59
describe('US2 / US4 · GET /citas: agenda y búsqueda (HU-57, HU-59)', () => {
    beforeAll(async () => {
        await recrearBaseDePruebas();
        await crear({ horaInicio: '08:00', tratamientos: [1] });
        await crear({ idPaciente: 2, horaInicio: '10:00', tratamientos: [3] });
        await crear({ fecha: MARTES, horaInicio: '14:00', tratamientos: [1] });
        const cancelada = await crear({ idPaciente: 2, fecha: MARTES, horaInicio: '15:00', tratamientos: [1] });
        await api.patch(`/citas/${cancelada.idCita}/estado`, { estado: 'CANCELADA', motivo: 'Viaje imprevisto' });
    });

    test('HU-57 esc.1 / FR-005: la agenda del día con paciente, horas, tratamientos, descripción y estado', async () => {
        const res = await api.get(`/citas?desde=${LUNES}&hasta=${LUNES}&limit=100`);
        expect(res.status).toBe(200);
        expect(res.body.data.map((c) => c.horaInicio)).toEqual(['08:00', '10:00']);
        expect(res.body.data[0]).toEqual(expect.objectContaining({
            paciente: expect.objectContaining({ nombre: 'Andrés' }), horaFin: '08:30', descripcion: 'Control', estado: 'PENDIENTE', recordatorio: 'PENDIENTE',
            tratamientos: [expect.objectContaining({ nombre: 'Valoración general', precio: 50000 })],
        }));
    });

    test('HU-57 esc.2: la semana muestra las mismas citas en formato de lista', async () => {
        const res = await api.get(`/citas?desde=${LUNES}&hasta=${MARTES}`);
        expect(res.body.meta.total).toBe(4);
        expect(res.body.data.map((c) => c.fecha)).toEqual([LUNES, LUNES, MARTES, MARTES]);
    });

    test('HU-57 esc.3 / FR-006 / FR-014: una cita cancelada solo permite ver su detalle', async () => {
        const res = await api.get(`/citas?fecha=${MARTES}&estado=cancelada`);
        expect(res.body.data).toHaveLength(1);
        expect(res.body.data[0]).toMatchObject({ estado: 'CANCELADA', motivoCancelacion: 'Viaje imprevisto', acciones: ['ver'] });
    });

    test('HU-57 esc.4: sin citas en el periodo -> 200 con data vacía', async () => {
        const res = await api.get('/citas?desde=2031-01-06&hasta=2031-01-10');
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual([]);
        expect(res.body.meta.total).toBe(0);
    });

    test('HU-59 esc.1 / FR-008: por paciente y estado pendiente solo sus citas pendientes; también por q', async () => {
        const res = await api.get(`/citas?paciente=2&estado=pendiente&desde=${LUNES}`);
        expect(res.body.data.map((c) => [c.paciente.idPaciente, c.estado])).toEqual([[2, 'PENDIENTE']]);
        expect((await api.get(`/citas?q=Carolina&desde=${LUNES}`)).body.data.every((c) => c.paciente.nombre === 'Carolina')).toBe(true);
        expect((await api.get(`/citas?q=1036000101&desde=${LUNES}`)).body.meta.total).toBe(2);
    });

    test('HU-59 esc.2: filtros sin resultados -> []; filtros inválidos -> 422', async () => {
        expect((await api.get('/citas?q=zzz')).body.data).toEqual([]);
        esperarError(await api.get('/citas?estado=borrada'), 422, 'VALIDACION');
        esperarError(await api.get(`/citas?desde=${MARTES}&hasta=${LUNES}`), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US3, US5 · HU-58, HU-60
describe('US3 / US5 · detalle y edición (HU-58, HU-60)', () => {
    let cita;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        cita = await crear({ horaInicio: '09:00' });
    });
    afterEach(() => {
        citaService.ahora = () => new Date();
        restaurar();
    });

    test('HU-58 esc.1 / FR-007 / RNF-SAF-01: detalle con alertas médicas, tratamientos con precio, total y estado de cobro', async () => {
        configurar('alertas', { dePaciente: async () => [{ tipo: 'ALERGIA', descripcion: 'Alérgico a la lidocaína' }] });
        const res = await api.get(`/citas/${cita.idCita}`);
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({
            idCita: cita.idCita, estado: 'PENDIENTE', total: 120000, cobro: { cobrada: false },
            alertas: [{ tipo: 'ALERGIA', descripcion: 'Alérgico a la lidocaína' }],
            especialista: { nombre: 'Roberto' }, tratamientos: [expect.objectContaining({ precio: 120000 })],
        });
        esperarError(await api.get('/citas/9999'), 404, 'CITA_NO_EXISTE');
    });

    test('HU-60 esc.4 / FR-009: el formulario recibe la información actual y los tratamientos', async () => {
        const res = await api.get(`/citas/${cita.idCita}`);
        expect(res.body.data).toEqual(expect.objectContaining({ fecha: LUNES, horaInicio: '09:00', updatedAt: expect.any(String), tratamientos: expect.any(Array) }));
    });

    test('HU-60 esc.1 / FR-009: a más de 2 días, se mueve a un espacio libre', async () => {
        const actual = (await api.get(`/citas/${cita.idCita}`)).body.data;
        const res = await api.put(`/citas/${cita.idCita}`, { fecha: MARTES, horaInicio: '10:00', descripcion: 'Movida', updatedAt: actual.updatedAt });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ fecha: MARTES, horaInicio: '10:00', horaFin: '10:45', descripcion: 'Movida' });
        cita = res.body.data;
    });

    test('HU-60 esc.3: la nueva fecha y hora ya ocupada -> 409; formulario desactualizado -> 409; festivo -> 422', async () => {
        await crear({ idPaciente: 2, fecha: MARTES, horaInicio: '14:00' });
        const actual = (await api.get(`/citas/${cita.idCita}`)).body.data;
        esperarError(await api.put(`/citas/${cita.idCita}`, { fecha: MARTES, horaInicio: '14:15', updatedAt: actual.updatedAt }), 409, 'CRUCE_ESPECIALISTA');
        esperarError(await api.put(`/citas/${cita.idCita}`, { fecha: MARTES, horaInicio: '11:00', updatedAt: '2020-01-01T00:00:00.000-05:00' }), 409, 'DATOS_DESACTUALIZADOS');
        esperarError(await api.put(`/citas/${cita.idCita}`, { fecha: proximaNavidad(), horaInicio: '09:00', updatedAt: actual.updatedAt }), 422, 'FECHA_FESTIVA');
    });

    test('HU-60 esc.2 / RN-15 / FR-010: a menos de 2 días no se edita y se ofrece cancelarla', async () => {
        const actual = (await api.get(`/citas/${cita.idCita}`)).body.data;
        citaService.ahora = () => new Date(inicioDe(actual.fecha, actual.horaInicio).getTime() - 24 * 3600 * 1000);
        const res = await api.put(`/citas/${cita.idCita}`, { fecha: MARTES, horaInicio: '11:00', updatedAt: actual.updatedAt });
        esperarError(res, 409, 'CITA_PROXIMA');
        expect(res.body.error.details).toEqual({ sugerencia: 'cancelar' });
    });
});

// ---------------------------------------------------------------- US7, US6 · HU-62, HU-61
describe('US7 / US6 · estado y eliminación (HU-62, HU-61)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-62 esc.1 / FR-013: marcada realizada queda lista para cobrar', async () => {
        const cita = await crear({ horaInicio: '08:00', tratamientos: [1] });
        const res = await api.patch(`/citas/${cita.idCita}/estado`, { estado: 'realizada' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ estado: 'REALIZADA', acciones: ['ver'] });
    });

    test('HU-62 esc.2: cancelada con motivo libera el espacio en la agenda; sin motivo -> 422', async () => {
        const cita = await crear({ horaInicio: '10:00', tratamientos: [1] });
        esperarError(await api.patch(`/citas/${cita.idCita}/estado`, { estado: 'CANCELADA' }), 422, 'VALIDACION');
        const res = await api.patch(`/citas/${cita.idCita}/estado`, { estado: 'CANCELADA', motivo: 'El paciente no puede asistir' });
        expect(res.body.data).toMatchObject({ estado: 'CANCELADA', motivoCancelacion: 'El paciente no puede asistir' });
        expect((await api.post('/citas', nueva({ idPaciente: 2, horaInicio: '10:00', tratamientos: [1] }))).status).toBe(201);
    });

    test('HU-62 esc.3 / FR-014: una cita realizada o cancelada no cambia de estado -> 409', async () => {
        esperarError(await api.patch('/citas/5/estado', { estado: 'CANCELADA', motivo: 'Por error' }), 409, 'CITA_NO_EDITABLE');
        esperarError(await api.patch('/citas/6/estado', { estado: 'REALIZADA' }), 409, 'CITA_NO_EDITABLE');
    });

    test('HU-61 esc.1 / FR-011: una cita cancelada sin cobro se elimina', async () => {
        const res = await api.delete('/citas/6');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true, data: { eliminado: true }, meta: null, error: null });
        esperarError(await api.get('/citas/6'), 404, 'CITA_NO_EXISTE');
    });

    test('HU-61 esc.2 / FR-012: una cita pendiente no se elimina y se sugiere cancelarla', async () => {
        const res = await api.delete('/citas/1');
        esperarError(res, 409, 'CITA_PENDIENTE');
        expect(res.body.error.details).toEqual({ sugerencia: 'cancelar' });
    });

    test('HU-61 esc.3 / FR-012: una cita realizada no se elimina; el Recepcionista sin citas.eliminar -> 403', async () => {
        esperarError(await api.delete('/citas/5'), 409, 'CITA_NO_ELIMINABLE');
        esperarError(await api.delete('/citas/5', RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US8, US9, US10 · HU-63, HU-64, HU-65
describe('US8 / US9 / US10 · tratamientos de la cita (HU-63..HU-65)', () => {
    let cita;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        cita = await crear({ horaInicio: '09:00', tratamientos: [2] });
    });

    test('HU-63 esc.1 / FR-015: agrega «Resina» con su precio vigente', async () => {
        const res = await api.post(`/citas/${cita.idCita}/tratamientos`, { tratamientos: [3] });
        expect(res.status).toBe(200);
        expect(res.body.data.tratamientos.map((t) => [t.idTratamiento, t.precio])).toEqual(expect.arrayContaining([[2, 120000], [3, 90000]]));
        expect(res.body.data.total).toBe(210000);
    });

    test('HU-63 esc.2 / RN-14: «Resina» ya está en la cita -> 409', async () => {
        esperarError(await api.post(`/citas/${cita.idCita}/tratamientos`, { tratamientos: [3] }), 409, 'TRATAMIENTO_REPETIDO');
    });

    test('HU-63 esc.3 / RN-12: solo se agregan tratamientos activos -> 409 con uno inactivo', async () => {
        esperarError(await api.post(`/citas/${cita.idCita}/tratamientos`, { tratamientos: [6] }), 409, 'TRATAMIENTO_INACTIVO');
    });

    test('HU-65 esc.1 / FR-017: cada tratamiento con su precio y el total', async () => {
        const res = await api.get(`/citas/${cita.idCita}/tratamientos`);
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({ tratamientos: expect.any(Array), total: 210000 });
        expect(res.body.data.tratamientos).toHaveLength(2);
    });

    test('HU-64 esc.1 / FR-016: quitar uno de dos tratamientos', async () => {
        const res = await api.delete(`/citas/${cita.idCita}/tratamientos/3`, RECEPCION);
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({ eliminado: true });
        expect((await api.get(`/citas/${cita.idCita}/tratamientos`)).body.data.total).toBe(120000);
    });

    test('HU-64 esc.2 / RN-14: el único tratamiento no se quita -> 409; uno no asignado -> 404', async () => {
        esperarError(await api.delete(`/citas/${cita.idCita}/tratamientos/2`, RECEPCION), 409, 'ULTIMO_TRATAMIENTO');
        esperarError(await api.delete(`/citas/${cita.idCita}/tratamientos/4`, RECEPCION), 404, 'TRATAMIENTO_NO_ASIGNADO');
    });
});
