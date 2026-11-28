/**
 * Clase Odontograma -> tabla ODONTOGRAMA
 * Registro del odontograma: hallazgo en una cara de un diente.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Odontograma {
    #idOdontograma     // id_odontograma (number)
    #idHistoria        // id_historia (number)
    #idDiente          // id_diente (number)
    #caraDiente        // cara_diente (string)
    #diagnostico       // diagnostico (string)
    #estadoTratamiento // estado_tratamiento (string)
    #fechaRegistro     // fecha_registro (Date)

    constructor({
        idOdontograma = null,
        idHistoria = null,
        idDiente = null,
        caraDiente = null,
        diagnostico = null,
        estadoTratamiento = null,
        fechaRegistro = null
    } = {}) {
        this.#idOdontograma = idOdontograma;
        this.#idHistoria = idHistoria;
        this.#idDiente = idDiente;
        this.#caraDiente = caraDiente;
        this.#diagnostico = diagnostico;
        this.#estadoTratamiento = estadoTratamiento;
        this.#fechaRegistro = fechaRegistro;
    }

    // ---------- getters y setters ----------

    get idOdontograma() {
        return this.#idOdontograma;
    }

    set idOdontograma(valor) {
        this.#idOdontograma = valor;
    }

    get idHistoria() {
        return this.#idHistoria;
    }

    set idHistoria(valor) {
        this.#idHistoria = valor;
    }

    get idDiente() {
        return this.#idDiente;
    }

    set idDiente(valor) {
        this.#idDiente = valor;
    }

    get caraDiente() {
        return this.#caraDiente;
    }

    set caraDiente(valor) {
        this.#caraDiente = valor;
    }

    get diagnostico() {
        return this.#diagnostico;
    }

    set diagnostico(valor) {
        this.#diagnostico = valor;
    }

    get estadoTratamiento() {
        return this.#estadoTratamiento;
    }

    set estadoTratamiento(valor) {
        this.#estadoTratamiento = valor;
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
        return new Odontograma({
            idOdontograma: row.id_odontograma,
            idHistoria: row.id_historia,
            idDiente: row.id_diente,
            caraDiente: row.cara_diente,
            diagnostico: row.diagnostico,
            estadoTratamiento: row.estado_tratamiento,
            fechaRegistro: row.fecha_registro
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idOdontograma: this.#idOdontograma,
            idHistoria: this.#idHistoria,
            idDiente: this.#idDiente,
            caraDiente: this.#caraDiente,
            diagnostico: this.#diagnostico,
            estadoTratamiento: this.#estadoTratamiento,
            fechaRegistro: this.#fechaRegistro
        };
    }
}

module.exports = Odontograma;
