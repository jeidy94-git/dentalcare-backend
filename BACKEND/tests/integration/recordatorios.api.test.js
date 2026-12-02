/** Recordatorios contra MySQL real (spec 008 · HU-70, FR-024, FR-025): ventana SQL y estado en la agenda. */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const correo = require('../../src/services/correo.service');
const { enviarPendientes } = require('../../src/services/recordatorio.service');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { proximoDiaHabil } = require('../helpers/fechas');
const { inicioDe } = require('../../src/utils/fechas');

const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const LUNES = proximoDiaHabil(1);
const HORA_MS = 3600 * 1000;

let cita;
beforeAll(async () => {
    await recrearBaseDePruebas();
    cita = (await request(app).post('/api/v1/citas').set(...RECEPCION)
        .send({ idPaciente: 1, idEspecialista: 1, fecha: LUNES, horaInicio: '09:00', tratamientos: [1] })).body.data;
    correo.vaciarBandeja();
});
afterAll(async () => {
    await db.cerrarConexion();
});

const estado = async (id) => (await request(app).get(`/api/v1/citas/${id}`).set(...RECEPCION)).body.data.recordatorio;

describe('US15 · recordatorio 24 horas antes (HU-70)', () => {
    test('FR-024: fuera de la ventana (48 h antes) no envía nada', async () => {
        const r = await enviarPendientes(new Date(inicioDe(LUNES, '09:00').getTime() - 48 * HORA_MS));
        expect(r.enviados).toBe(0);
        expect(await estado(cita.idCita)).toBe('PENDIENTE');
    });

    test('HU-70 esc.1 / FR-024: 24 h antes envía el correo una sola vez y la agenda lo muestra ENVIADO', async () => {
        const ahora = new Date(inicioDe(LUNES, '09:00').getTime() - 24 * HORA_MS);
        expect(await enviarPendientes(ahora)).toEqual({ revisadas: 1, enviados: 1, fallidos: 0 });
        expect(correo.bandeja()).toEqual([expect.objectContaining({ para: 'andres.galvis@gmail.com', asunto: expect.stringMatching(/recordatorio/i) })]);
        expect(await estado(cita.idCita)).toBe('ENVIADO');
        expect((await enviarPendientes(ahora)).revisadas).toBe(0);
    });

    test('HU-70 esc.2 / FR-025: con 3 intentos fallidos la agenda la marca FALLIDO para que recepción llame', async () => {
        await db.ejecutarConsulta('UPDATE CITA SET recordatorio_enviado = 0, recordatorio_intentos = 3 WHERE id_cita = ?', [cita.idCita]);
        expect(await estado(cita.idCita)).toBe('FALLIDO');
        expect((await enviarPendientes(new Date(inicioDe(LUNES, '09:00').getTime() - 24 * HORA_MS))).revisadas).toBe(0);
    });
});
