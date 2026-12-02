/** correo.service · modos consola/smtp (spec 003 · FR-008, FR-010 · research R-06). */
const enviados = [];
jest.mock('nodemailer', () => ({
    createTransport: jest.fn(() => ({ sendMail: jest.fn(async (m) => enviados.push(m)) })),
}));

const nodemailer = require('nodemailer');
const correo = require('../../src/services/correo.service');

const MENSAJE = { para: 'paciente@x.co', asunto: 'Prueba', texto: 'Hola' };
const entornoOriginal = { ...process.env };

afterEach(() => {
    process.env = { ...entornoOriginal };
    correo.vaciarBandeja();
    correo.reiniciarTransporte();
    enviados.length = 0;
    jest.clearAllMocks();
});

describe('correo.service (R-06)', () => {
    test('FR-008: en modo consola (por defecto) guarda el mensaje en la bandeja y no usa SMTP', async () => {
        delete process.env.CORREO_MODO;
        await correo.enviar(MENSAJE);
        expect(correo.bandeja()).toEqual([expect.objectContaining({ para: 'paciente@x.co', asunto: 'Prueba', texto: 'Hola' })]);
        expect(nodemailer.createTransport).not.toHaveBeenCalled();
    });

    test('FR-010: en modo smtp envía con nodemailer usando SMTP_* y CORREO_REMITENTE', async () => {
        Object.assign(process.env, {
            CORREO_MODO: 'smtp', SMTP_HOST: 'smtp.x.co', SMTP_PORT: '465', SMTP_SEGURO: 'true', SMTP_USER: 'u', SMTP_PASS: 'p',
            CORREO_REMITENTE: 'DentalCare <no@x.co>',
        });
        await correo.enviar(MENSAJE);
        expect(nodemailer.createTransport).toHaveBeenCalledWith({ host: 'smtp.x.co', port: 465, secure: true, auth: { user: 'u', pass: 'p' } });
        expect(enviados).toEqual([{ from: 'DentalCare <no@x.co>', to: 'paciente@x.co', subject: 'Prueba', text: 'Hola' }]);
        expect(correo.bandeja()).toEqual([]);
    });

    test('smtp sin SMTP_HOST -> error de configuración', async () => {
        Object.assign(process.env, { CORREO_MODO: 'smtp', SMTP_HOST: '' });
        await expect(correo.enviar(MENSAJE)).rejects.toThrow(/SMTP_HOST/);
    });

    test('modo desconocido -> error de configuración', async () => {
        process.env.CORREO_MODO = 'paloma';
        await expect(correo.enviar(MENSAJE)).rejects.toThrow(/CORREO_MODO/);
    });
});
