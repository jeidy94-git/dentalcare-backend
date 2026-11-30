/**
 * Modelo INSUMO y MOVIMIENTO_INSUMO (solo SQL). Spec 011-insumos.
 * Las cantidades salen como número (DECIMAL(10,2) -> Number). Cada función recibe un ejecutor opcional:
 * `db` (por defecto) o el `tx` de db.transaccion().
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const escaparLike = (texto) => String(texto).replace(/[\\%_]/g, (c) => `\\${c}`);
const num = (v) => (v === null || v === undefined ? null : Number(v));

const COLUMNAS = 'i.id_insumo, i.nombre, i.unidad, i.existencia, i.stock_minimo, i.estado, i.created_at, i.updated_at';

function aInsumo(f) {
    const existencia = num(f.existencia);
    const stockMinimo = num(f.stock_minimo);
    return {
        idInsumo: f.id_insumo,
        nombre: f.nombre,
        unidad: f.unidad,
        existencia,
        stockMinimo,
        bajoMinimo: existencia < stockMinimo, // FR-002
        estado: f.estado,
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

function aMovimiento(f) {
    return {
        idMovimiento: f.id_movimiento,
        idInsumo: f.id_insumo,
        tipo: f.tipo,
        cantidad: num(f.cantidad),
        variacion: num(f.variacion),
        existenciaResultante: num(f.existencia_resultante),
        idCita: f.id_cita,
        observacion: f.observacion,
        usuario: f.id_usuario ? { idUsuario: f.id_usuario, nombre: f.usuario_nombre, apellido: f.usuario_apellido } : null,
        fecha: isoBogota(f.fecha),
    };
}

function filtroInsumos({ q, estado, bajoMinimo } = {}) {
    const condiciones = [];
    const parametros = [];
    if (q) {
        condiciones.push('i.nombre LIKE ?');
        parametros.push(`%${escaparLike(q)}%`);
    }
    if (estado) {
        condiciones.push('i.estado = ?');
        parametros.push(estado);
    }
    if (bajoMinimo === true) condiciones.push('i.existencia < i.stock_minimo');
    if (bajoMinimo === false) condiciones.push('i.existencia >= i.stock_minimo');
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

async function listar({ limit, offset, ...filtros }, ejecutor = db) {
    const { where, parametros } = filtroInsumos(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} FROM INSUMO i ${where} ORDER BY i.nombre, i.id_insumo LIMIT ? OFFSET ?`,
        [...parametros, limit, offset]
    );
    return filas.map(aInsumo);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = filtroInsumos(filtros);
    const filas = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total FROM INSUMO i ${where}`, parametros);
    return Number(filas[0].total);
}

async function buscarPorId(idInsumo, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} FROM INSUMO i WHERE i.id_insumo = ?`, [idInsumo]);
    return filas.length ? aInsumo(filas[0]) : null;
}

/** Bloquea el insumo (FOR UPDATE) dentro de una transacción y lo devuelve (RN-23 ante movimientos simultáneos). */
async function bloquear(idInsumo, ejecutor) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} FROM INSUMO i WHERE i.id_insumo = ? FOR UPDATE`, [idInsumo]);
    return filas.length ? aInsumo(filas[0]) : null;
}

/** ¿Otro insumo ya usa ese nombre? (sin distinguir mayúsculas ni tildes: collation general_ci). */
async function nombreEnUso(nombre, excluirId = 0, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT id_insumo FROM INSUMO WHERE nombre = ? AND id_insumo <> ?', [nombre, excluirId]);
    return filas.length > 0;
}

/** Inserta un insumo ACTIVO con existencia 0 (HU-89 esc. 1). Devuelve el id. */
async function crear({ nombre, unidad, stockMinimo }, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        "INSERT INTO INSUMO (nombre, unidad, existencia, stock_minimo, estado) VALUES (?, ?, 0, ?, 'ACTIVO')",
        [nombre, unidad, stockMinimo]
    );
    return r.insertId;
}

/** Nombre, unidad y mínimo. La existencia solo cambia con movimientos (SC-001). */
async function actualizar(idInsumo, { nombre, unidad, stockMinimo }, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE INSUMO SET nombre = ?, unidad = ?, stock_minimo = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_insumo = ?',
        [nombre, unidad, stockMinimo, idInsumo]
    );
    return r.affectedRows;
}

async function cambiarEstado(idInsumo, estado, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE INSUMO SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_insumo = ?',
        [estado, idInsumo]
    );
    return r.affectedRows;
}

/** Registra el movimiento y deja la existencia resultante (dentro de la transacción del bloqueo). Devuelve el id. */
async function registrarMovimiento(m, ejecutor) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO MOVIMIENTO_INSUMO (id_insumo, tipo, cantidad, variacion, existencia_resultante, id_cita, observacion, id_usuario)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [m.idInsumo, m.tipo, m.cantidad, m.variacion, m.existenciaResultante, m.idCita, m.observacion, m.idUsuario]
    );
    await ejecutor.ejecutarConsulta(
        'UPDATE INSUMO SET existencia = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_insumo = ?',
        [m.existenciaResultante, m.idInsumo]
    );
    return r.insertId;
}

function filtroMovimientos({ idInsumo, tipo, desde, hasta }) {
    const condiciones = ['m.id_insumo = ?'];
    const parametros = [idInsumo];
    if (tipo) {
        condiciones.push('m.tipo = ?');
        parametros.push(tipo);
    }
    if (desde) {
        condiciones.push('m.fecha >= ?');
        parametros.push(`${desde} 00:00:00`);
    }
    if (hasta) {
        condiciones.push('m.fecha < DATE_ADD(?, INTERVAL 1 DAY)');
        parametros.push(hasta);
    }
    return { where: `WHERE ${condiciones.join(' AND ')}`, parametros };
}

/** Movimientos de un insumo, del más reciente al más antiguo (HU-90). */
async function listarMovimientos({ limit, offset, ...filtros }, ejecutor = db) {
    const { where, parametros } = filtroMovimientos(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT m.*, u.nombre AS usuario_nombre, u.apellido AS usuario_apellido
           FROM MOVIMIENTO_INSUMO m LEFT JOIN USUARIO u ON u.id_usuario = m.id_usuario
          ${where} ORDER BY m.fecha DESC, m.id_movimiento DESC LIMIT ? OFFSET ?`,
        [...parametros, limit, offset]
    );
    return filas.map(aMovimiento);
}

async function contarMovimientos(filtros, ejecutor = db) {
    const { where, parametros } = filtroMovimientos(filtros);
    const filas = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total FROM MOVIMIENTO_INSUMO m ${where}`, parametros);
    return Number(filas[0].total);
}

async function buscarMovimiento(idMovimiento, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT m.*, u.nombre AS usuario_nombre, u.apellido AS usuario_apellido
           FROM MOVIMIENTO_INSUMO m LEFT JOIN USUARIO u ON u.id_usuario = m.id_usuario WHERE m.id_movimiento = ?`,
        [idMovimiento]
    );
    return filas.length ? aMovimiento(filas[0]) : null;
}

/** SC-001: suma de las variaciones de un insumo (debe ser igual a su existencia). */
async function sumaVariaciones(idInsumo, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT COALESCE(SUM(variacion), 0) AS suma FROM MOVIMIENTO_INSUMO WHERE id_insumo = ?',
        [idInsumo]
    );
    return Number(filas[0].suma);
}

// ------------------------------------------------------------------ para la spec 012 (HU-95)

/** Insumos con más consumo entre dos fechas 'YYYY-MM-DD' (incluidas). */
async function masConsumidos(desde, hasta, limite = 5, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT i.id_insumo, i.nombre, i.unidad, SUM(m.cantidad) AS consumido, COUNT(*) AS movimientos
           FROM MOVIMIENTO_INSUMO m JOIN INSUMO i ON i.id_insumo = m.id_insumo
          WHERE m.tipo = 'CONSUMO' AND m.fecha >= ? AND m.fecha < DATE_ADD(?, INTERVAL 1 DAY)
          GROUP BY i.id_insumo, i.nombre, i.unidad
          ORDER BY consumido DESC, i.nombre LIMIT ?`,
        [`${desde} 00:00:00`, hasta, limite]
    );
    return filas.map((f) => ({
        idInsumo: f.id_insumo, nombre: f.nombre, unidad: f.unidad, consumido: Number(f.consumido), movimientos: Number(f.movimientos),
    }));
}

/** Insumos ACTIVOS con existencia por debajo de su mínimo, del más crítico al menos. */
async function bajoMinimo(ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} FROM INSUMO i WHERE i.estado = 'ACTIVO' AND i.existencia < i.stock_minimo
          ORDER BY (i.existencia - i.stock_minimo), i.nombre`
    );
    return filas.map(aInsumo);
}

module.exports = {
    listar,
    contar,
    buscarPorId,
    bloquear,
    nombreEnUso,
    crear,
    actualizar,
    cambiarEstado,
    registrarMovimiento,
    listarMovimientos,
    contarMovimientos,
    buscarMovimiento,
    sumaVariaciones,
    masConsumidos,
    bajoMinimo,
};
