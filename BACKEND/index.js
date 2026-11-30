/**
 * Punto de entrada de DentalCare API.
 * Carga las variables de entorno, verifica la base de datos y levanta el servidor HTTP.
 * La configuración de Express vive en src/config/app.js (así las pruebas usan la app sin abrir un puerto).
 */

require('dotenv').config({ path: require('path').join(__dirname, '.env'), quiet: true });

const app = require('./src/config/app');
const db = require('./src/config/database');

const PORT = Number(process.env.PORT || process.env.APP_PORT) || 3000;

async function iniciar() {
    const conectado = await db.probarConexion();
    if (!conectado) {
        console.warn('⚠ El servidor arranca sin conexión a MySQL. Revise las variables DB_* del archivo .env');
    }

    const servidor = app.listen(PORT, () => {
        console.log(`DentalCare API escuchando en http://localhost:${PORT}/api/v1`);
    });

    // Spec 008 · HU-70: recordatorios cada hora si RECORDATORIOS_ACTIVOS=true (o use npm run recordatorios).
    let temporizador = null;
    if (String(process.env.RECORDATORIOS_ACTIVOS).toLowerCase() === 'true') {
        const { enviarPendientes } = require('./src/services/recordatorio.service');
        const pasada = () =>
            enviarPendientes()
                .then((r) => r.revisadas && console.log(`[recordatorios] ${r.enviados} enviados, ${r.fallidos} fallidos`))
                .catch((error) => console.error('[recordatorios]', error.message));
        pasada();
        temporizador = setInterval(pasada, 60 * 60 * 1000);
        temporizador.unref();
        console.log('Recordatorios de citas activos (cada hora).');
    }

    // Spec 010 · HU-88 / FR-024: cuotas vencidas y planes en mora cada hora si CARTERA_ACTIVA=true
    // (la pasada es idempotente; o use npm run cartera una vez al día).
    let temporizadorCartera = null;
    if (String(process.env.CARTERA_ACTIVA).toLowerCase() === 'true') {
        const cartera = require('./src/services/cartera.service');
        const pasada = () =>
            cartera
                .actualizarMora()
                .then((r) => (r.cuotasVencidas || r.planesEnMora) && console.log(`[cartera] ${r.cuotasVencidas} cuotas vencidas, ${r.planesEnMora} planes en mora`))
                .catch((error) => console.error('[cartera]', error.message));
        pasada();
        temporizadorCartera = setInterval(pasada, 60 * 60 * 1000);
        temporizadorCartera.unref();
        console.log('Cartera activa: mora de cuotas (cada hora).');
    }

    // Apagado ordenado: deja de recibir peticiones y cierra el pool de MySQL.
    const apagar = (senal) => {
        console.log(`\n${senal} recibido. Cerrando servidor...`);
        if (temporizador) clearInterval(temporizador);
        if (temporizadorCartera) clearInterval(temporizadorCartera);
        servidor.close(async () => {
            await db.cerrarConexion();
            process.exit(0);
        });
    };
    process.on('SIGINT', () => apagar('SIGINT'));
    process.on('SIGTERM', () => apagar('SIGTERM'));
}

iniciar();
