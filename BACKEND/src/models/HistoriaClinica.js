/**
 * Clase HistoriaClinica -> tabla HISTORIA_CLINICA
 * Historia clínica de un paciente.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class HistoriaClinica {
    #idHistoria          // id_historia (number)
    #idPaciente          // id_paciente (number)
    #antecedentesMedicos // antecedentes_medicos (string)
    #alergias            // alergias (string)
    #observaciones       // observaciones (string)
    #fechaApertura       // fecha_apertura (Date)

    constructor({
        idHistoria = null,
        idPaciente = null,
        antecedentesMedicos = null,
        alergias = null,
        observaciones = null,
        fechaApertura = null
    } = {}) {
        this.#idHistoria = idHistoria;
        this.#idPaciente = idPaciente;
        this.#antecedentesMedicos = antecedentesMedicos;
        this.#alergias = alergias;
        this.#observaciones = observaciones;
        this.#fechaApertura = fechaApertura;
    }

    // ---------- getters y setters ----------

    get idHistoria() {
        return this.#idHistoria;
    }

    set idHistoria(valor) {
        this.#idHistoria = valor;
    }

    get idPaciente() {
        return this.#idPaciente;
    }

    set idPaciente(valor) {
        this.#idPaciente = valor;
    }

    get antecedentesMedicos() {
        return this.#antecedentesMedicos;
    }

    set antecedentesMedicos(valor) {
        this.#antecedentesMedicos = valor;
    }

    get alergias() {
        return this.#alergias;
    }

    set alergias(valor) {
        this.#alergias = valor;
    }

    get observaciones() {
        return this.#observaciones;
    }

    set observaciones(valor) {
        this.#observaciones = valor;
    }

    get fechaApertura() {
        return this.#fechaApertura;
    }

    set fechaApertura(valor) {
        this.#fechaApertura = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new HistoriaClinica({
            idHistoria: row.id_historia,
            idPaciente: row.id_paciente,
            antecedentesMedicos: row.antecedentes_medicos,
            alergias: row.alergias,
            observaciones: row.observaciones,
            fechaApertura: row.fecha_apertura
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idHistoria: this.#idHistoria,
            idPaciente: this.#idPaciente,
            antecedentesMedicos: this.#antecedentesMedicos,
            alergias: this.#alergias,
            observaciones: this.#observaciones,
            fechaApertura: this.#fechaApertura
        };
    }
}

module.exports = HistoriaClinica;
