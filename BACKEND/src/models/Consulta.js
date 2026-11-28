/**
 * Clase Consulta -> tabla CONSULTA
 * Consulta realizada a partir de una cita.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Consulta {
    #idConsulta             // id_consulta (number)
    #idCita                 // id_cita (number)
    #motivoConsulta         // motivo_consulta (string)
    #diagnostico            // diagnostico (string)
    #procedimientoRealizado // procedimiento_realizado (string)
    #prescripcionMedica     // prescripcion_medica (string)
    #fechaConsulta          // fecha_consulta (Date)

    constructor({
        idConsulta = null,
        idCita = null,
        motivoConsulta = null,
        diagnostico = null,
        procedimientoRealizado = null,
        prescripcionMedica = null,
        fechaConsulta = null
    } = {}) {
        this.#idConsulta = idConsulta;
        this.#idCita = idCita;
        this.#motivoConsulta = motivoConsulta;
        this.#diagnostico = diagnostico;
        this.#procedimientoRealizado = procedimientoRealizado;
        this.#prescripcionMedica = prescripcionMedica;
        this.#fechaConsulta = fechaConsulta;
    }

    // ---------- getters y setters ----------

    get idConsulta() {
        return this.#idConsulta;
    }

    set idConsulta(valor) {
        this.#idConsulta = valor;
    }

    get idCita() {
        return this.#idCita;
    }

    set idCita(valor) {
        this.#idCita = valor;
    }

    get motivoConsulta() {
        return this.#motivoConsulta;
    }

    set motivoConsulta(valor) {
        this.#motivoConsulta = valor;
    }

    get diagnostico() {
        return this.#diagnostico;
    }

    set diagnostico(valor) {
        this.#diagnostico = valor;
    }

    get procedimientoRealizado() {
        return this.#procedimientoRealizado;
    }

    set procedimientoRealizado(valor) {
        this.#procedimientoRealizado = valor;
    }

    get prescripcionMedica() {
        return this.#prescripcionMedica;
    }

    set prescripcionMedica(valor) {
        this.#prescripcionMedica = valor;
    }

    get fechaConsulta() {
        return this.#fechaConsulta;
    }

    set fechaConsulta(valor) {
        this.#fechaConsulta = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Consulta({
            idConsulta: row.id_consulta,
            idCita: row.id_cita,
            motivoConsulta: row.motivo_consulta,
            diagnostico: row.diagnostico,
            procedimientoRealizado: row.procedimiento_realizado,
            prescripcionMedica: row.prescripcion_medica,
            fechaConsulta: row.fecha_consulta
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idConsulta: this.#idConsulta,
            idCita: this.#idCita,
            motivoConsulta: this.#motivoConsulta,
            diagnostico: this.#diagnostico,
            procedimientoRealizado: this.#procedimientoRealizado,
            prescripcionMedica: this.#prescripcionMedica,
            fechaConsulta: this.#fechaConsulta
        };
    }
}

module.exports = Consulta;
