/**
 * Modelo TRATAMIENTO (solo SQL). Spec 007-tratamientos.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 * mysql2 devuelve DECIMAL como texto: el precio se convierte a Number (research R-02).
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = 't.id_tratamiento, t.nombre, t.descripcion, t.precio, t.duracion_min, t.estado, t.created_at, t.updated_at';

function aTratamiento(f) {
    return {
        idTratamiento: f.id_tratamiento,
        nombre: f.nombre,
        descripcion: f.descripcion,
        precio: Number(f.precio),
        duracionMin: Number(f.duracion_min),
        estado: f.estado,
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

const escaparLike = (texto) => String(texto).replace(/[\\%_]/g, (c) => `\\${c}`);

/** WHERE del listado: q por nombre, estado y rango de precio (FR-006, FR-007). */
function construirFiltro({ q, estado, precioMin, precioMax } = {}) {
    const condiciones = [];
    const parametros = [];
    if (q) {
        condiciones.push('t.nombre LIKE ?');
        parametros.push(`%${escaparLike(q)}%`);
    }
    if (estado) {
        condiciones.push('t.estado = ?');
        parametros.push(estado);
    }
    if (precioMin !== undefined) {
        condiciones.push('t.precio >= ?');
        parametros.push(precioMin);
    }
    if (precioMax !== undefined) {
        condiciones.push('t.precio <= ?');
        parametros.push(precioMax);
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

/** filtros: { q, estado, precioMin, precioMax, limit, offset } */
async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} FROM TRATAMIENTO t ${where} ORDER BY t.nombre, t.id_tratamiento LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aTratamiento);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total FROM TRATAMIENTO t ${where}`, parametros);
    return Number(total);
}

async function buscarPorId(idTratamiento, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} FROM TRATAMIENTO t WHERE t.id_tratamiento = ?`, [idTratamiento]);
    return filas.length ? aTratamiento(filas[0]) : null;
}

/** Otro tratamiento con ese nombre (sin distinguir mayúsculas por la colación _ci), o null. */
async function buscarPorNombre(nombre, excluirId = 0, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} FROM TRATAMIENTO t WHERE t.nombre = ? AND t.id_tratamiento <> ?`,
        [nombre, excluirId]
    );
    return filas.length ? aTratamiento(filas[0]) : null;
}

/** Inserta un tratamiento ACTIVO. Devuelve el id. */
async function crear({ nombre, descripcion, precio, duracionMin }, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        "INSERT INTO TRATAMIENTO (nombre, descripcion, precio, duracion_min, estado) VALUES (?, ?, ?, ?, 'ACTIVO')",
        [nombre, descripcion, precio, duracionMin]
    );
    return r.insertId;
}

/** Actualiza solo si la versión no cambió (bloqueo optimista). Devuelve affectedRows (0 = desactualizado). */
async function actualizarConVersion(idTratamiento, { nombre, descripcion, precio, duracionMin }, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE TRATAMIENTO
            SET nombre = ?, descripcion = ?, precio = ?, duracion_min = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_tratamiento = ? AND updated_at = ?`,
        [nombre, descripcion, precio, duracionMin, idTratamiento, updatedAt]
    );
    return r.affectedRows;
}

async function cambiarEstado(idTratamiento, estado, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE TRATAMIENTO SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_tratamiento = ?',
        [estado, idTratamiento]
    );
    return r.affectedRows;
}

async function eliminar(idTratamiento, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM TRATAMIENTO WHERE id_tratamiento = ?', [idTratamiento]);
    return r.affectedRows;
}

module.exports = { listar, contar, buscarPorId, buscarPorNombre, crear, actualizarConVersion, cambiarEstado, eliminar };
