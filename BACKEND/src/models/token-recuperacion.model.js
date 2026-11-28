/**
 * Modelo TOKEN_RECUPERACION (solo SQL). Spec 003 · HU-23 · RN-06 (1 hora, un solo uso).
 * Solo se guarda el hash SHA-256 del token. Las comparaciones de tiempo se hacen en MySQL
 * con NOW(3), para no depender de la zona horaria del proceso Node.
 */

const db = require('../config/database');

/** Crea un token que vence en `vigenciaMinutos`. Devuelve el id. */
async function crear({ idUsuario, tokenHash, vigenciaMinutos }, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO TOKEN_RECUPERACION (id_usuario, token_hash, expira_en)
         VALUES (?, ?, CURRENT_TIMESTAMP(3) + INTERVAL ? MINUTE)`,
        [idUsuario, tokenHash, vigenciaMinutos]
    );
    return r.insertId;
}

/** Anula (marca como usados) los tokens pendientes del usuario: un enlace nuevo invalida los anteriores. */
async function anularPendientes(idUsuario, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE TOKEN_RECUPERACION SET usado_en = CURRENT_TIMESTAMP(3) WHERE id_usuario = ? AND usado_en IS NULL',
        [idUsuario]
    );
    return r.affectedRows;
}

/**
 * Token por su hash con el estado de su usuario, o null.
 * `bloquear: true` agrega FOR UPDATE (usar dentro de una transacción) para que dos restablecimientos
 * simultáneos con el mismo enlace no lo usen dos veces.
 */
async function buscarPorHash(tokenHash, ejecutor = db, { bloquear = false } = {}) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT t.id_token, t.id_usuario, t.usado_en IS NOT NULL AS usado, t.expira_en <= CURRENT_TIMESTAMP(3) AS vencido,
                u.estado AS estado_usuario
           FROM TOKEN_RECUPERACION t JOIN USUARIO u ON u.id_usuario = t.id_usuario
          WHERE t.token_hash = ?${bloquear ? ' FOR UPDATE' : ''}`,
        [tokenHash]
    );
    if (filas.length === 0) return null;
    const f = filas[0];
    return {
        idToken: f.id_token,
        idUsuario: f.id_usuario,
        usado: Boolean(f.usado),
        vencido: Boolean(f.vencido),
        estadoUsuario: f.estado_usuario,
    };
}

async function marcarUsado(idToken, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE TOKEN_RECUPERACION SET usado_en = CURRENT_TIMESTAMP(3) WHERE id_token = ?',
        [idToken]
    );
    return r.affectedRows;
}

module.exports = { crear, anularPendientes, buscarPorHash, marcarUsado };
