/**
 * Esta clase gestiona la conexión a la base de datos por medio de un pool de conexiones.
 * Tiene un atributo que guarda el pool y 4 métodos:
 * 1. abrirConexion(): crea el pool de conexiones a la base de datos.
 * 2. cerrarConexion(): cierra el pool y todas sus conexiones.
 * 3. ejecutarConsulta(sql, parametros): ejecuta una consulta SQL parametrizada.
 * 4. probarConexion(): (opcional) verifica que la base de datos responde.
 *
 * Se exporta UNA sola instancia (todos los servicios comparten el mismo pool).
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');

class Database {
    #pool = null;
    #isConn = false;

    constructor() {}

    get isConn() {
        return this.#isConn;
    }

    /** Crea el pool con los datos del archivo .env (solo la primera vez). */
    abrirConexion() {
        if (this.#pool) return this.#pool;

        this.#pool = mysql.createPool({
            host: process.env.DB_HOST,
            user: process.env.DB_USER,
            password: process.env.DB_PASS,
            port: Number(process.env.DB_PORT) || 3306,
            database: process.env.DB_NAME,
            waitForConnections: true,
            connectionLimit: 10,
            timezone: '-05:00', // America/Bogota
        });
        this.#isConn = true;
        return this.#pool;
    }

    /** Cierra el pool. Útil al apagar el servidor o al terminar un script. */
    async cerrarConexion() {
        if (!this.#pool) return;
        await this.#pool.end();
        this.#pool = null;
        this.#isConn = false;
    }

    /**
     * Ejecuta una consulta SQL. Los valores SIEMPRE van en "parametros" (signos ?),
     * nunca concatenados en el texto del SQL, para evitar inyección SQL.
     * - SELECT -> devuelve un arreglo de filas.
     * - INSERT/UPDATE/DELETE -> devuelve { insertId, affectedRows, ... }.
     */
    async ejecutarConsulta(sql, parametros = []) {
        const pool = this.abrirConexion();
        const [resultado] = await pool.query(sql, parametros);
        return resultado;
    }

    /**
     * Ejecuta varias consultas como UNA transacción (todo o nada).
     * Ejemplo:
     *   await db.transaccion(async (tx) => {
     *       const r = await tx.ejecutarConsulta('INSERT ...', [...]);
     *       await tx.ejecutarConsulta('INSERT ...', [r.insertId]);
     *   });
     * Si algo falla dentro, se hace ROLLBACK y el error se vuelve a lanzar.
     */
    async transaccion(callback) {
        const conexion = await this.abrirConexion().getConnection();
        const tx = {
            ejecutarConsulta: async (sql, parametros = []) => {
                const [resultado] = await conexion.query(sql, parametros);
                return resultado;
            },
        };
        try {
            await conexion.beginTransaction();
            const resultado = await callback(tx);
            await conexion.commit();
            return resultado;
        } catch (error) {
            await conexion.rollback();
            throw error;
        } finally {
            conexion.release();
        }
    }

    /** Devuelve true si la base de datos responde. */
    async probarConexion() {
        try {
            await this.ejecutarConsulta('SELECT 1');
            return true;
        } catch (error) {
            console.error('No se pudo conectar a la base de datos:', error.message);
            return false;
        }
    }
}

module.exports = new Database();
