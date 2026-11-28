/**
 * Contrato de respuesta único (C3). TODA respuesta lleva exactamente estas cuatro claves:
 *   { ok: boolean, data: any | null, meta: object | null, error: { code, message, details? } | null }
 */

/** Construye el sobre C3. Úselo también en pruebas para comparar respuestas. */
function sobre({ ok, data = null, meta = null, error = null }) {
    return { ok, data, meta, error };
}

/** Respuesta exitosa. meta se usa en listados paginados: { page, limit, total }. */
function responder(res, data = null, { status = 200, meta = null } = {}) {
    return res.status(status).json(sobre({ ok: true, data, meta }));
}

/** Respuesta de error. details es opcional (p. ej. errores por campo en un 422). */
function responderError(res, status, code, message, details) {
    const error = { code, message };
    if (details !== undefined && details !== null) error.details = details;
    return res.status(status).json(sobre({ ok: false, error }));
}

module.exports = { sobre, responder, responderError };
