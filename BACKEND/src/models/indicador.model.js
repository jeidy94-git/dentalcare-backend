/**
 * Consultas agregadas del tablero (solo lectura). Spec 012-tablero-indicadores.
 * Aplica las reglas de ingresos de la spec 010 (specs/010-cobros-pagos/contracts/integracion-006-009-012.md §4):
 *   - Facturado: SUM(COBRO.total) de cobros no ANULADOS, por COBRO.fecha.
 *   - Recaudado: SUM(PAGO.valor) de cobros no ANULADOS, por PAGO.fecha (todos los conceptos).
 *   - Por especialista: COBRO.id_cita -> CITA.id_especialista (los cobros sin cita no tienen especialista).
 * RN-24: excluye cobros ANULADOS y citas CANCELADAS. Los rangos son fechas 'YYYY-MM-DD' de Bogotá, ambas incluidas.
 * No toca ESPECIALISTA: los nombres los pone el servicio con el puerto `especialistas` (compatible con la 004).
 */

const db = require('../config/database');

const desdeSql = (desde) => `${desde} 00:00:00`;
const n = (v) => Number(v ?? 0);

/** HU-91: tratamientos cobrados (Σ cantidad de COBRO_DETALLE) por especialista, de cobros con cita. */
async function tratamientosPorEspecialista(desde, hasta, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ci.id_especialista, SUM(d.cantidad) AS tratamientos, COUNT(DISTINCT co.id_cobro) AS cobros
           FROM COBRO co
           JOIN CITA ci ON ci.id_cita = co.id_cita
           JOIN COBRO_DETALLE d ON d.id_cobro = co.id_cobro
          WHERE co.estado <> 'ANULADO' AND ci.estado <> 'CANCELADA'
            AND co.fecha >= ? AND co.fecha < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY ci.id_especialista`,
        [desdeSql(desde), hasta]
    );
    return filas.map((f) => ({ idEspecialista: f.id_especialista, tratamientos: n(f.tratamientos), cobros: n(f.cobros) }));
}

/** HU-92: tratamientos más vendidos por cantidad, con su ingreso BRUTO (Σ subtotal, antes del descuento del cobro). */
async function tratamientosTop(desde, hasta, limite, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT t.id_tratamiento, t.nombre, SUM(d.cantidad) AS cantidad, SUM(d.subtotal) AS ingreso_bruto
           FROM COBRO co
           JOIN COBRO_DETALLE d ON d.id_cobro = co.id_cobro
           JOIN TRATAMIENTO t ON t.id_tratamiento = d.id_tratamiento
          WHERE co.estado <> 'ANULADO' AND co.fecha >= ? AND co.fecha < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY t.id_tratamiento, t.nombre
          ORDER BY cantidad DESC, ingreso_bruto DESC, t.nombre
          LIMIT ?`,
        [desdeSql(desde), hasta, limite]
    );
    return filas.map((f) => ({ idTratamiento: f.id_tratamiento, nombre: f.nombre, cantidad: n(f.cantidad), ingresoBruto: n(f.ingreso_bruto) }));
}

/** HU-93 / HU-96: recaudado por método de pago (cobros no anulados), por PAGO.fecha. */
async function recaudadoPorMetodo(desde, hasta, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT p.metodo, SUM(p.valor) AS total, COUNT(*) AS pagos
           FROM PAGO p JOIN COBRO co ON co.id_cobro = p.id_cobro
          WHERE co.estado <> 'ANULADO' AND p.fecha >= ? AND p.fecha < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY p.metodo`,
        [desdeSql(desde), hasta]
    );
    return filas.map((f) => ({ metodo: f.metodo, total: n(f.total), pagos: n(f.pagos) }));
}

/** HU-96: recaudado por especialista (id null = cobros sin cita). */
async function recaudadoPorEspecialista(desde, hasta, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ci.id_especialista, SUM(p.valor) AS total
           FROM PAGO p
           JOIN COBRO co ON co.id_cobro = p.id_cobro
           LEFT JOIN CITA ci ON ci.id_cita = co.id_cita
          WHERE co.estado <> 'ANULADO' AND p.fecha >= ? AND p.fecha < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY ci.id_especialista`,
        [desdeSql(desde), hasta]
    );
    return filas.map((f) => ({ idEspecialista: f.id_especialista ?? null, total: n(f.total) }));
}

/** HU-96: facturado neto (ganancias) y número de cobros no anulados, por COBRO.fecha. */
async function facturado(desde, hasta, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT COALESCE(SUM(co.total), 0) AS total, COUNT(*) AS cobros
           FROM COBRO co
          WHERE co.estado <> 'ANULADO' AND co.fecha >= ? AND co.fecha < DATE_ADD(?, INTERVAL 1 DAY)`,
        [desdeSql(desde), hasta]
    );
    return { total: n(filas[0].total), cobros: n(filas[0].cobros) };
}

/** HU-95 / FR-005: insumos ACTIVOS con existencia menor que el mayor entre 5 y su mínimo, del más crítico al menos. */
async function insumosEnAlerta(umbralFijo, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT id_insumo, nombre, unidad, existencia, stock_minimo, GREATEST(?, stock_minimo) AS umbral
           FROM INSUMO
          WHERE estado = 'ACTIVO' AND existencia < GREATEST(?, stock_minimo)
          ORDER BY (existencia - GREATEST(?, stock_minimo)), nombre`,
        [umbralFijo, umbralFijo, umbralFijo]
    );
    return filas.map((f) => ({
        idInsumo: f.id_insumo, nombre: f.nombre, unidad: f.unidad,
        existencia: n(f.existencia), stockMinimo: n(f.stock_minimo), umbral: n(f.umbral),
    }));
}

module.exports = {
    tratamientosPorEspecialista,
    tratamientosTop,
    recaudadoPorMetodo,
    recaudadoPorEspecialista,
    facturado,
    insumosEnAlerta,
};
