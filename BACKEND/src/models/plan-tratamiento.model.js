/**
 * Modelo PLAN_TRATAMIENTO y PLAN_TRATAMIENTO_DETALLE (solo SQL). Spec 009-historia-clinica · HU-76.
 * mysql2 devuelve DECIMAL como texto: se convierte a Number.
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `p.id_plan, p.id_historia, p.id_especialista, DATE_FORMAT(p.fecha, '%Y-%m-%d') AS fecha, p.estado, p.total,
    p.created_at, p.updated_at, u.nombre AS especialista_nombre, u.apellido AS especialista_apellido`;

const DESDE = 'FROM PLAN_TRATAMIENTO p JOIN ESPECIALISTA e ON e.id_especialista = p.id_especialista JOIN USUARIO u ON u.id_usuario = e.id_usuario';

function aPlan(f) {
    return {
        idPlan: f.id_plan,
        idHistoria: f.id_historia,
        especialista: { idEspecialista: f.id_especialista, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        fecha: f.fecha,
        estado: f.estado,
        total: Number(f.total),
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

function aDetalle(f) {
    return {
        idDetalle: f.id_detalle,
        idPlan: f.id_plan,
        idTratamiento: f.id_tratamiento,
        nombre: f.nombre,
        pieza: f.pieza === null ? null : Number(f.pieza),
        precio: Number(f.precio),
        realizado: Boolean(f.realizado),
        fechaRealizado: isoBogota(f.fecha_realizado),
        idEvolucion: f.id_evolucion,
    };
}

async function buscarPorId(idPlan, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE p.id_plan = ?`, [idPlan]);
    return filas.length ? aPlan(filas[0]) : null;
}

async function deHistoria(idHistoria, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE p.id_historia = ? ORDER BY p.fecha DESC, p.id_plan DESC`, [idHistoria]);
    return filas.map(aPlan);
}

/** Detalles de varios planes en una consulta: Map<idPlan, detalle[]>. */
async function detallesDe(idsPlan, ejecutor = db) {
    const mapa = new Map(idsPlan.map((id) => [id, []]));
    if (!idsPlan.length) return mapa;
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT d.id_detalle, d.id_plan, d.id_tratamiento, t.nombre, d.pieza, d.precio, d.realizado, d.fecha_realizado, d.id_evolucion
           FROM PLAN_TRATAMIENTO_DETALLE d JOIN TRATAMIENTO t ON t.id_tratamiento = d.id_tratamiento
          WHERE d.id_plan IN (?) ORDER BY d.id_detalle`,
        [idsPlan]
    );
    for (const f of filas) mapa.get(f.id_plan).push(aDetalle(f));
    return mapa;
}

async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        "INSERT INTO PLAN_TRATAMIENTO (id_historia, id_especialista, fecha, estado, total) VALUES (?, ?, ?, 'PROPUESTO', ?)",
        [d.idHistoria, d.idEspecialista, d.fecha, d.total]
    );
    return r.insertId;
}

async function crearDetalles(idPlan, items, ejecutor = db) {
    const valores = items.map((i) => [idPlan, i.idTratamiento, i.pieza, i.precio]);
    await ejecutor.ejecutarConsulta('INSERT INTO PLAN_TRATAMIENTO_DETALLE (id_plan, id_tratamiento, pieza, precio) VALUES ?', [valores]);
}

/** Cambia el estado solo si sigue en `estadoActual`. 0 = cambió entre tanto. */
async function cambiarEstado(idPlan, estado, estadoActual, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE PLAN_TRATAMIENTO SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_plan = ? AND estado = ?',
        [estado, idPlan, estadoActual]
    );
    return r.affectedRows;
}

/** Bloquea el plan (FOR UPDATE) para marcar avances sin carreras. */
async function bloquear(idPlan, ejecutor) {
    await ejecutor.ejecutarConsulta('SELECT id_plan FROM PLAN_TRATAMIENTO WHERE id_plan = ? FOR UPDATE', [idPlan]);
}

/** Marca o desmarca un ítem. */
async function marcarDetalle(idDetalle, realizado, idEvolucion, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE PLAN_TRATAMIENTO_DETALLE
            SET realizado = ?, fecha_realizado = IF(? = 1, CURRENT_TIMESTAMP(3), NULL), id_evolucion = ?
          WHERE id_detalle = ?`,
        [realizado ? 1 : 0, realizado ? 1 : 0, realizado ? idEvolucion : null, idDetalle]
    );
    return r.affectedRows;
}

/** Usos de un tratamiento en planes (verificador de la spec 007, RN-13). */
async function usosDeTratamiento(idTratamiento, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT DISTINCT id_plan FROM PLAN_TRATAMIENTO_DETALLE WHERE id_tratamiento = ? ORDER BY id_plan LIMIT 20',
        [idTratamiento]
    );
    return filas.map((f) => ({ idPlan: f.id_plan }));
}

module.exports = { buscarPorId, deHistoria, detallesDe, crear, crearDetalles, cambiarEstado, bloquear, marcarDetalle, usosDeTratamiento };
