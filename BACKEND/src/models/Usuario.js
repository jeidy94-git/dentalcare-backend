/**
 * Clase Usuario -> tabla USUARIO
 * Cuenta de acceso al sistema.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Usuario {
    #idUsuario     // id_usuario (number)
    #idRol         // id_rol (number)
    #email         // email (string)
    #passwordHash  // password_hash (string)
    #estado        // estado (string)
    #fechaCreacion // fecha_creacion (Date)

    constructor({
        idUsuario = null,
        idRol = null,
        email = null,
        passwordHash = null,
        estado = null,
        fechaCreacion = null
    } = {}) {
        this.#idUsuario = idUsuario;
        this.#idRol = idRol;
        this.#email = email;
        this.#passwordHash = passwordHash;
        this.#estado = estado;
        this.#fechaCreacion = fechaCreacion;
    }

    // ---------- getters y setters ----------

    get idUsuario() {
        return this.#idUsuario;
    }

    set idUsuario(valor) {
        this.#idUsuario = valor;
    }

    get idRol() {
        return this.#idRol;
    }

    set idRol(valor) {
        this.#idRol = valor;
    }

    get email() {
        return this.#email;
    }

    set email(valor) {
        this.#email = valor;
    }

    get passwordHash() {
        return this.#passwordHash;
    }

    set passwordHash(valor) {
        this.#passwordHash = valor;
    }

    get estado() {
        return this.#estado;
    }

    set estado(valor) {
        this.#estado = valor;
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
        return new Usuario({
            idUsuario: row.id_usuario,
            idRol: row.id_rol,
            email: row.email,
            passwordHash: row.password_hash,
            estado: row.estado,
            fechaCreacion: row.fecha_creacion
        });
    }

    /** Objeto plano para la API. Nunca incluye passwordHash (Principio III de la constitución). */
    toJSON() {
        return {
            idUsuario: this.#idUsuario,
            idRol: this.#idRol,
            email: this.#email,
            estado: this.#estado,
            fechaCreacion: this.#fechaCreacion
        };
    }
}

module.exports = Usuario;
