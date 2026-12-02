/**
 * Festivos oficiales de Colombia (spec 008 · RN-28, FR-026 · spec 013 · integración con Nager.Date).
 *
 * Fuente: Nager.Date  GET {FESTIVOS_URL}/{anio}/CO  (pública, sin API key; solo se envían el año y el país).
 *  - fetch nativo con tiempo máximo (FESTIVOS_TIMEOUT_MS, 3000 por defecto).
 *  - Caché en memoria por año durante 24 h (solo lo que viene de Nager.Date).
 *  - Fallas del proveedor clasificadas como 502 / 503 / 504 (spec 013). El endpoint las expone; las reglas
 *    internas usan el respaldo: cálculo local de los 18 festivos de ley (Ley 51 de 1983: fijos, Ley Emiliani
 *    y los que dependen de la Pascua). No se cachea: se reintenta la API la próxima vez.
 *  - Ajustes: FESTIVOS_EXCLUIR=YYYY-MM-DD,…  y  FESTIVOS_INCLUIR=YYYY-MM-DD:Nombre,…
 *  - FESTIVOS_MODO=local (pruebas) no usa la red.
 */

const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { sumarDias, diaSemana } = require('../utils/fechas');

const URL_POR_DEFECTO = 'https://date.nager.at/api/v3/PublicHolidays';
const VIGENCIA_CACHE_MS = 24 * 60 * 60 * 1000;
const cache = new Map();

// ------------------------------------------------------------------ cálculo local (respaldo)

/** Domingo de Pascua (algoritmo anónimo gregoriano) -> 'YYYY-MM-DD'. */
function pascua(anio) {
    const a = anio % 19;
    const b = Math.floor(anio / 100);
    const c = anio % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Ley Emiliani: si no cae en lunes, se traslada al lunes siguiente. */
function aLunes(fecha) {
    const dia = diaSemana(fecha);
    return dia === 1 ? fecha : sumarDias(fecha, 8 - dia);
}

/** Los 18 festivos de ley de un año, ordenados por fecha. */
function calcularFestivosColombia(anio) {
    const f = (mesDia) => `${anio}-${mesDia}`;
    const p = pascua(anio);
    const lista = [
        { fecha: f('01-01'), nombre: 'Año Nuevo' },
        { fecha: aLunes(f('01-06')), nombre: 'Día de los Reyes Magos' },
        { fecha: aLunes(f('03-19')), nombre: 'Día de San José' },
        { fecha: sumarDias(p, -3), nombre: 'Jueves Santo' },
        { fecha: sumarDias(p, -2), nombre: 'Viernes Santo' },
        { fecha: f('05-01'), nombre: 'Día del Trabajo' },
        { fecha: sumarDias(p, 43), nombre: 'Ascensión del Señor' },
        { fecha: sumarDias(p, 64), nombre: 'Corpus Christi' },
        { fecha: sumarDias(p, 71), nombre: 'Sagrado Corazón' },
        { fecha: aLunes(f('06-29')), nombre: 'San Pedro y San Pablo' },
        { fecha: f('07-20'), nombre: 'Día de la Independencia' },
        { fecha: f('08-07'), nombre: 'Batalla de Boyacá' },
        { fecha: aLunes(f('08-15')), nombre: 'La Asunción de la Virgen' },
        { fecha: aLunes(f('10-12')), nombre: 'Día de la Raza' },
        { fecha: aLunes(f('11-01')), nombre: 'Día de Todos los Santos' },
        { fecha: aLunes(f('11-11')), nombre: 'Independencia de Cartagena' },
        { fecha: f('12-08'), nombre: 'Día de la Inmaculada Concepción' },
        { fecha: f('12-25'), nombre: 'Navidad' },
    ];
    return lista.sort((x, y) => x.fecha.localeCompare(y.fecha));
}

// ------------------------------------------------------------------ Nager.Date

const PROVEEDOR = 'Nager.Date';

/**
 * Fallas del proveedor externo como ErrorNegocio (spec 013 · FR-002):
 *   504 PROVEEDOR_TIEMPO_AGOTADO      no respondió dentro de FESTIVOS_TIMEOUT_MS (o respondió 504)
 *   503 PROVEEDOR_NO_DISPONIBLE       sin conexión (DNS, conexión rechazada) o respondió 503 / 429
 *   502 PROVEEDOR_RESPUESTA_INVALIDA  respondió otro error HTTP, un JSON inválido o un formato inesperado
 * `details` nunca lleva la URL completa ni datos del usuario: solo el proveedor y la causa.
 */
function errorProveedor(status, mensaje, detalles = {}, cabeceras = null) {
    const codigos = { 502: 'PROVEEDOR_RESPUESTA_INVALIDA', 503: 'PROVEEDOR_NO_DISPONIBLE', 504: 'PROVEEDOR_TIEMPO_AGOTADO' };
    return new ErrorNegocio(status, codigos[status], mensaje, { proveedor: PROVEEDOR, ...detalles }, cabeceras);
}

async function consultarNager(anio) {
    const base = (process.env.FESTIVOS_URL || URL_POR_DEFECTO).replace(/\/+$/, '');
    const timeout = Number(process.env.FESTIVOS_TIMEOUT_MS) || 3000;

    let respuesta;
    try {
        respuesta = await fetch(`${base}/${anio}/CO`, {
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(timeout),
        });
    } catch (error) {
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
            throw errorProveedor(504, `${PROVEEDOR} no respondió en ${timeout} ms`, { timeoutMs: timeout });
        }
        throw errorProveedor(503, `No se pudo conectar con ${PROVEEDOR}`, { causa: error?.cause?.code || error?.message || 'desconocida' });
    }

    if (!respuesta.ok) {
        const statusProveedor = respuesta.status;
        if (statusProveedor === 504) {
            throw errorProveedor(504, `${PROVEEDOR} agotó su tiempo de respuesta`, { statusProveedor });
        }
        if (statusProveedor === 503 || statusProveedor === 429) {
            const reintentar = respuesta.headers?.get?.('retry-after');
            throw errorProveedor(503, `${PROVEEDOR} no está disponible en este momento`, { statusProveedor },
                reintentar ? { 'Retry-After': reintentar } : null);
        }
        throw errorProveedor(502, `${PROVEEDOR} respondió HTTP ${statusProveedor}`, { statusProveedor });
    }

    let datos;
    try {
        datos = await respuesta.json();
    } catch {
        throw errorProveedor(502, `${PROVEEDOR} devolvió un JSON inválido`);
    }
    const valido = Array.isArray(datos) && datos.length > 0
        && datos.every((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && typeof d.localName === 'string');
    if (!valido) throw errorProveedor(502, `${PROVEEDOR} devolvió un formato inesperado`);
    return datos.map((d) => ({ fecha: d.date, nombre: d.localName })).sort((x, y) => x.fecha.localeCompare(y.fecha));
}

// ------------------------------------------------------------------ ajustes por .env

function leerAjustes(anio) {
    const prefijo = `${anio}-`;
    const excluidos = String(process.env.FESTIVOS_EXCLUIR || '')
        .split(',').map((s) => s.trim()).filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && s.startsWith(prefijo));
    const incluidos = String(process.env.FESTIVOS_INCLUIR || '')
        .split(',').map((s) => s.trim()).filter(Boolean)
        .map((s) => {
            const [fecha, ...nombre] = s.split(':');
            return { fecha: fecha.trim(), nombre: nombre.join(':').trim() || 'Festivo configurado' };
        })
        .filter((i) => /^\d{4}-\d{2}-\d{2}$/.test(i.fecha) && i.fecha.startsWith(prefijo));
    return { excluidos, incluidos };
}

function aplicarAjustes(lista, { excluidos, incluidos }) {
    const resultado = lista.filter((f) => !excluidos.includes(f.fecha));
    for (const extra of incluidos) {
        if (!resultado.some((f) => f.fecha === extra.fecha)) resultado.push(extra);
    }
    return resultado.sort((x, y) => x.fecha.localeCompare(y.fecha));
}

// ------------------------------------------------------------------ API pública del servicio

/**
 * { anio, fuente: 'nager' | 'cache' | 'calculo-local', festivos: [{ fecha, nombre }], ajustes, errorProveedor } (FR-027).
 *
 * - `estricto: true` (spec 013, lo usa GET /citas/festivos): si Nager.Date falla, lanza 502 / 503 / 504.
 * - `estricto: false` (por defecto; agendar, disponibilidad, asistencia): usa el cálculo local para no agendar
 *   un festivo por falta de red (RN-28), pero no en silencio: `errorProveedor` dice qué falló.
 */
async function festivosDe(anio, { estricto = false } = {}) {
    new Validador().entero('anio', anio, { min: 2000, max: 2100 }).validar();
    const numero = Number(anio);
    let base;
    let fuente;
    let fallaProveedor = null;

    if (String(process.env.FESTIVOS_MODO || 'api').toLowerCase() === 'local') {
        base = calcularFestivosColombia(numero);
        fuente = 'calculo-local';
    } else {
        const guardado = cache.get(numero);
        if (guardado && guardado.vence > Date.now()) {
            base = guardado.festivos;
            fuente = 'cache';
        } else {
            try {
                base = await consultarNager(numero);
                cache.set(numero, { festivos: base, vence: Date.now() + VIGENCIA_CACHE_MS });
                fuente = 'nager';
            } catch (error) {
                if (estricto || !(error instanceof ErrorNegocio)) throw error;
                if (process.env.NODE_ENV !== 'test') {
                    console.warn(`[festivos] ${error.status} ${error.codigo}: ${error.message}; se usa el cálculo local de ${numero}`);
                }
                base = calcularFestivosColombia(numero);
                fuente = 'calculo-local';
                fallaProveedor = { status: error.status, code: error.codigo, message: error.message };
            }
        }
    }

    const ajustes = leerAjustes(numero);
    return { anio: numero, fuente, festivos: aplicarAjustes(base, ajustes), ajustes, errorProveedor: fallaProveedor };
}

/** ¿Es festivo esa fecha? -> { festivo: true, nombre } | { festivo: false } (FR-026). */
async function esFestivo(fecha) {
    const { festivos } = await festivosDe(Number(String(fecha).slice(0, 4)));
    const encontrado = festivos.find((f) => f.fecha === fecha);
    return encontrado ? { festivo: true, nombre: encontrado.nombre } : { festivo: false };
}

/** RN-28: lanza 422 FECHA_FESTIVA si la fecha es festivo. */
async function exigirNoFestivo(fecha) {
    const resultado = await esFestivo(fecha);
    if (resultado.festivo) {
        throw new ErrorNegocio(422, 'FECHA_FESTIVA', `La fecha es festivo en Colombia: ${resultado.nombre}`, {
            fecha: `Es festivo: ${resultado.nombre}`,
        });
    }
}

function limpiarCache() {
    cache.clear();
}

module.exports = { festivosDe, esFestivo, exigirNoFestivo, calcularFestivosColombia, pascua, limpiarCache };
