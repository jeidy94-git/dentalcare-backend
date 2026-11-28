/**
 * Modelo COBRO, COBRO_DETALLE, PAGO y CONSECUTIVO (solo SQL). Spec 010-cobros-pagos.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 *
 * Los montos salen en CENTAVOS enteros (utils/dinero, research R-02) y entran en pesos.
 * Para mostrar nombres y buscar por paciente une PACIENTE → USUARIO solo por las columnas del contrato
 * (id_paciente, id_usuario), igual que la spec 008.
 */

const db = require('../config/database');
const { aCentavos, dePesos } = require('../utils/dinero');
const { isoBogota } = require('../utils/fechas');

const c = (valor) => aCentavos(valor ?? 0);

const PAGADO_SQL = '(SELECT COALESCE(SUM(pg.valor), 0) FROM PAGO pg WHERE pg.id_cobro = co.id_cobro)';

const COLUMNAS = `co.id_cobro, co.numero, co.id_paciente, co.id_cita, co.estado, co.fecha, co.subtotal, co.descuento, co.total,
    co.forma_pago, co.motivo_anulacion, co.anulado_por, co.anulado_en, co.devolucion_metodo, co.devolucion_valor,
    co.devolucion_referencia, co.id_registrado_por, co.updated_at,
    u.nombre AS paciente_nombre, u.apellido AS paciente_apellido, u.tipo_documento AS paciente_tipo_documento,
    u.numero_documento AS paciente_documento,
    DATE_FORMAT(ci.fecha, '%Y-%m-%d') AS cita_fecha, TIME_FORMAT(ci.hora_inicio, '%H:%i') AS cita_hora,
    ${PAGADO_SQL} AS pagado, pl.id_plan_pago, pl.saldo AS plan_saldo, pl.estado AS plan_estado`;

const DESDE = `FROM COBRO co
    JOIN PACIENTE p ON p.id_paciente = co.id_paciente JOIN USUARIO u ON u.id_usuario = p.id_usuario
    LEFT JOIN CITA ci ON ci.id_cita = co.id_cita
    LEFT JOIN PLAN_PAGO pl ON pl.id_cobro = co.id_cobro`;

function aCobro(f) {
    return {
        idCobro: f.id_cobro,
        numero: f.numero,
        idPaciente: f.id_paciente,
        paciente: {
            idPaciente: f.id_paciente, nombre: f.paciente_nombre, apellido: f.paciente_apellido,
            tipoDocumento: f.paciente_tipo_documento, numeroDocumento: f.paciente_documento,
        },
        idCita: f.id_cita,
        cita: f.id_cita ? { idCita: f.id_cita, fecha: f.cita_fecha, horaInicio: f.cita_hora } : null,
        estado: f.estado,
        fecha: isoBogota(f.fecha),
        subtotal: c(f.subtotal),
        descuento: c(f.descuento),
        total: c(f.total),
        pagado: c(f.pagado),
        formaPago: f.forma_pago,
        idPlanPago: f.id_plan_pago ?? null,
        planSaldo: f.id_plan_pago ? c(f.plan_saldo) : null,
        planEstado: f.plan_estado ?? null,
        anulacion: f.estado === 'ANULADO'
            ? {
                motivo: f.motivo_anulacion,
                fecha: isoBogota(f.anulado_en),
                idUsuario: f.anulado_por,
                devolucion: f.devolucion_metodo
                    ? { metodo: f.devolucion_metodo, valor: c(f.devolucion_valor), referencia: f.devolucion_referencia }
                    : null,
            }
            : null,
        idRegistradoPor: f.id_registrado_por,
        updatedAt: isoBogota(f.updated_at),
    };
}

const escaparLike = (texto) => String(texto).replace(/[\\%_]/g, (x) => `\\${x}`);

/** WHERE del listado y la búsqueda (FR-009, FR-011). */
function construirFiltro(f = {}) {
    const condiciones = [];
    const parametros = [];
    const agregar = (sql, ...valores) => {
        condiciones.push(sql);
        parametros.push(...valores);
    };
    if (f.idPaciente) agregar('co.id_paciente = ?', f.idPaciente);
    if (f.desde) agregar('co.fecha >= ?', `${f.desde} 00:00:00`);
    if (f.hasta) agregar('co.fecha < DATE_ADD(?, INTERVAL 1 DAY)', f.hasta);
    if (f.estado) agregar('co.estado = ?', f.estado);
    if (f.formaPago) agregar('co.forma_pago = ?', f.formaPago);
    if (f.q) {
        const p = `%${escaparLike(f.q)}%`;
        agregar(`(co.numero LIKE ? OR CONCAT(u.nombre, ' ', u.apellido) LIKE ? OR u.numero_documento LIKE ?)`, p, p, p);
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

// ------------------------------------------------------------------ consultas

async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where} ORDER BY co.fecha DESC, co.id_cobro DESC LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aCobro);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE} ${where}`, parametros);
    return Number(total);
}

/** Totales de los cobros filtrados SIN los anulados (FR-012, RN-22): { facturado, recaudado, saldo } en centavos. */
async function totales(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const condicion = where ? `${where} AND co.estado <> 'ANULADO'` : "WHERE co.estado <> 'ANULADO'";
    const [fila] = await ejecutor.ejecutarConsulta(
        `SELECT COALESCE(SUM(t.total), 0) AS facturado, COALESCE(SUM(t.pagado), 0) AS recaudado,
                COALESCE(SUM(CASE WHEN t.id_plan_pago IS NOT NULL THEN t.plan_saldo ELSE t.total - t.pagado END), 0) AS saldo
           FROM (SELECT co.total, ${PAGADO_SQL} AS pagado, pl.id_plan_pago, pl.saldo AS plan_saldo ${DESDE} ${condicion}) t`,
        parametros
    );
    return { facturado: c(fila.facturado), recaudado: c(fila.recaudado), saldo: c(fila.saldo) };
}

async function buscarPorId(idCobro, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE co.id_cobro = ?`, [idCobro]);
    return filas.length ? aCobro(filas[0]) : null;
}

/** Fila del cobro bloqueada (FOR UPDATE) para anular o crear el plan sin carreras. */
async function bloquearCobro(idCobro, ejecutor) {
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT id_cobro, numero, estado, forma_pago, total FROM COBRO WHERE id_cobro = ? FOR UPDATE', [idCobro]
    );
    if (!filas.length) return null;
    const f = filas[0];
    return { idCobro: f.id_cobro, numero: f.numero, estado: f.estado, formaPago: f.forma_pago, total: c(f.total) };
}

/** Detalle de varios cobros en UNA consulta: Map<idCobro, [{ idTratamiento, nombre, cantidad, precioUnitario, subtotal }]>. */
async function detalleDe(idsCobro, ejecutor = db) {
    const mapa = new Map(idsCobro.map((id) => [id, []]));
    if (!idsCobro.length) return mapa;
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT d.id_cobro, d.id_tratamiento, t.nombre, d.cantidad, d.precio_unitario, d.subtotal
           FROM COBRO_DETALLE d JOIN TRATAMIENTO t ON t.id_tratamiento = d.id_tratamiento
          WHERE d.id_cobro IN (?) ORDER BY d.id_detalle`,
        [idsCobro]
    );
    for (const f of filas) {
        mapa.get(f.id_cobro).push({
            idTratamiento: f.id_tratamiento, nombre: f.nombre, cantidad: Number(f.cantidad),
            precioUnitario: c(f.precio_unitario), subtotal: c(f.subtotal),
        });
    }
    return mapa;
}

function aPago(f) {
    return {
        idPago: f.id_pago, idCobro: f.id_cobro, concepto: f.concepto, metodo: f.metodo, valor: c(f.valor),
        referencia: f.referencia, fecha: isoBogota(f.fecha), cuotas: [],
    };
}

/** Pagos de un cobro con su aplicación a cuotas (PAGO_CUOTA). */
async function pagosDe(idCobro, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT * FROM PAGO WHERE id_cobro = ? ORDER BY fecha, id_pago', [idCobro]);
    const pagos = filas.map(aPago);
    if (!pagos.length) return pagos;
    const aplicaciones = await ejecutor.ejecutarConsulta(
        `SELECT pc.id_pago, pc.id_cuota, cu.numero, pc.valor FROM PAGO_CUOTA pc JOIN CUOTA cu ON cu.id_cuota = pc.id_cuota
          WHERE pc.id_pago IN (?) ORDER BY cu.numero`,
        [pagos.map((p) => p.idPago)]
    );
    const porId = new Map(pagos.map((p) => [p.idPago, p]));
    for (const a of aplicaciones) porId.get(a.id_pago).cuotas.push({ idCuota: a.id_cuota, numeroCuota: Number(a.numero), valor: c(a.valor) });
    return pagos;
}

async function buscarPago(idPago, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT * FROM PAGO WHERE id_pago = ?', [idPago]);
    return filas.length ? aPago(filas[0]) : null;
}

/** Cobros vigentes (no anulados) de varias citas: Map<idCita, { idCobro, numero }> (puerto `cobros`, HU-79). */
async function vigentesDeCitas(idsCita, ejecutor = db) {
    const mapa = new Map();
    if (!idsCita.length) return mapa;
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT id_cita_vigente, id_cobro, numero FROM COBRO WHERE id_cita_vigente IN (?)', [idsCita]
    );
    for (const f of filas) mapa.set(f.id_cita_vigente, { idCobro: f.id_cobro, numero: f.numero });
    return mapa;
}

// ------------------------------------------------------------------ escritura

/** Siguiente número consecutivo dentro de la transacción (research R-03): 'CB-000006'. */
async function siguienteNumero(ejecutor) {
    await ejecutor.ejecutarConsulta(
        `INSERT INTO CONSECUTIVO (nombre, valor) VALUES ('COBRO', LAST_INSERT_ID(1))
         ON DUPLICATE KEY UPDATE valor = LAST_INSERT_ID(valor + 1)`
    );
    const [{ n }] = await ejecutor.ejecutarConsulta('SELECT LAST_INSERT_ID() AS n');
    return `CB-${String(n).padStart(6, '0')}`;
}

/** d: { numero, idPaciente, idCita, estado, subtotal, descuento, total (centavos), formaPago, idRegistradoPor } */
async function insertarCobro(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO COBRO (numero, id_paciente, id_cita, estado, subtotal, descuento, total, forma_pago, id_registrado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.numero, d.idPaciente, d.idCita ?? null, d.estado, dePesos(d.subtotal), dePesos(d.descuento), dePesos(d.total), d.formaPago, d.idRegistradoPor ?? null]
    );
    return r.insertId;
}

/** items: [{ idTratamiento, cantidad, precioUnitario, subtotal }] en centavos. */
async function insertarDetalle(idCobro, items, ejecutor = db) {
    await ejecutor.ejecutarConsulta(
        'INSERT INTO COBRO_DETALLE (id_cobro, id_tratamiento, cantidad, precio_unitario, subtotal) VALUES ?',
        [items.map((i) => [idCobro, i.idTratamiento, i.cantidad, dePesos(i.precioUnitario), dePesos(i.subtotal)])]
    );
}

/** pago: { concepto, metodo, valor (centavos), referencia, idRegistradoPor } -> idPago */
async function insertarPago(idCobro, pago, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'INSERT INTO PAGO (id_cobro, concepto, metodo, valor, referencia, id_registrado_por) VALUES (?, ?, ?, ?, ?, ?)',
        [idCobro, pago.concepto, pago.metodo, dePesos(pago.valor), pago.referencia ?? null, pago.idRegistradoPor ?? null]
    );
    return r.insertId;
}

async function cambiarEstado(idCobro, estado, ejecutor = db) {
    await ejecutor.ejecutarConsulta('UPDATE COBRO SET estado = ? WHERE id_cobro = ?', [estado, idCobro]);
}

/** d: { motivo, idUsuario, devolucion: { metodo, valor (centavos), referencia } | null } */
async function anular(idCobro, d, ejecutor = db) {
    await ejecutor.ejecutarConsulta(
        `UPDATE COBRO SET estado = 'ANULADO', motivo_anulacion = ?, anulado_por = ?, anulado_en = CURRENT_TIMESTAMP(3),
                devolucion_metodo = ?, devolucion_valor = ?, devolucion_referencia = ?
          WHERE id_cobro = ?`,
        [d.motivo, d.idUsuario ?? null, d.devolucion?.metodo ?? null, d.devolucion ? dePesos(d.devolucion.valor) : null,
            d.devolucion?.referencia ?? null, idCobro]
    );
}

// ------------------------------------------------------------------ verificadores para otras specs

/** Cobros que usan un tratamiento (RN-13 de la spec 007). */
async function usosDeTratamiento(idTratamiento, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT DISTINCT co.id_cobro, co.numero FROM COBRO_DETALLE d JOIN COBRO co ON co.id_cobro = d.id_cobro
          WHERE d.id_tratamiento = ? ORDER BY co.id_cobro DESC LIMIT 100`,
        [idTratamiento]
    );
    return filas.map((f) => ({ idCobro: f.id_cobro, numero: f.numero }));
}

/** Cobros PENDIENTES del usuario paciente (RN-05 de la spec 002), con su saldo en centavos. */
async function pendientesDeUsuario(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT co.id_cobro, co.numero, co.total, ${PAGADO_SQL} AS pagado, pl.id_plan_pago, pl.saldo AS plan_saldo
           FROM COBRO co JOIN PACIENTE p ON p.id_paciente = co.id_paciente
           LEFT JOIN PLAN_PAGO pl ON pl.id_cobro = co.id_cobro
          WHERE p.id_usuario = ? AND co.estado = 'PENDIENTE' ORDER BY co.id_cobro`,
        [idUsuario]
    );
    return filas.map((f) => ({
        idCobro: f.id_cobro, numero: f.numero,
        saldo: f.id_plan_pago ? c(f.plan_saldo) : c(f.total) - c(f.pagado),
    }));
}

module.exports = {
    listar,
    contar,
    totales,
    buscarPorId,
    bloquearCobro,
    detalleDe,
    pagosDe,
    buscarPago,
    vigentesDeCitas,
    siguienteNumero,
    insertarCobro,
    insertarDetalle,
    insertarPago,
    cambiarEstado,
    anular,
    usosDeTratamiento,
    pendientesDeUsuario,
};
