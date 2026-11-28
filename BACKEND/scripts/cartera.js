/**
 * Pasada diaria de cartera (spec 010 · HU-88, FR-024): marca las cuotas vencidas y los planes en mora.
 * Uso: npm run cartera   (para el programador de tareas del sistema operativo, una vez al día).
 * Es idempotente. Con CARTERA_ACTIVA=true el servidor (index.js) ya la repite cada hora, y
 * GET /api/v1/cuotas también la ejecuta antes de listar.
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env'), quiet: true });

const db = require('../src/config/database');
const cartera = require('../src/services/cartera.service');

cartera
    .actualizarMora()
    .then((r) => console.log(`Cartera: ${r.cuotasVencidas} cuotas pasaron a VENCIDA, ${r.planesEnMora} planes pasaron a EN_MORA.`))
    .catch((error) => {
        console.error('Error al actualizar la cartera:', error.message);
        process.exitCode = 1;
    })
    .finally(() => db.cerrarConexion());
