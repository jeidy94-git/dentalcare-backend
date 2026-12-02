/**
 * Modelo PLAN_PAGO, CUOTA y PAGO_CUOTA (solo SQL). Spec 010-cobros-pagos (HU-86, HU-87, HU-88).
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 * Montos en CENTAVOS al salir y en pesos al entrar (utils/dinero). Fechas como 'YYYY-MM-DD'.
 */

const db = require('../config/database');
const { aCentavos, dePesos } = require('../utils/dinero');

const c = (valor) => aCentavos(valor ?? 0);

const COLUMNAS_PLAN = `pl.id_plan_pago, pl.id_cobro, pl.cuota_inicial, pl.numero_cuotas, pl.periodicidad,
    DATE_FORMAT(pl.fecha_primera_cuota, '%Y-%m-%d') AS fecha_primera_cuota, pl.saldo, pl.estado,
    co.numero AS cobro_numero, co.total AS cobro_total, co.estado AS cobro_estado, co.id_paciente`;

function aPlan(f) {
    return {
        idPlanPago: f.id_plan_pago,
        idCobro: f.id_cobro,
        cuotaInicial: c(f.cuota_inicial),
        numeroCuotas: Number(f.numero_cuotas),
        periodicidad: f.periodicidad,
        fechaPrimeraCuota: f.fecha_primera_cuota,
        saldo: c(f.saldo),
        estado: f.estado,
        cobro: { idCobro: f.id_cobro, numero: f.cobro_numero, total: c(f.cobro_total), estado: f.cobro_estado, idPaciente: f.id_paciente },
    };
}

function aCuota(f) {
    const valor = c(f.valor);
    const valorPagado = c(f.valor_pagado);
    return {
        idCuota: f.id_cuota,
        idPlanPago: f.id_plan_pago,
        numero: Number(f.numero),
        fechaVencimiento: f.fecha_vencimiento,
        valor,
        valorPagado,
        pendiente: valor - valorPagado,
        estado: f.estado,
    };
}

const COLUMNAS_CUOTA = `cu.id_cuota, cu.id_plan_pago, cu.numero, DATE_FORMAT(cu.fecha_vencimiento, '%Y-%m-%d') AS fecha_vencimiento,
    cu.valor, cu.valor_pagado, cu.estado`;

// ------------------------------------------------------------------ consultas

async function buscarPorId(idPlanPago, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_PLAN} FROM PLAN_PAGO pl JOIN COBRO co ON co.id_cobro = pl.id_cobro WHERE pl.id_plan_pago = ?`,
        [idPlanPago]
    );
    return filas.length ? aPlan(filas[0]) : null;
}

async function deCobro(idCobro, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_PLAN} FROM PLAN_PAGO pl JOIN COBRO co ON co.id_cobro = pl.id_cobro WHERE pl.id_cobro = ?`,
        [idCobro]
    );
    return filas.length ? aPlan(filas[0]) : null;
}

/** Plan bloqueado (FOR UPDATE) para registrar un abono sin carreras (RN-21). */
async function bloquearPlan(idPlanPago, ejecutor) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_PLAN} FROM PLAN_PAGO pl JOIN COBRO co ON co.id_cobro = pl.id_cobro
          WHERE pl.id_plan_pago = ? FOR UPDATE`,
        [idPlanPago]
    );
    return filas.length ? aPlan(filas[0]) : null;
}

/** Cuotas de un plan por número (la más antigua primero). Con { bloquear } usa FOR UPDATE (abonos frente a la pasada de mora). */
async function cuotasDe(idPlanPago, ejecutor = db, { bloquear = false } = {}) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_CUOTA} FROM CUOTA cu WHERE cu.id_plan_pago = ? ORDER BY cu.numero${bloquear ? ' FOR UPDATE' : ''}`, [idPlanPago]
    );
    return filas.map(aCuota);
}

/** Próximas cuotas no pagadas de varios cobros: Map<idCobro, [cuota]> (portal del paciente, HU-85). */
async function proximasDeCobros(idsCobro, limite = 3, ejecutor = db) {
    const mapa = new Map(idsCobro.map((id) => [id, []]));
    if (!idsCobro.length) return mapa;
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT pl.id_cobro, ${COLUMNAS_CUOTA} FROM CUOTA cu JOIN PLAN_PAGO pl ON pl.id_plan_pago = cu.id_plan_pago
          WHERE pl.id_cobro IN (?) AND pl.estado IN ('VIGENTE', 'EN_MORA') AND cu.estado <> 'PAGADA'
          ORDER BY cu.numero`,
        [idsCobro]
    );
    for (const f of filas) {
        const lista = mapa.get(f.id_cobro);
        if (lista.length < limite) lista.push(aCuota(f));
    }
    return mapa;
}

/** Cuota con los datos para el recordatorio (HU-88 esc. 3). */
async function buscarCuota(idCuota, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_CUOTA}, pl.estado AS plan_estado, pl.saldo AS plan_saldo, co.id_cobro, co.numero AS cobro_numero, co.id_paciente
           FROM CUOTA cu JOIN PLAN_PAGO pl ON pl.id_plan_pago = cu.id_plan_pago JOIN COBRO co ON co.id_cobro = pl.id_cobro
          WHERE cu.id_cuota = ?`,
        [idCuota]
    );
    if (!filas.length) return null;
    const f = filas[0];
    return {
        ...aCuota(f),
        plan: { idPlanPago: f.id_plan_pago, estado: f.plan_estado, saldo: c(f.plan_saldo) },
        cobro: { idCobro: f.id_cobro, numero: f.cobro_numero },
        idPaciente: f.id_paciente,
    };
}

function filtroPendientes({ estados, venceHasta }) {
    return {
        where: `WHERE cu.estado IN (?) AND cu.fecha_vencimiento <= ? AND pl.estado <> 'ANULADO'`,
        parametros: [estados, venceHasta],
    };
}

const DESDE_PENDIENTES = `FROM CUOTA cu JOIN PLAN_PAGO pl ON pl.id_plan_pago = cu.id_plan_pago JOIN COBRO co ON co.id_cobro = pl.id_cobro`;

/** Cartera (HU-88 · FR-023): cuotas por estado que vencen hasta una fecha, la más antigua primero. */
async function cuotasPendientes(filtros, ejecutor = db) {
    const { where, parametros } = filtroPendientes(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS_CUOTA}, pl.numero_cuotas, pl.saldo AS plan_saldo, pl.estado AS plan_estado,
                co.id_cobro, co.numero AS cobro_numero, co.id_paciente
           ${DESDE_PENDIENTES} ${where} ORDER BY cu.fecha_vencimiento, cu.id_cuota LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map((f) => ({
        ...aCuota(f),
        plan: { idPlanPago: f.id_plan_pago, numeroCuotas: Number(f.numero_cuotas), saldo: c(f.plan_saldo), estado: f.plan_estado },
        cobro: { idCobro: f.id_cobro, numero: f.cobro_numero },
        idPaciente: f.id_paciente,
    }));
}

async function contarPendientes(filtros, ejecutor = db) {
    const { where, parametros } = filtroPendientes(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE_PENDIENTES} ${where}`, parametros);
    return Number(total);
}

// ------------------------------------------------------------------ escritura

/** d: { idCobro, cuotaInicial, numeroCuotas, periodicidad, fechaPrimeraCuota, saldo } (centavos) -> idPlanPago */
async function insertarPlan(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO PLAN_PAGO (id_cobro, cuota_inicial, numero_cuotas, periodicidad, fecha_primera_cuota, saldo, estado)
         VALUES (?, ?, ?, ?, ?, ?, 'VIGENTE')`,
        [d.idCobro, dePesos(d.cuotaInicial), d.numeroCuotas, d.periodicidad, d.fechaPrimeraCuota, dePesos(d.saldo)]
    );
    return r.insertId;
}

/** cuotas: [{ numero, fechaVencimiento, valor (centavos) }] */
async function insertarCuotas(idPlanPago, cuotas, ejecutor = db) {
    await ejecutor.ejecutarConsulta(
        'INSERT INTO CUOTA (id_plan_pago, numero, fecha_vencimiento, valor) VALUES ?',
        [cuotas.map((q) => [idPlanPago, q.numero, q.fechaVencimiento, dePesos(q.valor)])]
    );
}

async function actualizarCuota(idCuota, { valorPagado, estado }, ejecutor = db) {
    await ejecutor.ejecutarConsulta('UPDATE CUOTA SET valor_pagado = ?, estado = ? WHERE id_cuota = ?', [dePesos(valorPagado), estado, idCuota]);
}

/** aplicaciones: [{ idCuota, valor (centavos) }] */
async function insertarPagoCuota(idPago, aplicaciones, ejecutor = db) {
    if (!aplicaciones.length) return;
    await ejecutor.ejecutarConsulta(
        'INSERT INTO PAGO_CUOTA (id_pago, id_cuota, valor) VALUES ?',
        [aplicaciones.map((a) => [idPago, a.idCuota, dePesos(a.valor)])]
    );
}

async function actualizarPlan(idPlanPago, { saldo, estado }, ejecutor = db) {
    await ejecutor.ejecutarConsulta('UPDATE PLAN_PAGO SET saldo = ?, estado = ? WHERE id_plan_pago = ?', [dePesos(saldo), estado, idPlanPago]);
}

async function anularDeCobro(idCobro, ejecutor = db) {
    await ejecutor.ejecutarConsulta("UPDATE PLAN_PAGO SET estado = 'ANULADO' WHERE id_cobro = ?", [idCobro]);
}

/** Pasada de mora (FR-024): PENDIENTE con vencimiento anterior a hoy -> VENCIDA. Devuelve cuántas cambió. */
async function marcarVencidas(hoy, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE CUOTA cu JOIN PLAN_PAGO pl ON pl.id_plan_pago = cu.id_plan_pago
            SET cu.estado = 'VENCIDA'
          WHERE cu.estado = 'PENDIENTE' AND cu.fecha_vencimiento < ? AND pl.estado IN ('VIGENTE', 'EN_MORA')`,
        [hoy]
    );
    return r.affectedRows;
}

/** Planes VIGENTES con alguna cuota VENCIDA -> EN_MORA. Devuelve cuántos cambió. */
async function marcarEnMora(ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE PLAN_PAGO pl SET pl.estado = 'EN_MORA'
          WHERE pl.estado = 'VIGENTE'
            AND EXISTS (SELECT 1 FROM CUOTA cu WHERE cu.id_plan_pago = pl.id_plan_pago AND cu.estado = 'VENCIDA')`
    );
    return r.affectedRows;
}

module.exports = {
    buscarPorId,
    deCobro,
    bloquearPlan,
    cuotasDe,
    proximasDeCobros,
    buscarCuota,
    cuotasPendientes,
    contarPendientes,
    insertarPlan,
    insertarCuotas,
    actualizarCuota,
    insertarPagoCuota,
    actualizarPlan,
    anularDeCobro,
    marcarVencidas,
    marcarEnMora,
};
