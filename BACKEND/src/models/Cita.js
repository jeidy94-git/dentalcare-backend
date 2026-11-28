/**
 * Clase Cita -> tabla CITA
 * Cita agendada de un paciente con un especialista para un servicio.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Cita {
    #idCita              // id_cita (number)
    #idPaciente          // id_paciente (number)
    #idEspecialista      // id_especialista (number)
    #idServicio          // id_servicio (number)
    #fechaHora           // fecha_hora (Date)
    #motivo              // motivo (string)
    #estadoCita          // estado_cita (string)
    #recordatorioEnviado // recordatorio_enviado (boolean)
    #mensajeAlerta       // mensaje_alerta (string)
    #fechaCreacion       // fecha_creacion (Date)

    constructor({
        idCita = null,
        idPaciente = null,
        idEspecialista = null,
        idServicio = null,
        fechaHora = null,
        motivo = null,
        estadoCita = null,
        recordatorioEnviado = null,
        mensajeAlerta = null,
        fechaCreacion = null
    } = {}) {
        this.#idCita = idCita;
        this.#idPaciente = idPaciente;
        this.#idEspecialista = idEspecialista;
        this.#idServicio = idServicio;
        this.#fechaHora = fechaHora;
        this.#motivo = motivo;
        this.#estadoCita = estadoCita;
        this.#recordatorioEnviado = recordatorioEnviado;
        this.#mensajeAlerta = mensajeAlerta;
        this.#fechaCreacion = fechaCreacion;
    }

    // ---------- getters y setters ----------

    get idCita() {
        return this.#idCita;
    }

    set idCita(valor) {
        this.#idCita = valor;
    }

    get idPaciente() {
        return this.#idPaciente;
    }

    set idPaciente(valor) {
        this.#idPaciente = valor;
    }

    get idEspecialista() {
        return this.#idEspecialista;
    }

    set idEspecialista(valor) {
        this.#idEspecialista = valor;
    }

    get idServicio() {
        return this.#idServicio;
    }

    set idServicio(valor) {
        this.#idServicio = valor;
    }

    get fechaHora() {
        return this.#fechaHora;
    }

    set fechaHora(valor) {
        this.#fechaHora = valor;
    }

    get motivo() {
        return this.#motivo;
    }

    set motivo(valor) {
        this.#motivo = valor;
    }

    get estadoCita() {
        return this.#estadoCita;
    }

    set estadoCita(valor) {
        this.#estadoCita = valor;
    }

    get recordatorioEnviado() {
        return this.#recordatorioEnviado;
    }

    set recordatorioEnviado(valor) {
        this.#recordatorioEnviado = valor;
    }

    get mensajeAlerta() {
        return this.#mensajeAlerta;
    }

    set mensajeAlerta(valor) {
        this.#mensajeAlerta = valor;
    }

    get fechaCreacion() {
        return this.#fechaCreacion;
    }

    set fechaCreacion(valor) {
        this.#fechaCreacion = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Cita({
            idCita: row.id_cita,
            idPaciente: row.id_paciente,
            idEspecialista: row.id_especialista,
            idServicio: row.id_servicio,
            fechaHora: row.fecha_hora,
            motivo: row.motivo,
            estadoCita: row.estado_cita,
            recordatorioEnviado: Boolean(row.recordatorio_enviado),
            mensajeAlerta: row.mensaje_alerta,
            fechaCreacion: row.fecha_creacion
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idCita: this.#idCita,
            idPaciente: this.#idPaciente,
            idEspecialista: this.#idEspecialista,
            idServicio: this.#idServicio,
            fechaHora: this.#fechaHora,
            motivo: this.#motivo,
            estadoCita: this.#estadoCita,
            recordatorioEnviado: this.#recordatorioEnviado,
            mensajeAlerta: this.#mensajeAlerta,
            fechaCreacion: this.#fechaCreacion
        };
    }
}

module.exports = Cita;
