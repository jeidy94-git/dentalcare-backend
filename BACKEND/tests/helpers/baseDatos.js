/**
 * Base de datos de las pruebas de integración (research R-08).
 * Crea `dentalcare_test` si no existe y la recarga con schema.sql + seed.sql de la raíz del repositorio.
 * Usa una conexión propia con multipleStatements (solo en pruebas; la app nunca la habilita).
 */

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env'), quiet: true });

const BD_PRUEBAS = 'dentalcare_test';
const RAIZ_REPO = path.join(__dirname, '..', '..', '..');

function leerScript(nombre) {
    return fs.readFileSync(path.join(RAIZ_REPO, nombre), 'utf8');
}

/** Ejecuta schema.sql y seed.sql sobre la base indicada (la crea si no existe). */
async function cargarScripts(nombreBd) {
    const conexion = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASS,
        port: Number(process.env.DB_PORT) || 3306,
        multipleStatements: true,
    });
    try {
        await conexion.query(
            `CREATE DATABASE IF NOT EXISTS \`${nombreBd}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`
        );
        await conexion.query(`USE \`${nombreBd}\``);
        await conexion.query(leerScript('schema.sql'));
        await conexion.query(leerScript('seed.sql'));
    } finally {
        await conexion.end();
    }
}

/** Deja `dentalcare_test` exactamente como la semilla. Llamar en beforeAll de cada archivo de integración. */
async function recrearBaseDePruebas() {
    await cargarScripts(BD_PRUEBAS);
}

module.exports = { BD_PRUEBAS, cargarScripts, recrearBaseDePruebas };
