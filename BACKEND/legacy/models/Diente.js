/**
 * Clase Diente -> tabla DIENTE
 * Diente del catálogo (numeración FDI).
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Diente {
    #idDiente      // id_diente (number)
    #numeroFdi     // numero_fdi (number)
    #nombreDiente  // nombre_diente (string)
    #cuadrante     // cuadrante (number)
    #tipoDenticion // tipo_denticion (string)
    #imagenUrl     // imagen_url (string)

    constructor({
        idDiente = null,
        numeroFdi = null,
        nombreDiente = null,
        cuadrante = null,
        tipoDenticion = null,
        imagenUrl = null
    } = {}) {
        this.#idDiente = idDiente;
        this.#numeroFdi = numeroFdi;
        this.#nombreDiente = nombreDiente;
        this.#cuadrante = cuadrante;
        this.#tipoDenticion = tipoDenticion;
        this.#imagenUrl = imagenUrl;
    }

    // ---------- getters y setters ----------

    get idDiente() {
        return this.#idDiente;
    }

    set idDiente(valor) {
        this.#idDiente = valor;
    }

    get numeroFdi() {
        return this.#numeroFdi;
    }

    set numeroFdi(valor) {
        this.#numeroFdi = valor;
    }

    get nombreDiente() {
        return this.#nombreDiente;
    }

    set nombreDiente(valor) {
        this.#nombreDiente = valor;
    }

    get cuadrante() {
        return this.#cuadrante;
    }

    set cuadrante(valor) {
        this.#cuadrante = valor;
    }

    get tipoDenticion() {
        return this.#tipoDenticion;
    }

    set tipoDenticion(valor) {
        this.#tipoDenticion = valor;
    }

    get imagenUrl() {
        return this.#imagenUrl;
    }

    set imagenUrl(valor) {
        this.#imagenUrl = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Diente({
            idDiente: row.id_diente,
            numeroFdi: row.numero_fdi,
            nombreDiente: row.nombre_diente,
            cuadrante: row.cuadrante,
            tipoDenticion: row.tipo_denticion,
            imagenUrl: row.imagen_url
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idDiente: this.#idDiente,
            numeroFdi: this.#numeroFdi,
            nombreDiente: this.#nombreDiente,
            cuadrante: this.#cuadrante,
            tipoDenticion: this.#tipoDenticion,
            imagenUrl: this.#imagenUrl
        };
    }
}

module.exports = Diente;
