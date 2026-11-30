/**
 * Recordatorio por correo 24 horas antes de la cita (spec 008 · HU-70, FR-024, FR-025 · research R-11).
 *
 * Una pasada toma las citas PENDIENTES que empiezan en (ahora + 23 h, ahora + 25 h] sin recordatorio
 * enviado y con menos de 3 intentos. Reintenta hasta completar 3; si no lo logra, la cita queda con
 * 3 intentos (la agenda la muestra como `recordatorio: 'FALLIDO'` para que la recepción llame).
 * La ejecutan `npm run recordatorios` o el servidor cada hora con RECORDATORIOS_ACTIVOS=true.
 */

const citaModel = require('../models/cita.model');
const correo = require('./correo.service');
const { textoSqlBogota } = require('../utils/fechas');

const HORA_MS = 60 * 60 * 1000;
const MAX_INTENTOS = 3;

const esperar = (ms) => (ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve());

function mensaje(cita) {
    const direccion = process.env.CONSULTORIO_DIRECCION || 'la sede de DentalCare';
    const especialista = `${cita.especialista.nombre} ${cita.especialista.apellido}`;
    return {
        para: cita.correoPaciente,
        asunto: 'Recordatorio de su cita en DentalCare',
        texto: [
            `Hola, ${cita.paciente.nombre}:`,
            '',
            `Le recordamos su cita del ${cita.fecha} a las ${cita.horaInicio} con ${especialista}.`,
            `Dirección: ${direccion}.`,
            '',
            'Si no puede asistir, ingrese al portal para cancelar o reprogramar con al menos 24 horas de anticipación,',
            'o llame al consultorio.',
        ].join('\n'),
    };
}

/** Una pasada. Devuelve { revisadas, enviados, fallidos }. */
async function enviarPendientes(ahora = new Date()) {
    const desde = textoSqlBogota(new Date(ahora.getTime() + 23 * HORA_MS));
    const hasta = textoSqlBogota(new Date(ahora.getTime() + 25 * HORA_MS));
    const citas = await citaModel.pendientesDeRecordatorio(desde, hasta);
    const espera = Number(process.env.RECORDATORIO_ESPERA_MS ?? 2000);
    const resumen = { revisadas: citas.length, enviados: 0, fallidos: 0 };

    for (const cita of citas) {
        let intentos = cita.recordatorioIntentos;
        let enviado = false;
        while (!enviado && intentos < MAX_INTENTOS && cita.correoPaciente) {
            intentos += 1;
            try {
                await correo.enviar(mensaje(cita));
                enviado = true;
            } catch (error) {
                if (process.env.NODE_ENV !== 'test') console.warn(`[recordatorios] Cita ${cita.idCita}, intento ${intentos}: ${error.message}`);
                if (intentos < MAX_INTENTOS) await esperar(espera);
            }
        }
        await citaModel.marcarRecordatorio(cita.idCita, { enviado, intentos: enviado ? intentos : MAX_INTENTOS });
        if (enviado) resumen.enviados += 1;
        else resumen.fallidos += 1;
    }
    return resumen;
}

module.exports = { enviarPendientes, mensaje };
