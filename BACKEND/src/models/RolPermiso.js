/**
 * Clase RolPermiso -> tabla ROL_PERMISO
 * Relación entre un rol y un permiso (tabla intermedia).
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class RolPermiso {
    #idRol     // id_rol (number)
    #idPermiso // id_permiso (number)

    constructor({
        idRol = null,
        idPermiso = null
    } = {}) {
        this.#idRol = idRol;
        this.#idPermiso = idPermiso;
    }

    // ---------- getters y setters ----------

    get idRol() {
        return this.#idRol;
    }

    set idRol(valor) {
        this.#idRol = valor;
    }

    get idPermiso() {
        return this.#idPermiso;
    }

    set idPermiso(valor) {
        this.#idPermiso = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new RolPermiso({
            idRol: row.id_rol,
            idPermiso: row.id_permiso
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idRol: this.#idRol,
            idPermiso: this.#idPermiso
        };
    }
}

module.exports = RolPermiso;
