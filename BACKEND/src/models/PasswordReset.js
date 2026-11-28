/**
 * Clase PasswordReset -> tabla PASSWORD_RESET
 * Solicitud de recuperación de contraseña.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class PasswordReset {
    #idReset       // id_reset (number)
    #idUsuario     // id_usuario (number)
    #tokenHash     // token_hash (string)
    #expiraEn      // expira_en (Date)
    #usadoEn       // usado_en (Date)
    #fechaCreacion // fecha_creacion (Date)

    constructor({
        idReset = null,
        idUsuario = null,
        tokenHash = null,
        expiraEn = null,
        usadoEn = null,
        fechaCreacion = null
    } = {}) {
        this.#idReset = idReset;
        this.#idUsuario = idUsuario;
        this.#tokenHash = tokenHash;
        this.#expiraEn = expiraEn;
        this.#usadoEn = usadoEn;
        this.#fechaCreacion = fechaCreacion;
    }

    // ---------- getters y setters ----------

    get idReset() {
        return this.#idReset;
    }

    set idReset(valor) {
        this.#idReset = valor;
    }

    get idUsuario() {
        return this.#idUsuario;
    }

    set idUsuario(valor) {
        this.#idUsuario = valor;
    }

    get tokenHash() {
        return this.#tokenHash;
    }

    set tokenHash(valor) {
        this.#tokenHash = valor;
    }

    get expiraEn() {
        return this.#expiraEn;
    }

    set expiraEn(valor) {
        this.#expiraEn = valor;
    }

    get usadoEn() {
        return this.#usadoEn;
    }

    set usadoEn(valor) {
        this.#usadoEn = valor;
    }

    get fechaCreacion() {
        return this.#fechaCreacion;
    }

    set fechaCreacion(valor) {
        this.#fechaCreacion = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new PasswordReset({
            idReset: row.id_reset,
            idUsuario: row.id_usuario,
            tokenHash: row.token_hash,
            expiraEn: row.expira_en,
            usadoEn: row.usado_en,
            fechaCreacion: row.fecha_creacion
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idReset: this.#idReset,
            idUsuario: this.#idUsuario,
            tokenHash: this.#tokenHash,
            expiraEn: this.#expiraEn,
            usadoEn: this.#usadoEn,
            fechaCreacion: this.#fechaCreacion
        };
    }
}

module.exports = PasswordReset;
