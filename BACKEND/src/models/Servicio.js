/**
 * Clase Servicio -> tabla SERVICIO
 * Servicio o tratamiento que ofrece el centro.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Servicio {
    #idServicio     // id_servicio (number)
    #codigoServicio // codigo_servicio (string)
    #nombreServicio // nombre_servicio (string)
    #descripcion    // descripcion (string)
    #precioBase     // precio_base (number)
    #estado         // estado (string)

    constructor({
        idServicio = null,
        codigoServicio = null,
        nombreServicio = null,
        descripcion = null,
        precioBase = null,
        estado = null
    } = {}) {
        this.#idServicio = idServicio;
        this.#codigoServicio = codigoServicio;
        this.#nombreServicio = nombreServicio;
        this.#descripcion = descripcion;
        this.#precioBase = precioBase;
        this.#estado = estado;
    }

    // ---------- getters y setters ----------

    get idServicio() {
        return this.#idServicio;
    }

    set idServicio(valor) {
        this.#idServicio = valor;
    }

    get codigoServicio() {
        return this.#codigoServicio;
    }

    set codigoServicio(valor) {
        this.#codigoServicio = valor;
    }

    get nombreServicio() {
        return this.#nombreServicio;
    }

    set nombreServicio(valor) {
        this.#nombreServicio = valor;
    }

    get descripcion() {
        return this.#descripcion;
    }

    set descripcion(valor) {
        this.#descripcion = valor;
    }

    get precioBase() {
        return this.#precioBase;
    }

    set precioBase(valor) {
        this.#precioBase = valor;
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
        return new Servicio({
            idServicio: row.id_servicio,
            codigoServicio: row.codigo_servicio,
            nombreServicio: row.nombre_servicio,
            descripcion: row.descripcion,
            precioBase: row.precio_base !== null && row.precio_base !== undefined ? Number(row.precio_base) : null,
            estado: row.estado
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idServicio: this.#idServicio,
            codigoServicio: this.#codigoServicio,
            nombreServicio: this.#nombreServicio,
            descripcion: this.#descripcion,
            precioBase: this.#precioBase,
            estado: this.#estado
        };
    }
}

module.exports = Servicio;
