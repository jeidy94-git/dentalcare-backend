/**
 * Carga schema.sql + seed.sql (raíz del repositorio) en una base de datos.
 *
 *   npm run db:cargar                 -> usa DB_NAME de BACKEND/.env (p. ej. dentalcare_dev)
 *   node scripts/cargar-bd.js otra_bd -> usa la base indicada
 *
 * schema.sql BORRA y vuelve a crear sus tablas: por seguridad se niega a ejecutarse sobre
 * la base v2 con datos (dentalcare_bd). No necesita el cliente `mysql` en el PATH.
 */

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const RAIZ_REPO = path.join(__dirname, '..', '..');
const BASES_PROTEGIDAS = ['dentalcare_bd', 'mysql', 'sys', 'information_schema', 'performance_schema'];

function leerScript(nombre) {
    return fs.readFileSync(path.join(RAIZ_REPO, nombre), 'utf8');
}

/** Crea la base si no existe y ejecuta schema.sql y seed.sql (conexión multipleStatements propia). */
async function cargarScripts(nombreBd) {
    if (!/^[A-Za-z0-9_]+$/.test(nombreBd || '')) {
        throw new Error(`Nombre de base de datos inválido: "${nombreBd}"`);
    }
    if (BASES_PROTEGIDAS.includes(nombreBd.toLowerCase())) {
        throw new Error(`La base "${nombreBd}" está protegida: schema.sql borraría sus tablas. Use dentalcare_dev.`);
    }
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

module.exports = { cargarScripts };

if (require.main === module) {
    const nombreBd = process.argv[2] || process.env.DB_NAME;
    cargarScripts(nombreBd)
        .then(() => console.log(`Base "${nombreBd}" cargada con schema.sql + seed.sql`))
        .catch((error) => {
            console.error(`No se pudo cargar la base: ${error.message}`);
            process.exit(1);
        });
}
