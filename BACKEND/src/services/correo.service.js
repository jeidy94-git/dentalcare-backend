/**
 * Servicio de correo (spec 003 · FR-008, FR-010 · research R-06).
 *
 *   CORREO_MODO=consola (por defecto): guarda el mensaje en una bandeja en memoria (la leen las pruebas)
 *                                      y lo escribe en la consola, salvo con NODE_ENV=test. SOLO desarrollo.
 *   CORREO_MODO=smtp:                  envía con nodemailer (dependencia opcional permitida por la
 *                                      constitución) usando SMTP_HOST/PORT/SEGURO/USER/PASS.
 */

const REMITENTE_POR_DEFECTO = 'DentalCare <no-responder@dentalcare.local>';

const bandejaMemoria = [];
let transporte = null;

const modo = () => String(process.env.CORREO_MODO || 'consola').trim().toLowerCase();
const remitente = () => process.env.CORREO_REMITENTE || REMITENTE_POR_DEFECTO;

function obtenerTransporte() {
    if (transporte) return transporte;
    if (!process.env.SMTP_HOST) {
        throw new Error('CORREO_MODO=smtp requiere SMTP_HOST en el archivo .env');
    }
    // Carga diferida: nodemailer solo se necesita en modo smtp.
    const nodemailer = require('nodemailer');
    transporte = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT) || 587,
        secure: String(process.env.SMTP_SEGURO).toLowerCase() === 'true',
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
    return transporte;
}

/** Envía (o simula) un correo de texto plano. */
async function enviar({ para, asunto, texto }) {
    const actual = modo();
    if (actual === 'consola') {
        const mensaje = { de: remitente(), para, asunto, texto, fecha: new Date().toISOString() };
        bandejaMemoria.push(mensaje);
        if (process.env.NODE_ENV !== 'test') {
            console.log(`\n[correo · modo consola] Para: ${para}\nAsunto: ${asunto}\n${texto}\n`);
        }
        return { modo: 'consola' };
    }
    if (actual === 'smtp') {
        await obtenerTransporte().sendMail({ from: remitente(), to: para, subject: asunto, text: texto });
        return { modo: 'smtp' };
    }
    throw new Error(`CORREO_MODO desconocido: "${actual}" (use consola o smtp)`);
}

/** Copia de los mensajes enviados en modo consola (pruebas). */
function bandeja() {
    return [...bandejaMemoria];
}

function vaciarBandeja() {
    bandejaMemoria.length = 0;
}

/** Olvida el transporte SMTP creado (pruebas o cambio de configuración). */
function reiniciarTransporte() {
    transporte = null;
}

module.exports = { enviar, bandeja, vaciarBandeja, reiniciarTransporte };
