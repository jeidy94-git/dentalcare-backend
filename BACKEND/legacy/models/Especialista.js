/**
 * Clase Especialista -> tabla ESPECIALISTA
 * Especialista del centro (extiende los datos de PERSONAL).
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Especialista {
    #idEspecialista // id_especialista (number)
    #idPersonal     // id_personal (number)
    #especialidad   // especialidad (string)
    #registroMedico // registro_medico (string)

    constructor({
        idEspecialista = null,
        idPersonal = null,
        especialidad = null,
        registroMedico = null
    } = {}) {
        this.#idEspecialista = idEspecialista;
        this.#idPersonal = idPersonal;
        this.#especialidad = especialidad;
        this.#registroMedico = registroMedico;
    }

    // ---------- getters y setters ----------

    get idEspecialista() {
        return this.#idEspecialista;
    }

    set idEspecialista(valor) {
        this.#idEspecialista = valor;
    }

    get idPersonal() {
        return this.#idPersonal;
    }

    set idPersonal(valor) {
        this.#idPersonal = valor;
    }

    get especialidad() {
        return this.#especialidad;
    }

    set especialidad(valor) {
        this.#especialidad = valor;
    }

    get registroMedico() {
        return this.#registroMedico;
    }

    set registroMedico(valor) {
        this.#registroMedico = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Especialista({
            idEspecialista: row.id_especialista,
            idPersonal: row.id_personal,
            especialidad: row.especialidad,
            registroMedico: row.registro_medico
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idEspecialista: this.#idEspecialista,
            idPersonal: this.#idPersonal,
            especialidad: this.#especialidad,
            registroMedico: this.#registroMedico
        };
    }
}

module.exports = Especialista;
