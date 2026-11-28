/**
 * Clase ConsultaServicio -> tabla CONSULTA_SERVICIO
 * Servicio aplicado dentro de una consulta (tabla intermedia).
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class ConsultaServicio {
    #idConsulta    // id_consulta (number)
    #idServicio    // id_servicio (number)
    #cantidad      // cantidad (number)
    #observaciones // observaciones (string)

    constructor({
        idConsulta = null,
        idServicio = null,
        cantidad = null,
        observaciones = null
    } = {}) {
        this.#idConsulta = idConsulta;
        this.#idServicio = idServicio;
        this.#cantidad = cantidad;
        this.#observaciones = observaciones;
    }

    // ---------- getters y setters ----------

    get idConsulta() {
        return this.#idConsulta;
    }

    set idConsulta(valor) {
        this.#idConsulta = valor;
    }

    get idServicio() {
        return this.#idServicio;
    }

    set idServicio(valor) {
        this.#idServicio = valor;
    }

    get cantidad() {
        return this.#cantidad;
    }

    set cantidad(valor) {
        this.#cantidad = valor;
    }

    get observaciones() {
        return this.#observaciones;
    }

    set observaciones(valor) {
        this.#observaciones = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new ConsultaServicio({
            idConsulta: row.id_consulta,
            idServicio: row.id_servicio,
            cantidad: row.cantidad,
            observaciones: row.observaciones
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idConsulta: this.#idConsulta,
            idServicio: this.#idServicio,
            cantidad: this.#cantidad,
            observaciones: this.#observaciones
        };
    }
}

module.exports = ConsultaServicio;
