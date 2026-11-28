/**
 * Festivos oficiales de Colombia (spec 008 · RN-28, FR-026, FR-027 · research R-02).
 *
 * Fuente: Nager.Date  GET {FESTIVOS_URL}/{anio}/CO  (pública, sin API key; solo se envían el año y el país).
 *  - fetch nativo con tiempo máximo (FESTIVOS_TIMEOUT_MS, 3000 por defecto).
 *  - Caché en memoria por año durante 24 h (solo lo que viene de Nager.Date).
 *  - Respaldo seguro: si la red falla, cálculo local de los 18 festivos de ley (Ley 51 de 1983:
 *    fijos, Ley Emiliani y los que dependen de la Pascua). No se cachea: se reintenta la API la próxima vez.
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

async function consultarNager(anio) {
    const base = (process.env.FESTIVOS_URL || URL_POR_DEFECTO).replace(/\/+$/, '');
    const timeout = Number(process.env.FESTIVOS_TIMEOUT_MS) || 3000;
    const respuesta = await fetch(`${base}/${anio}/CO`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(timeout),
    });
    if (!respuesta.ok) throw new Error(`Nager.Date respondió HTTP ${respuesta.status}`);
    const datos = await respuesta.json();
    const valido = Array.isArray(datos) && datos.length > 0
        && datos.every((d) => d && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && typeof d.localName === 'string');
    if (!valido) throw new Error('Nager.Date devolvió un formato inesperado');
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

/** { anio, fuente: 'nager' | 'cache' | 'calculo-local', festivos: [{ fecha, nombre }], ajustes } (FR-027). */
async function festivosDe(anio) {
    new Validador().entero('anio', anio, { min: 2000, max: 2100 }).validar();
    const numero = Number(anio);
    let base;
    let fuente;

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
                if (process.env.NODE_ENV !== 'test') {
                    console.warn(`[festivos] Nager.Date no disponible (${error.message}); se usa el cálculo local de ${numero}`);
                }
                base = calcularFestivosColombia(numero);
                fuente = 'calculo-local';
            }
        }
    }

    const ajustes = leerAjustes(numero);
    return { anio: numero, fuente, festivos: aplicarAjustes(base, ajustes), ajustes };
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
