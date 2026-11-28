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

    // Apagado ordenado: deja de recibir peticiones y cierra el pool de MySQL.
    const apagar = (senal) => {
        console.log(`\n${senal} recibido. Cerrando servidor...`);
        if (temporizador) clearInterval(temporizador);
        servidor.close(async () => {
            await db.cerrarConexion();
            process.exit(0);
        });
    };
    process.on('SIGINT', () => apagar('SIGINT'));
    process.on('SIGTERM', () => apagar('SIGTERM'));
}

iniciar();
