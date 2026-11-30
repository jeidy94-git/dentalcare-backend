/**
 * Una pasada de recordatorios de citas (spec 008 · HU-70, FR-024, FR-025).
 * Uso: npm run recordatorios   (para el programador de tareas del sistema operativo, cada hora).
 * Con RECORDATORIOS_ACTIVOS=true el servidor (index.js) ya la repite cada hora: no programe ambas.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });

const db = require('../src/config/database');
const { enviarPendientes } = require('../src/services/recordatorio.service');

enviarPendientes()
    .then((r) => console.log(`Recordatorios: ${r.revisadas} citas revisadas, ${r.enviados} enviados, ${r.fallidos} fallidos.`))
    .catch((error) => {
        console.error('Error al enviar los recordatorios:', error.message);
        process.exitCode = 1;
    })
    .finally(() => db.cerrarConexion());
