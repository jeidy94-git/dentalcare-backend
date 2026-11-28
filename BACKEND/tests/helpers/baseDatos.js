/**
 * Base de datos de las pruebas de integración (research R-08).
 * Crea `dentalcare_test` si no existe y la recarga con schema.sql + seed.sql
 * (misma rutina que `npm run db:cargar`).
 */

const { cargarScripts } = require('../../scripts/cargar-bd');

const BD_PRUEBAS = 'dentalcare_test';

/** Deja `dentalcare_test` exactamente como la semilla. Llamar en beforeAll de cada bloque de integración. */
async function recrearBaseDePruebas() {
    await cargarScripts(BD_PRUEBAS);
}

module.exports = { BD_PRUEBAS, cargarScripts, recrearBaseDePruebas };
