/**
 * Clase Horario -> tabla HORARIO
 * Franja de atención semanal de un especialista.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Horario {
    #idHorario      // id_horario (number)
    #idEspecialista // id_especialista (number)
    #diaSemana      // dia_semana (string)
    #horaInicio     // hora_inicio (string)
    #horaFin        // hora_fin (string)

    constructor({
        idHorario = null,
        idEspecialista = null,
        diaSemana = null,
        horaInicio = null,
        horaFin = null
    } = {}) {
        this.#idHorario = idHorario;
        this.#idEspecialista = idEspecialista;
        this.#diaSemana = diaSemana;
        this.#horaInicio = horaInicio;
        this.#horaFin = horaFin;
    }

    // ---------- getters y setters ----------

    get idHorario() {
        return this.#idHorario;
    }

    set idHorario(valor) {
        this.#idHorario = valor;
    }

    get idEspecialista() {
        return this.#idEspecialista;
    }

    set idEspecialista(valor) {
        this.#idEspecialista = valor;
    }

    get diaSemana() {
        return this.#diaSemana;
    }

    set diaSemana(valor) {
        this.#diaSemana = valor;
    }

    get horaInicio() {
        return this.#horaInicio;
    }

    set horaInicio(valor) {
        this.#horaInicio = valor;
    }

    get horaFin() {
        return this.#horaFin;
    }

    set horaFin(valor) {
        this.#horaFin = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Horario({
            idHorario: row.id_horario,
            idEspecialista: row.id_especialista,
            diaSemana: row.dia_semana,
            horaInicio: row.hora_inicio,
            horaFin: row.hora_fin
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idHorario: this.#idHorario,
            idEspecialista: this.#idEspecialista,
            diaSemana: this.#diaSemana,
            horaInicio: this.#horaInicio,
            horaFin: this.#horaFin
        };
    }
}

module.exports = Horario;
