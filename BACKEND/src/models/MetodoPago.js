/**
 * Clase MetodoPago -> tabla METODO_PAGO
 * Método de pago disponible (efectivo, tarjeta, ...).
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class MetodoPago {
    #idMetodo     // id_metodo (number)
    #nombreMetodo // nombre_metodo (string)
    #descripcion  // descripcion (string)

    constructor({
        idMetodo = null,
        nombreMetodo = null,
        descripcion = null
    } = {}) {
        this.#idMetodo = idMetodo;
        this.#nombreMetodo = nombreMetodo;
        this.#descripcion = descripcion;
    }

    // ---------- getters y setters ----------

    get idMetodo() {
        return this.#idMetodo;
    }

    set idMetodo(valor) {
        this.#idMetodo = valor;
    }

    get nombreMetodo() {
        return this.#nombreMetodo;
    }

    set nombreMetodo(valor) {
        this.#nombreMetodo = valor;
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
        return new MetodoPago({
            idMetodo: row.id_metodo,
            nombreMetodo: row.nombre_metodo,
            descripcion: row.descripcion
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idMetodo: this.#idMetodo,
            nombreMetodo: this.#nombreMetodo,
            descripcion: this.#descripcion
        };
    }
}

module.exports = MetodoPago;
