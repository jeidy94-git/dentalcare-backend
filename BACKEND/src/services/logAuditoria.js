/**
 * Servicio de LogAuditoria: bitácora (tabla LOG_AUDITORIA).
 * Lo usan los demás servicios para dejar registro de acciones importantes:
 * inicios de sesión, accesos a historias clínicas (RN-17), cambios de contraseña, etc.
 */

const db = require('../config/database');
const LogAuditoria = require('../models/LogAuditoria');
const { paginar } = require('../utils/validacion');

class LogAuditoriaService {
    /**
     * Registra un evento. Nunca debe guardar contraseñas ni tokens en "detalles".
     * Si falla, solo se informa en consola: la bitácora no debe tumbar la operación principal.
     */
    async registrar(idUsuario, accion, tablaAfectada, detalles = null) {
        try {
            await db.ejecutarConsulta(
                'INSERT INTO LOG_AUDITORIA (id_usuario, accion, tabla_afectada, detalles) VALUES (?, ?, ?, ?)',
                [idUsuario ?? null, String(accion).slice(0, 100), String(tablaAfectada).slice(0, 50), detalles]
            );
        } catch (error) {
            console.error('No se pudo registrar en la bitácora:', error.message);
        }
    }

    /** Consulta paginada; filtros: { idUsuario, accion, tabla, desde, hasta, page, limit }. */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.idUsuario) { condiciones.push('l.id_usuario = ?'); parametros.push(filtros.idUsuario); }
        if (filtros.accion) { condiciones.push('l.accion = ?'); parametros.push(String(filtros.accion).toUpperCase()); }
        if (filtros.tabla) { condiciones.push('l.tabla_afectada = ?'); parametros.push(String(filtros.tabla).toUpperCase()); }
        if (filtros.desde) { condiciones.push('l.fecha_evento >= ?'); parametros.push(filtros.desde); }
        if (filtros.hasta) { condiciones.push('l.fecha_evento < DATE_ADD(?, INTERVAL 1 DAY)'); parametros.push(filtros.hasta); }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(`SELECT COUNT(*) AS total FROM LOG_AUDITORIA l ${where}`, parametros);
        const filas = await db.ejecutarConsulta(
            `SELECT l.*, u.email
               FROM LOG_AUDITORIA l
               LEFT JOIN USUARIO u ON u.id_usuario = l.id_usuario
             ${where}
              ORDER BY l.fecha_evento DESC, l.id_log DESC
              LIMIT ? OFFSET ?`,
            [...parametros, limit, offset]
        );

        return {
            data: filas.map((f) => ({ ...LogAuditoria.fromRow(f).toJSON(), email: f.email })),
            meta: { page, limit, total: Number(total) },
        };
    }
}

module.exports = new LogAuditoriaService();
