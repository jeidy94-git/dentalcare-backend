/**
 * Clase Paciente -> tabla PACIENTE
 * Paciente del centro odontológico.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Paciente {
    #idPaciente      // id_paciente (number)
    #idUsuario       // id_usuario (number)
    #tipoDocumento   // tipo_documento (string)
    #numeroDocumento // numero_documento (string)
    #nombres         // nombres (string)
    #apellidos       // apellidos (string)
    #fechaNacimiento // fecha_nacimiento (Date)
    #genero          // genero (string)
    #telefono        // telefono (string)
    #email           // email (string)
    #departamento    // departamento (string)
    #municipio       // municipio (string)
    #direccion       // direccion (string)
    #epsAseguradora  // eps_aseguradora (string)
    #fechaRegistro   // fecha_registro (Date)

    constructor({
        idPaciente = null,
        idUsuario = null,
        tipoDocumento = null,
        numeroDocumento = null,
        nombres = null,
        apellidos = null,
        fechaNacimiento = null,
        genero = null,
        telefono = null,
        email = null,
        departamento = null,
        municipio = null,
        direccion = null,
        epsAseguradora = null,
        fechaRegistro = null
    } = {}) {
        this.#idPaciente = idPaciente;
        this.#idUsuario = idUsuario;
        this.#tipoDocumento = tipoDocumento;
        this.#numeroDocumento = numeroDocumento;
        this.#nombres = nombres;
        this.#apellidos = apellidos;
        this.#fechaNacimiento = fechaNacimiento;
        this.#genero = genero;
        this.#telefono = telefono;
        this.#email = email;
        this.#departamento = departamento;
        this.#municipio = municipio;
        this.#direccion = direccion;
        this.#epsAseguradora = epsAseguradora;
        this.#fechaRegistro = fechaRegistro;
    }

    // ---------- getters y setters ----------

    get idPaciente() {
        return this.#idPaciente;
    }

    set idPaciente(valor) {
        this.#idPaciente = valor;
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

    get fechaNacimiento() {
        return this.#fechaNacimiento;
    }

    set fechaNacimiento(valor) {
        this.#fechaNacimiento = valor;
    }

    get genero() {
        return this.#genero;
    }

    set genero(valor) {
        this.#genero = valor;
    }

    get telefono() {
        return this.#telefono;
    }

    set telefono(valor) {
        this.#telefono = valor;
    }

    get email() {
        return this.#email;
    }

    set email(valor) {
        this.#email = valor;
    }

    get departamento() {
        return this.#departamento;
    }

    set departamento(valor) {
        this.#departamento = valor;
    }

    get municipio() {
        return this.#municipio;
    }

    set municipio(valor) {
        this.#municipio = valor;
    }

    get direccion() {
        return this.#direccion;
    }

    set direccion(valor) {
        this.#direccion = valor;
    }

    get epsAseguradora() {
        return this.#epsAseguradora;
    }

    set epsAseguradora(valor) {
        this.#epsAseguradora = valor;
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
        return new Paciente({
            idPaciente: row.id_paciente,
            idUsuario: row.id_usuario,
            tipoDocumento: row.tipo_documento,
            numeroDocumento: row.numero_documento,
            nombres: row.nombres,
            apellidos: row.apellidos,
            fechaNacimiento: row.fecha_nacimiento,
            genero: row.genero,
            telefono: row.telefono,
            email: row.email,
            departamento: row.departamento,
            municipio: row.municipio,
            direccion: row.direccion,
            epsAseguradora: row.eps_aseguradora,
            fechaRegistro: row.fecha_registro
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idPaciente: this.#idPaciente,
            idUsuario: this.#idUsuario,
            tipoDocumento: this.#tipoDocumento,
            numeroDocumento: this.#numeroDocumento,
            nombres: this.#nombres,
            apellidos: this.#apellidos,
            fechaNacimiento: this.#fechaNacimiento,
            genero: this.#genero,
            telefono: this.#telefono,
            email: this.#email,
            departamento: this.#departamento,
            municipio: this.#municipio,
            direccion: this.#direccion,
            epsAseguradora: this.#epsAseguradora,
            fechaRegistro: this.#fechaRegistro
        };
    }
}

module.exports = Paciente;
