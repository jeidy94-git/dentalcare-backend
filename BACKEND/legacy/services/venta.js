/**
 * Servicio de Cobros (VENTA) y abonos (PAGO_VENTA) (spec 010-cobros-pagos · HU-78 a HU-93).
 *
 * Reglas:
 *  FR-002 El total lo calcula el servidor (precio vigente del servicio - descuento); el descuento
 *         no puede superar el precio.
 *  RN-10 / RN-12 Paciente activo y servicio activo.
 *  RN-21 Un abono no puede superar el saldo; el cobro queda PAGADO cuando el saldo llega a cero
 *        (saldo_pendiente y estado_venta los calcula la propia base de datos).
 *  RN-22 Un cobro no se elimina (no hay método eliminar).
 *
 * OJO: la tabla VENTA actual tiene un solo servicio por cobro, no está ligada a la cita y no tiene
 * columnas para anulación, descuento ni cuota inicial; tampoco hay tabla de cuotas. La anulación
 * (FR-012), el cronograma de cuotas (FR-017 a FR-019) y la mora (FR-023, FR-024) necesitan esos cambios.
 */

const db = require('../config/database');
const Venta = require('../models/Venta');
const PagoVenta = require('../models/PagoVenta');
const ErrorNegocio = require('../utils/ErrorNegocio');
const pacienteService = require('./paciente');
const servicioService = require('./servicio');
const logAuditoria = require('./logAuditoria');
const { Validador, paginar } = require('../utils/validacion');

const MODALIDADES = ['CONTADO', 'CREDITO'];
const MAX_CUOTAS = 12; // HU-86 (TBD-04)

const SELECT_VENTA = `
    SELECT v.*, CONCAT(pa.nombres, ' ', pa.apellidos) AS nombre_paciente, pa.numero_documento, s.nombre_servicio
      FROM VENTA v
      JOIN PACIENTE pa ON pa.id_paciente = v.id_paciente
      JOIN SERVICIO s  ON s.id_servicio = v.id_servicio`;

class VentaService {
    // ------------------------------------------------------------------ consultas

    /** Lista paginada; filtros: { idPaciente, estado, modalidad, desde, hasta, q, page, limit } (FR-009, FR-011). */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.idPaciente) { condiciones.push('v.id_paciente = ?'); parametros.push(filtros.idPaciente); }
        if (filtros.estado) { condiciones.push('v.estado_venta = ?'); parametros.push(String(filtros.estado).toUpperCase()); }
        if (filtros.modalidad) { condiciones.push('v.modalidad_pago = ?'); parametros.push(String(filtros.modalidad).toUpperCase()); }
        if (filtros.desde) { condiciones.push('v.fecha_venta >= ?'); parametros.push(filtros.desde); }
        if (filtros.hasta) { condiciones.push('v.fecha_venta < DATE_ADD(?, INTERVAL 1 DAY)'); parametros.push(filtros.hasta); }
        if (filtros.q) {
            condiciones.push(`(CONCAT(pa.nombres, ' ', pa.apellidos) LIKE ? OR pa.numero_documento LIKE ? OR v.id_venta = ?)`);
            parametros.push(`%${filtros.q}%`, `%${filtros.q}%`, Number(filtros.q) || 0);
        }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS total FROM VENTA v JOIN PACIENTE pa ON pa.id_paciente = v.id_paciente ${where}`, parametros);
        const filas = await db.ejecutarConsulta(
            `${SELECT_VENTA} ${where} ORDER BY v.fecha_venta DESC, v.id_venta DESC LIMIT ? OFFSET ?`, [...parametros, limit, offset]);

        return { data: filas.map((f) => this.#aObjeto(f)), meta: { page, limit, total: Number(total) } };
    }

    async obtenerPorId(idVenta) {
        const filas = await db.ejecutarConsulta('SELECT * FROM VENTA WHERE id_venta = ?', [idVenta]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'VENTA_NO_EXISTE', `No existe el cobro ${idVenta}`);
        }
        return Venta.fromRow(filas[0]);
    }

    /** Detalle con los pagos realizados (FR-010). */
    async obtenerDetalle(idVenta) {
        const filas = await db.ejecutarConsulta(`${SELECT_VENTA} WHERE v.id_venta = ?`, [idVenta]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'VENTA_NO_EXISTE', `No existe el cobro ${idVenta}`);
        }
        const pagos = await this.listarPagos(idVenta);
        const venta = this.#aObjeto(filas[0]);
        return {
            ...venta,
            pagos,
            cuotasPagadas: pagos.length,
            cuotasRestantes: Math.max(0, venta.numeroCuotas - pagos.length),
        };
    }

    async listarPagos(idVenta) {
        const filas = await db.ejecutarConsulta(
            `SELECT pv.*, m.nombre_metodo
               FROM PAGO_VENTA pv JOIN METODO_PAGO m ON m.id_metodo = pv.id_metodo
              WHERE pv.id_venta = ?
              ORDER BY pv.fecha_pago, pv.id_pago`,
            [idVenta]
        );
        return filas.map((f) => ({ ...PagoVenta.fromRow(f).toJSON(), nombreMetodo: f.nombre_metodo }));
    }

    // ------------------------------------------------------------------ escritura

    /**
     * Registra un cobro (HU-78) y, si se envía, su primer pago, todo en una transacción.
     * datos: { idPaciente, idServicio, descuento = 0, modalidadPago: CONTADO | CREDITO,
     *          numeroCuotas (CREDITO: 1–12), pagoInicial: { idMetodo, monto } (opcional) }
     */
    async crear(datos, idUsuario = null) {
        const modalidad = String(datos.modalidadPago ?? '').toUpperCase();
        const v = new Validador()
            .entero('idPaciente', datos.idPaciente)
            .entero('idServicio', datos.idServicio)
            .numero('descuento', datos.descuento ?? 0, { min: 0 })
            .enLista('modalidadPago', modalidad, MODALIDADES);
        if (modalidad === 'CREDITO') v.entero('numeroCuotas', datos.numeroCuotas, { min: 1, max: MAX_CUOTAS });
        v.validar();

        await pacienteService.validarActivo(datos.idPaciente);
        const servicio = await servicioService.validarActivo(datos.idServicio);

        const descuento = Number(datos.descuento ?? 0);
        const total = Math.round((servicio.precioBase - descuento) * 100) / 100;
        if (total <= 0) {
            throw new ErrorNegocio(422, 'VALIDACION', 'El descuento no puede ser igual o mayor que el precio',
                { descuento: `Debe ser menor que ${servicio.precioBase}` });
        }
        const numeroCuotas = modalidad === 'CREDITO' ? Number(datos.numeroCuotas) : 1;

        const idVenta = await db.transaccion(async (tx) => {
            const r = await tx.ejecutarConsulta(
                `INSERT INTO VENTA (id_paciente, id_servicio, monto_total, monto_pagado, modalidad_pago, numero_cuotas)
                 VALUES (?, ?, ?, 0, ?, ?)`,
                [datos.idPaciente, datos.idServicio, total, modalidad, numeroCuotas]
            );
            if (datos.pagoInicial) {
                await this.#insertarPago(tx, r.insertId, datos.pagoInicial);
            }
            return r.insertId;
        });

        await logAuditoria.registrar(idUsuario, 'INSERT', 'VENTA', `Cobro ${idVenta} por ${total} al paciente ${datos.idPaciente}`);
        return this.obtenerDetalle(idVenta);
    }

    /** Registra un abono (HU-88). datos: { idMetodo, monto } */
    async registrarAbono(idVenta, datos, idUsuario = null) {
        await db.transaccion((tx) => this.#insertarPago(tx, idVenta, datos));
        await logAuditoria.registrar(idUsuario, 'INSERT', 'PAGO_VENTA', `Abono de ${datos.monto} al cobro ${idVenta}`);
        return this.obtenerDetalle(idVenta);
    }

    // ------------------------------------------------------------------ privados

    /** Inserta un pago dentro de la transacción "tx", validando que no supere el saldo (RN-21). */
    async #insertarPago(tx, idVenta, pago) {
        new Validador()
            .entero('idMetodo', pago.idMetodo)
            .numero('monto', pago.monto, { min: 0.01 })
            .validar();
        const monto = Math.round(Number(pago.monto) * 100) / 100;

        const metodo = await tx.ejecutarConsulta('SELECT 1 FROM METODO_PAGO WHERE id_metodo = ?', [pago.idMetodo]);
        if (metodo.length === 0) {
            throw new ErrorNegocio(422, 'METODO_NO_EXISTE', 'El método de pago no existe', { idMetodo: 'No existe' });
        }

        // FOR UPDATE: bloquea el cobro para que dos abonos simultáneos no superen el saldo
        const filas = await tx.ejecutarConsulta(
            'SELECT monto_total, monto_pagado, numero_cuotas FROM VENTA WHERE id_venta = ? FOR UPDATE', [idVenta]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'VENTA_NO_EXISTE', `No existe el cobro ${idVenta}`);
        }
        const saldo = Number(filas[0].monto_total) - Number(filas[0].monto_pagado);
        if (saldo <= 0) {
            throw new ErrorNegocio(409, 'VENTA_PAGADA', 'El cobro ya está pagado');
        }
        if (monto > saldo) {
            throw new ErrorNegocio(409, 'ABONO_MAYOR_AL_SALDO', `El abono (${monto}) supera el saldo pendiente (${saldo})`,
                { monto: `Máximo ${saldo}` });
        }

        const [{ pagos }] = await tx.ejecutarConsulta('SELECT COUNT(*) AS pagos FROM PAGO_VENTA WHERE id_venta = ?', [idVenta]);
        const numeroCuota = Math.min(Number(pagos) + 1, Number(filas[0].numero_cuotas));

        await tx.ejecutarConsulta(
            'INSERT INTO PAGO_VENTA (id_venta, id_metodo, monto_abonado, numero_cuota_actual) VALUES (?, ?, ?, ?)',
            [idVenta, pago.idMetodo, monto, numeroCuota]
        );
        await tx.ejecutarConsulta('UPDATE VENTA SET monto_pagado = monto_pagado + ? WHERE id_venta = ?', [monto, idVenta]);
    }

    #aObjeto(fila) {
        return {
            ...Venta.fromRow(fila).toJSON(),
            nombrePaciente: fila.nombre_paciente,
            documentoPaciente: fila.numero_documento,
            nombreServicio: fila.nombre_servicio,
        };
    }
}

module.exports = new VentaService();
