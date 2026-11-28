/**
 * Servicio del Tablero de indicadores (spec 012-tablero-indicadores · HU-94 a HU-99).
 * Solo lectura: calcula los indicadores con consultas agregadas.
 *
 * RN-24 Los indicadores excluyen las citas canceladas (los cobros anulados no existen aún en la BD).
 * Fechas en formato 'YYYY-MM-DD'; si no se envían, se usa la fecha del servidor (America/Bogota).
 *
 * OJO: no hay tablas de insumos (FR-005) y VENTA no está ligada al especialista, así que
 * "pagos por especialista" (FR-006) no se puede calcular con la base actual.
 */

const db = require('../config/database');
const { Validador } = require('../utils/validacion');

class TableroService {
    /** Citas completadas en el día por especialista, marcando el de mayor cantidad (FR-001). */
    async tratamientosDelDiaPorEspecialista(fecha = null) {
        const dia = this.#fecha(fecha);
        const filas = await db.ejecutarConsulta(
            `SELECT e.id_especialista, CONCAT(p.nombres, ' ', p.apellidos) AS especialista, COUNT(*) AS total
               FROM CITA c
               JOIN ESPECIALISTA e ON e.id_especialista = c.id_especialista
               JOIN PERSONAL p     ON p.id_personal = e.id_personal
              WHERE c.estado_cita = 'COMPLETADA' AND DATE(c.fecha_hora) = ?
              GROUP BY e.id_especialista, especialista
              ORDER BY total DESC`,
            [dia]
        );
        const maximo = filas.length ? Number(filas[0].total) : 0;
        return filas.map((f) => ({
            idEspecialista: f.id_especialista,
            especialista: f.especialista,
            total: Number(f.total),
            esMayor: Number(f.total) === maximo,
        }));
    }

    /** Los N servicios más vendidos del mes por cantidad, con su ingreso (FR-002). */
    async serviciosMasVendidos(anio, mes, limite = 5) {
        const { desde, hasta } = this.#rangoMes(anio, mes);
        const filas = await db.ejecutarConsulta(
            `SELECT s.id_servicio, s.nombre_servicio, COUNT(*) AS cantidad, SUM(v.monto_total) AS ingreso
               FROM VENTA v JOIN SERVICIO s ON s.id_servicio = v.id_servicio
              WHERE v.fecha_venta >= ? AND v.fecha_venta < ?
              GROUP BY s.id_servicio, s.nombre_servicio
              ORDER BY cantidad DESC, ingreso DESC
              LIMIT ?`,
            [desde, hasta, Number(limite)]
        );
        return filas.map((f) => ({
            idServicio: f.id_servicio, nombreServicio: f.nombre_servicio, cantidad: Number(f.cantidad), ingreso: Number(f.ingreso),
        }));
    }

    /** Total recaudado en el día por método de pago (FR-003). */
    async recaudoDelDiaPorMetodo(fecha = null) {
        const dia = this.#fecha(fecha);
        const filas = await db.ejecutarConsulta(
            `SELECT m.id_metodo, m.nombre_metodo, COALESCE(SUM(pv.monto_abonado), 0) AS total
               FROM METODO_PAGO m
               LEFT JOIN PAGO_VENTA pv ON pv.id_metodo = m.id_metodo AND DATE(pv.fecha_pago) = ?
              GROUP BY m.id_metodo, m.nombre_metodo
              ORDER BY total DESC`,
            [dia]
        );
        const detalle = filas.map((f) => ({ idMetodo: f.id_metodo, nombreMetodo: f.nombre_metodo, total: Number(f.total) }));
        return { fecha: dia, detalle, total: detalle.reduce((s, f) => s + f.total, 0) };
    }

    /** Servicios activos (FR-004). */
    async serviciosActivos() {
        const filas = await db.ejecutarConsulta(
            "SELECT id_servicio, nombre_servicio, precio_base FROM SERVICIO WHERE estado = 'ACTIVO' ORDER BY nombre_servicio");
        return filas.map((f) => ({ idServicio: f.id_servicio, nombreServicio: f.nombre_servicio, precioBase: Number(f.precio_base) }));
    }

    /** Resumen del mes seleccionado (FR-006) con indicador "sinDatos" (FR-007). */
    async resumenMes(anio, mes) {
        const { desde, hasta } = this.#rangoMes(anio, mes);
        const [ventas] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS cantidad, COALESCE(SUM(monto_total), 0) AS facturado, COALESCE(SUM(saldo_pendiente), 0) AS saldo
               FROM VENTA WHERE fecha_venta >= ? AND fecha_venta < ?`,
            [desde, hasta]
        );
        const [pagos] = await db.ejecutarConsulta(
            'SELECT COALESCE(SUM(monto_abonado), 0) AS recaudado FROM PAGO_VENTA WHERE fecha_pago >= ? AND fecha_pago < ?',
            [desde, hasta]
        );
        const citas = await db.ejecutarConsulta(
            `SELECT estado_cita, COUNT(*) AS total FROM CITA
              WHERE fecha_hora >= ? AND fecha_hora < ? AND estado_cita <> 'CANCELADA'
              GROUP BY estado_cita`,
            [desde, hasta]
        );
        const pagosPorMetodo = await db.ejecutarConsulta(
            `SELECT m.nombre_metodo, SUM(pv.monto_abonado) AS total
               FROM PAGO_VENTA pv JOIN METODO_PAGO m ON m.id_metodo = pv.id_metodo
              WHERE pv.fecha_pago >= ? AND pv.fecha_pago < ?
              GROUP BY m.nombre_metodo ORDER BY total DESC`,
            [desde, hasta]
        );
        const serviciosMasVendidos = await this.serviciosMasVendidos(anio, mes);

        const resumen = {
            anio: Number(anio),
            mes: Number(mes),
            cobros: Number(ventas.cantidad),
            totalFacturado: Number(ventas.facturado),
            totalRecaudado: Number(pagos.recaudado),
            saldoPendiente: Number(ventas.saldo),
            citasPorEstado: Object.fromEntries(citas.map((c) => [c.estado_cita, Number(c.total)])),
            pagosPorMetodo: pagosPorMetodo.map((p) => ({ nombreMetodo: p.nombre_metodo, total: Number(p.total) })),
            serviciosMasVendidos,
        };
        resumen.sinDatos = resumen.cobros === 0 && resumen.totalRecaudado === 0 && citas.length === 0;
        return resumen;
    }

    // ------------------------------------------------------------------ privados

    #fecha(fecha) {
        if (!fecha) {
            const d = new Date();
            const dos = (n) => String(n).padStart(2, '0');
            return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
        }
        new Validador().fecha('fecha', fecha).validar();
        return fecha;
    }

    #rangoMes(anio, mes) {
        new Validador().entero('anio', anio, { min: 2000, max: 2100 }).entero('mes', mes, { min: 1, max: 12 }).validar();
        const a = Number(anio);
        const m = Number(mes);
        const siguiente = m === 12 ? `${a + 1}-01-01` : `${a}-${String(m + 1).padStart(2, '0')}-01`;
        return { desde: `${a}-${String(m).padStart(2, '0')}-01`, hasta: siguiente };
    }
}

module.exports = new TableroService();
