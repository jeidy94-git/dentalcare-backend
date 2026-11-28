/**
 * Clase Rol -> tabla ROL
 * Rol del sistema (Administrador, Recepcionista, Especialista, Paciente).
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Rol {
    #idRol       // id_rol (number)
    #nombreRol   // nombre_rol (string)
    #descripcion // descripcion (string)
    #estado      // estado (string)

    constructor({
        idRol = null,
        nombreRol = null,
        descripcion = null,
        estado = null
    } = {}) {
        this.#idRol = idRol;
        this.#nombreRol = nombreRol;
        this.#descripcion = descripcion;
        this.#estado = estado;
    }

    // ---------- getters y setters ----------

    get idRol() {
        return this.#idRol;
    }

    set idRol(valor) {
        this.#idRol = valor;
    }

    get nombreRol() {
        return this.#nombreRol;
    }

    set nombreRol(valor) {
        this.#nombreRol = valor;
    }

    get descripcion() {
        return this.#descripcion;
    }

    set descripcion(valor) {
        this.#descripcion = valor;
    }

    get estado() {
        return this.#estado;
    }

    set estado(valor) {
        this.#estado = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Rol({
            idRol: row.id_rol,
            nombreRol: row.nombre_rol,
            descripcion: row.descripcion,
            estado: row.estado
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idRol: this.#idRol,
            nombreRol: this.#nombreRol,
            descripcion: this.#descripcion,
            estado: this.#estado
        };
    }
}

module.exports = Rol;
