/**
 * Clase NovedadOperativa -> tabla NOVEDAD_OPERATIVA
 * Novedad operativa del personal (incapacidad, permiso, ...).
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class NovedadOperativa {
    #idNovedad     // id_novedad (number)
    #idPersonal    // id_personal (number)
    #tipoNovedad   // tipo_novedad (string)
    #descripcion   // descripcion (string)
    #fechaRegistro // fecha_registro (Date)

    constructor({
        idNovedad = null,
        idPersonal = null,
        tipoNovedad = null,
        descripcion = null,
        fechaRegistro = null
    } = {}) {
        this.#idNovedad = idNovedad;
        this.#idPersonal = idPersonal;
        this.#tipoNovedad = tipoNovedad;
        this.#descripcion = descripcion;
        this.#fechaRegistro = fechaRegistro;
    }

    // ---------- getters y setters ----------

    get idNovedad() {
        return this.#idNovedad;
    }

    set idNovedad(valor) {
        this.#idNovedad = valor;
    }

    get idPersonal() {
        return this.#idPersonal;
    }

    set idPersonal(valor) {
        this.#idPersonal = valor;
    }

    get tipoNovedad() {
        return this.#tipoNovedad;
    }

    set tipoNovedad(valor) {
        this.#tipoNovedad = valor;
    }

    get descripcion() {
        return this.#descripcion;
    }

    set descripcion(valor) {
        this.#descripcion = valor;
    }

    get fechaRegistro() {
        return this.#fechaRegistro;
    }

    set fechaRegistro(valor) {
        this.#fechaRegistro = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new NovedadOperativa({
            idNovedad: row.id_novedad,
            idPersonal: row.id_personal,
            tipoNovedad: row.tipo_novedad,
            descripcion: row.descripcion,
            fechaRegistro: row.fecha_registro
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idNovedad: this.#idNovedad,
            idPersonal: this.#idPersonal,
            tipoNovedad: this.#tipoNovedad,
            descripcion: this.#descripcion,
            fechaRegistro: this.#fechaRegistro
        };
    }
}

module.exports = NovedadOperativa;
