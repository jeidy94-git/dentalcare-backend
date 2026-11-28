/**
 * Clase Permiso -> tabla PERMISO
 * Permiso del sistema que se asigna a los roles.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Permiso {
    #idPermiso     // id_permiso (number)
    #nombrePermiso // nombre_permiso (string)
    #descripcion   // descripcion (string)

    constructor({
        idPermiso = null,
        nombrePermiso = null,
        descripcion = null
    } = {}) {
        this.#idPermiso = idPermiso;
        this.#nombrePermiso = nombrePermiso;
        this.#descripcion = descripcion;
    }

    // ---------- getters y setters ----------

    get idPermiso() {
        return this.#idPermiso;
    }

    set idPermiso(valor) {
        this.#idPermiso = valor;
    }

    get nombrePermiso() {
        return this.#nombrePermiso;
    }

    set nombrePermiso(valor) {
        this.#nombrePermiso = valor;
    }

    get descripcion() {
        return this.#descripcion;
    }

    set descripcion(valor) {
        this.#descripcion = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Permiso({
            idPermiso: row.id_permiso,
            nombrePermiso: row.nombre_permiso,
            descripcion: row.descripcion
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idPermiso: this.#idPermiso,
            nombrePermiso: this.#nombrePermiso,
            descripcion: this.#descripcion
        };
    }
}

module.exports = Permiso;
