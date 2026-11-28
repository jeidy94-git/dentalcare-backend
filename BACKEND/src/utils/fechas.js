/**
 * Fechas en ISO-8601 con la zona America/Bogota (constitución, principio IV).
 * Colombia no tiene horario de verano: el desfase es siempre -05:00.
 */

const DESFASE_MS = 5 * 60 * 60 * 1000;

/** Date -> '2026-11-27T10:00:00.000-05:00' (null si no hay fecha). */
function isoBogota(fecha) {
    if (!fecha) return null;
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(d.getTime() - DESFASE_MS).toISOString().replace('Z', '-05:00');
}

module.exports = { isoBogota };
