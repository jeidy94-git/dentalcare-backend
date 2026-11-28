/**
 * Clase Venta -> tabla VENTA
 * Venta (cobro) de un servicio a un paciente.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class Venta {
    #idVenta        // id_venta (number)
    #idPaciente     // id_paciente (number)
    #idServicio     // id_servicio (number)
    #montoTotal     // monto_total (number)
    #montoPagado    // monto_pagado (number)
    #saldoPendiente // saldo_pendiente (number) - calculado por la BD
    #modalidadPago  // modalidad_pago (string)
    #numeroCuotas   // numero_cuotas (number)
    #estadoVenta    // estado_venta (string) - calculado por la BD
    #fechaVenta     // fecha_venta (Date)

    constructor({
        idVenta = null,
        idPaciente = null,
        idServicio = null,
        montoTotal = null,
        montoPagado = null,
        saldoPendiente = null,
        modalidadPago = null,
        numeroCuotas = null,
        estadoVenta = null,
        fechaVenta = null
    } = {}) {
        this.#idVenta = idVenta;
        this.#idPaciente = idPaciente;
        this.#idServicio = idServicio;
        this.#montoTotal = montoTotal;
        this.#montoPagado = montoPagado;
        this.#saldoPendiente = saldoPendiente;
        this.#modalidadPago = modalidadPago;
        this.#numeroCuotas = numeroCuotas;
        this.#estadoVenta = estadoVenta;
        this.#fechaVenta = fechaVenta;
    }

    // ---------- getters y setters ----------

    get idVenta() {
        return this.#idVenta;
    }

    set idVenta(valor) {
        this.#idVenta = valor;
    }

    get idPaciente() {
        return this.#idPaciente;
    }

    set idPaciente(valor) {
        this.#idPaciente = valor;
    }

    get idServicio() {
        return this.#idServicio;
    }

    set idServicio(valor) {
        this.#idServicio = valor;
    }

    get montoTotal() {
        return this.#montoTotal;
    }

    set montoTotal(valor) {
        this.#montoTotal = valor;
    }

    get montoPagado() {
        return this.#montoPagado;
    }

    set montoPagado(valor) {
        this.#montoPagado = valor;
    }

    get saldoPendiente() {
        return this.#saldoPendiente;
    }

    get modalidadPago() {
        return this.#modalidadPago;
    }

    set modalidadPago(valor) {
        this.#modalidadPago = valor;
    }

    get numeroCuotas() {
        return this.#numeroCuotas;
    }

    set numeroCuotas(valor) {
        this.#numeroCuotas = valor;
    }

    get estadoVenta() {
        return this.#estadoVenta;
    }

    get fechaVenta() {
        return this.#fechaVenta;
    }

    set fechaVenta(valor) {
        this.#fechaVenta = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new Venta({
            idVenta: row.id_venta,
            idPaciente: row.id_paciente,
            idServicio: row.id_servicio,
            montoTotal: row.monto_total !== null && row.monto_total !== undefined ? Number(row.monto_total) : null,
            montoPagado: row.monto_pagado !== null && row.monto_pagado !== undefined ? Number(row.monto_pagado) : null,
            saldoPendiente: row.saldo_pendiente !== null && row.saldo_pendiente !== undefined ? Number(row.saldo_pendiente) : null,
            modalidadPago: row.modalidad_pago,
            numeroCuotas: row.numero_cuotas,
            estadoVenta: row.estado_venta,
            fechaVenta: row.fecha_venta
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idVenta: this.#idVenta,
            idPaciente: this.#idPaciente,
            idServicio: this.#idServicio,
            montoTotal: this.#montoTotal,
            montoPagado: this.#montoPagado,
            saldoPendiente: this.#saldoPendiente,
            modalidadPago: this.#modalidadPago,
            numeroCuotas: this.#numeroCuotas,
            estadoVenta: this.#estadoVenta,
            fechaVenta: this.#fechaVenta
        };
    }
}

module.exports = Venta;
