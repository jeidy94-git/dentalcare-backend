/**
 * Clase PagoVenta -> tabla PAGO_VENTA
 * Abono (pago) realizado sobre una venta.
 *
 * Los atributos son privados (#) y se leen/modifican con getters y setters.
 * fromRow() convierte una fila de MySQL (snake_case) en un objeto de esta clase.
 * toJSON() devuelve un objeto plano para responder en la API.
 */
class PagoVenta {
    #idPago            // id_pago (number)
    #idVenta           // id_venta (number)
    #idMetodo          // id_metodo (number)
    #montoAbonado      // monto_abonado (number)
    #numeroCuotaActual // numero_cuota_actual (number)
    #fechaPago         // fecha_pago (Date)

    constructor({
        idPago = null,
        idVenta = null,
        idMetodo = null,
        montoAbonado = null,
        numeroCuotaActual = null,
        fechaPago = null
    } = {}) {
        this.#idPago = idPago;
        this.#idVenta = idVenta;
        this.#idMetodo = idMetodo;
        this.#montoAbonado = montoAbonado;
        this.#numeroCuotaActual = numeroCuotaActual;
        this.#fechaPago = fechaPago;
    }

    // ---------- getters y setters ----------

    get idPago() {
        return this.#idPago;
    }

    set idPago(valor) {
        this.#idPago = valor;
    }

    get idVenta() {
        return this.#idVenta;
    }

    set idVenta(valor) {
        this.#idVenta = valor;
    }

    get idMetodo() {
        return this.#idMetodo;
    }

    set idMetodo(valor) {
        this.#idMetodo = valor;
    }

    get montoAbonado() {
        return this.#montoAbonado;
    }

    set montoAbonado(valor) {
        this.#montoAbonado = valor;
    }

    get numeroCuotaActual() {
        return this.#numeroCuotaActual;
    }

    set numeroCuotaActual(valor) {
        this.#numeroCuotaActual = valor;
    }

    get fechaPago() {
        return this.#fechaPago;
    }

    set fechaPago(valor) {
        this.#fechaPago = valor;
    }

    // ---------- conversiones ----------

    /** Crea un objeto a partir de una fila de la base de datos (columnas en snake_case). */
    static fromRow(row) {
        if (!row) return null;
        return new PagoVenta({
            idPago: row.id_pago,
            idVenta: row.id_venta,
            idMetodo: row.id_metodo,
            montoAbonado: row.monto_abonado !== null && row.monto_abonado !== undefined ? Number(row.monto_abonado) : null,
            numeroCuotaActual: row.numero_cuota_actual,
            fechaPago: row.fecha_pago
        });
    }

    /** Objeto plano para la API. */
    toJSON() {
        return {
            idPago: this.#idPago,
            idVenta: this.#idVenta,
            idMetodo: this.#idMetodo,
            montoAbonado: this.#montoAbonado,
            numeroCuotaActual: this.#numeroCuotaActual,
            fechaPago: this.#fechaPago
        };
    }
}

module.exports = PagoVenta;
