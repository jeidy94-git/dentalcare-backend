/**
 * Clase Personal -> tabla PERSONAL
 * Persona del equipo de trabajo del centro.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Personal {
    #idPersonal      // id_personal (number)
    #idUsuario       // id_usuario (number)
    #tipoDocumento   // tipo_documento (string)
    #numeroDocumento // numero_documento (string)
    #nombres         // nombres (string)
    #apellidos       // apellidos (string)
    #cargo           // cargo (string)
    #telefono        // telefono (string)

    constructor({
        idPersonal = null,
        idUsuario = null,
        tipoDocumento = null,
        numeroDocumento = null,
        nombres = null,
        apellidos = null,
        cargo = null,
        telefono = null
    } = {}) {
        this.#idPersonal = idPersonal;
        this.#idUsuario = idUsuario;
        this.#tipoDocumento = tipoDocumento;
        this.#numeroDocumento = numeroDocumento;
        this.#nombres = nombres;
        this.#apellidos = apellidos;
        this.#cargo = cargo;
        this.#telefono = telefono;
    }

    // ---------- getters y setters ----------

    get idPersonal() {
        return this.#idPersonal;
    }

    set idPersonal(valor) {
        this.#idPersonal = valor;
    }

    get idUsuario() {
        return this.#idUsuario;
    }

    set idUsuario(valor) {
        this.#idUsuario = valor;
    }

    get tipoDocumento() {
        return this.#tipoDocumento;
    }

    set tipoDocumento(valor) {
        this.#tipoDocumento = valor;
    }

    get numeroDocumento() {
        return this.#numeroDocumento;
    }

    set numeroDocumento(valor) {
        this.#numeroDocumento = valor;
    }

    get nombres() {
        return this.#nombres;
    }

    set nombres(valor) {
        this.#nombres = valor;
    }

    get apellidos() {
        return this.#apellidos;
    }

    set apellidos(valor) {
        this.#apellidos = valor;
    }

    get cargo() {
        return this.#cargo;
    }

    set cargo(valor) {
        this.#cargo = valor;
    }

    get telefono() {
        return this.#telefono;
    }

    set telefono(valor) {
        this.#telefono = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Personal({
            idPersonal: row.id_personal,
            idUsuario: row.id_usuario,
            tipoDocumento: row.tipo_documento,
            numeroDocumento: row.numero_documento,
            nombres: row.nombres,
            apellidos: row.apellidos,
            cargo: row.cargo,
            telefono: row.telefono
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idPersonal: this.#idPersonal,
            idUsuario: this.#idUsuario,
            tipoDocumento: this.#tipoDocumento,
            numeroDocumento: this.#numeroDocumento,
            nombres: this.#nombres,
            apellidos: this.#apellidos,
            cargo: this.#cargo,
            telefono: this.#telefono
        };
    }
}

module.exports = Personal;
