/**
 * Ejecuta la colección de Postman con Newman (C8) de forma reproducible:
 *  1. Recrea dentalcare_test con schema.sql + seed.sql (la colección depende de la semilla).
 *  2. Levanta la API en un puerto libre contra esa base.
 *  3. Corre postman/DentalCare.postman_collection.json con el entorno local, pasando
 *     baseUrl y jwtSecret (JWT_SECRET de BACKEND/.env) por línea de comandos: el secreto
 *     nunca se escribe en los archivos de Postman.
 *
 *   npm run test:postman
 */

const path = require('path');

// Antes de cargar dotenv y la app: base de pruebas y sin logs HTTP.
process.env.DB_NAME = 'dentalcare_test';
process.env.NODE_ENV = 'test';
process.env.FESTIVOS_MODO = 'local'; // spec 008: Newman no depende de la red (Nager.Date se verifica en quickstart)
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const newman = require('newman');
const { cargarScripts } = require('./cargar-bd');

const CARPETA_POSTMAN = path.join(__dirname, '..', '..', 'postman');

async function main() {
    if (!process.env.JWT_SECRET) throw new Error('Falta JWT_SECRET en BACKEND/.env');
    await cargarScripts(process.env.DB_NAME);

    const app = require('../src/config/app');
    const db = require('../src/config/database');
    const servidor = app.listen(0);
    const { port } = servidor.address();

    const cerrar = async (codigo) => {
        servidor.close();
        await db.cerrarConexion();
        process.exit(codigo);
    };

    newman.run(
        {
            collection: path.join(CARPETA_POSTMAN, 'DentalCare.postman_collection.json'),
            environment: path.join(CARPETA_POSTMAN, 'DentalCare.postman_environment.json'),
            envVar: [
                { key: 'baseUrl', value: `http://localhost:${port}/api/v1` },
                { key: 'jwtSecret', value: process.env.JWT_SECRET },
            ],
            reporters: ['cli'],
        },
        (error, resumen) => {
            if (error) {
                console.error('Newman no pudo ejecutar la colección:', error.message);
                return cerrar(1);
            }
            return cerrar(resumen.run.failures.length > 0 ? 1 : 0);
        }
    );
}

main().catch((error) => {
    console.error(error.message);
    process.exit(1);
});
