/**
 * Clase LogAuditoria -> tabla LOG_AUDITORIA
 * Registro de bitácora de acciones de los usuarios.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class LogAuditoria {
    #idLog         // id_log (number)
    #idUsuario     // id_usuario (number)
    #accion        // accion (string)
    #tablaAfectada // tabla_afectada (string)
    #detalles      // detalles (string)
    #fechaEvento   // fecha_evento (Date)

    constructor({
        idLog = null,
        idUsuario = null,
        accion = null,
        tablaAfectada = null,
        detalles = null,
        fechaEvento = null
    } = {}) {
        this.#idLog = idLog;
        this.#idUsuario = idUsuario;
        this.#accion = accion;
        this.#tablaAfectada = tablaAfectada;
        this.#detalles = detalles;
        this.#fechaEvento = fechaEvento;
    }

    // ---------- getters y setters ----------

    get idLog() {
        return this.#idLog;
    }

    set idLog(valor) {
        this.#idLog = valor;
    }

    get idUsuario() {
        return this.#idUsuario;
    }

    set idUsuario(valor) {
        this.#idUsuario = valor;
    }

    get accion() {
        return this.#accion;
    }

    set accion(valor) {
        this.#accion = valor;
    }

    get tablaAfectada() {
        return this.#tablaAfectada;
    }

    set tablaAfectada(valor) {
        this.#tablaAfectada = valor;
    }

    get detalles() {
        return this.#detalles;
    }

    set detalles(valor) {
        this.#detalles = valor;
    }

    get fechaEvento() {
        return this.#fechaEvento;
    }

    set fechaEvento(valor) {
        this.#fechaEvento = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new LogAuditoria({
            idLog: row.id_log,
            idUsuario: row.id_usuario,
            accion: row.accion,
            tablaAfectada: row.tabla_afectada,
            detalles: row.detalles,
            fechaEvento: row.fecha_evento
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idLog: this.#idLog,
            idUsuario: this.#idUsuario,
            accion: this.#accion,
            tablaAfectada: this.#tablaAfectada,
            detalles: this.#detalles,
            fechaEvento: this.#fechaEvento
        };
    }
}

module.exports = LogAuditoria;
