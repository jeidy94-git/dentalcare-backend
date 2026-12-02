/**
 * Fechas y horas en America/Bogota (constitución, principio IV).
 * Colombia no tiene horario de verano: el desfase es siempre -05:00.
 *
 * Convenciones: fecha = 'YYYY-MM-DD', hora = 'HH:MM' (24 h).
 */

const DESFASE_MS = 5 * 60 * 60 * 1000;
const MINUTOS_DIA = 24 * 60;

/** Date -> '2026-11-27T10:00:00.000-05:00' (null si no hay fecha). */
function isoBogota(fecha) {
    if (!fecha) return null;
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    if (Number.isNaN(d.getTime())) return null;
    return new Date(d.getTime() - DESFASE_MS).toISOString().replace('Z', '-05:00');
}

/** Fecha y hora actuales en Bogotá: { fecha: 'YYYY-MM-DD', hora: 'HH:MM', instante: Date }. */
function ahoraBogota(instante = new Date()) {
    const local = new Date(instante.getTime() - DESFASE_MS).toISOString();
    return { fecha: local.slice(0, 10), hora: local.slice(11, 16), instante };
}

/** Instante (Date) en que empieza una cita de Bogotá. */
function inicioDe(fecha, hora) {
    return new Date(`${fecha}T${String(hora).slice(0, 5)}:00-05:00`);
}

/** Fecha y hora de Bogotá para comparar en SQL: 'YYYY-MM-DD HH:MM:00'. */
function textoSqlBogota(instante) {
    const { fecha, hora } = ahoraBogota(instante);
    return `${fecha} ${hora}:00`;
}

/** 'HH:MM' -> minutos desde la medianoche. */
function aMinutos(hora) {
    const [h, m] = String(hora).slice(0, 5).split(':').map(Number);
    return h * 60 + m;
}

/** minutos -> 'HH:MM'. */
function deMinutos(total) {
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/** 'HH:MM' + minutos -> 'HH:MM', o null si pasa de la medianoche. */
function sumarMinutos(hora, minutos) {
    const total = aMinutos(hora) + minutos;
    return total >= MINUTOS_DIA ? null : deMinutos(total);
}

/** Día de la semana ISO: 1 = lunes … 7 = domingo. */
function diaSemana(fecha) {
    const d = new Date(`${fecha}T12:00:00Z`).getUTCDay();
    return d === 0 ? 7 : d;
}

/** 'YYYY-MM-DD' + n días. */
function sumarDias(fecha, dias) {
    const d = new Date(`${fecha}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
}

/**
 * 'YYYY-MM-DD' + n meses, conservando el día o recortándolo al último del mes (spec 010 · R-06):
 * 2027-01-31 + 1 = 2027-02-28. Se calcula siempre desde la fecha original para no arrastrar el recorte.
 */
function sumarMeses(fecha, meses) {
    const [a, m, d] = fecha.split('-').map(Number);
    const indice = a * 12 + (m - 1) + meses;
    const anio = Math.floor(indice / 12);
    const mes = (indice % 12) + 1;
    const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
    return `${anio}-${String(mes).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

/** Días entre dos fechas 'YYYY-MM-DD' (b - a). */
function diasEntre(a, b) {
    return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

/** Fechas desde..hasta (inclusive). */
function rangoFechas(desde, hasta) {
    const fechas = [];
    for (let f = desde; f <= hasta; f = sumarDias(f, 1)) fechas.push(f);
    return fechas;
}

/** ¿Se cruzan [a1, a2) y [b1, b2)? Los extremos que solo se tocan no se cruzan. */
function seCruzan(a1, a2, b1, b2) {
    return aMinutos(a1) < aMinutos(b2) && aMinutos(b1) < aMinutos(a2);
}

module.exports = {
    isoBogota,
    ahoraBogota,
    inicioDe,
    textoSqlBogota,
    aMinutos,
    deMinutos,
    sumarMinutos,
    diaSemana,
    sumarDias,
    sumarMeses,
    diasEntre,
    rangoFechas,
    seCruzan,
};
