/**
 * Modelo LOG_AUDITORIA (solo SQL). Spec 003 · research R-02/R-03.
 * Bitácora inalterable: este modelo SOLO inserta y consulta; no existe UPDATE ni DELETE.
 */

const db = require('../config/database');

/** Inserta un evento. Nunca debe recibir contraseñas ni tokens. */
async function registrar({ idUsuario = null, correo = null, accion, entidad = null, idEntidad = null, detalle = null, ip = null }, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO LOG_AUDITORIA (id_usuario, correo, accion, entidad, id_entidad, detalle, ip)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [idUsuario, correo, accion, entidad, idEntidad, detalle, ip]
    );
    return r.insertId;
}

/**
 * Antigüedad en milisegundos (calculada por MySQL) de los LOGIN_FALLIDO del correo posteriores a su
 * último LOGIN_OK, dentro de `ventanaMinutos`. Orden: del más antiguo al más reciente (RNF-SEG-05).
 */
async function edadesFallosRecientes(correo, ventanaMinutos, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT TIMESTAMPDIFF(MICROSECOND, f.created_at, CURRENT_TIMESTAMP(3)) DIV 1000 AS edad_ms
           FROM LOG_AUDITORIA f
          WHERE f.correo = ? AND f.accion = 'LOGIN_FALLIDO'
            AND f.created_at > CURRENT_TIMESTAMP(3) - INTERVAL ? MINUTE
            AND f.created_at > COALESCE(
                  (SELECT MAX(o.created_at) FROM LOG_AUDITORIA o WHERE o.correo = ? AND o.accion = 'LOGIN_OK'),
                  '1000-01-01')
          ORDER BY f.created_at ASC, f.id_log ASC`,
        [correo, ventanaMinutos, correo]
    );
    return filas.map((f) => Number(f.edad_ms));
}

/** Eventos de un usuario o correo (para pruebas y futuras consultas de la bitácora). */
async function listarPorCorreo(correo, ejecutor = db) {
    return ejecutor.ejecutarConsulta(
        'SELECT id_usuario, correo, accion, entidad, id_entidad, detalle, ip FROM LOG_AUDITORIA WHERE correo = ? ORDER BY id_log',
        [correo]
    );
}

module.exports = { registrar, edadesFallosRecientes, listarPorCorreo };
