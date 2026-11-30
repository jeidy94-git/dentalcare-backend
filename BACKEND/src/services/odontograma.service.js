/**
 * Servicio del Odontograma (spec 009-historia-clinica · HU-73).
 * Reglas:
 *  FR-007 Numeración FDI: permanentes 11–18, 21–28, 31–38, 41–48 y temporales 51–55, 61–65, 71–75, 81–85.
 *         Cada hallazgo trae color, símbolo y etiqueta: el estado no depende solo del color (WCAG).
 *  FR-008 / RN-18 Un registro nuevo de la misma pieza y superficie reemplaza al vigente; el anterior queda
 *         en el historial de la pieza (transacción con la historia bloqueada).
 *  FR-009 Pieza y superficie deben existir en la numeración FDI (422).
 *  HU-73 esc. 4 Temporales para menores de 12 años. La ficha mínima de PACIENTE aún no tiene fecha de
 *         nacimiento (la agrega la 006): mientras el puerto no la entregue, se admiten (research R-05).
 */

const db = require('../config/database');
const odontogramaModel = require('../models/odontograma.model');
const historiaModel = require('../models/historia-clinica.model');
const historiaService = require('./historia-clinica.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { ahoraBogota } = require('../utils/fechas');

const { ACCIONES } = historiaService;
const SUPERFICIES = ['VESTIBULAR', 'LINGUAL', 'MESIAL', 'DISTAL', 'OCLUSAL', 'COMPLETA'];
const HALLAZGOS = ['SANO', 'CARIES', 'OBTURADO', 'AUSENTE', 'EXTRACCION_INDICADA', 'ENDODONCIA', 'CORONA', 'SELLANTE', 'FRACTURA'];
const EDAD_TEMPORALES = 12;
const MAX_REGISTROS = 32;

/** Leyenda accesible (FR-007): color + símbolo + etiqueta. Colores de la convención odontológica. */
const LEYENDA = Object.freeze({
    SANO: { color: '#16A34A', simbolo: '✓', etiqueta: 'Sano' },
    CARIES: { color: '#DC2626', simbolo: '●', etiqueta: 'Caries' },
    OBTURADO: { color: '#2563EB', simbolo: '■', etiqueta: 'Obturado' },
    AUSENTE: { color: '#1E293B', simbolo: '✕', etiqueta: 'Ausente' },
    EXTRACCION_INDICADA: { color: '#DC2626', simbolo: '⊗', etiqueta: 'Extracción indicada' },
    ENDODONCIA: { color: '#7C3AED', simbolo: '▲', etiqueta: 'Endodoncia' },
    CORONA: { color: '#CA8A04', simbolo: '◯', etiqueta: 'Corona' },
    SELLANTE: { color: '#0F766E', simbolo: 'S', etiqueta: 'Sellante' },
    FRACTURA: { color: '#EA580C', simbolo: '⚡', etiqueta: 'Fractura' },
});

const rango = (cuadrantes, dientes) => cuadrantes.flatMap((c) => Array.from({ length: dientes }, (_, i) => c * 10 + i + 1));
const PERMANENTES = rango([1, 2, 3, 4], 8);
const TEMPORALES = rango([5, 6, 7, 8], 5);

const esPermanente = (p) => PERMANENTES.includes(p);
const esTemporal = (p) => TEMPORALES.includes(p);
const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const decorar = (r) => ({ ...r, ...LEYENDA[r.hallazgo] });

class OdontogramaService {
    constructor() {
        this.ahora = () => new Date();
    }

    /** GET /historias-clinicas/:id/odontograma (HU-73 esc. 1, 4). */
    async obtener(idHistoria, actor) {
        const { historia } = await historiaService.acceder(idHistoria, actor);
        const vigentes = (await odontogramaModel.vigentes(idHistoria)).map(decorar);
        const temporales = (await this.#admiteTemporales(historia.idPaciente)) || vigentes.some((r) => esTemporal(r.pieza));
        const piezas = [...PERMANENTES, ...(temporales ? TEMPORALES : [])].map((pieza) => ({
            pieza,
            tipo: esPermanente(pieza) ? 'PERMANENTE' : 'TEMPORAL',
            registros: vigentes.filter((r) => r.pieza === pieza),
        }));
        await historiaService.auditar(actor, ACCIONES.VER_ODONTOGRAMA, idHistoria);
        return { idHistoria, admiteTemporales: temporales, piezas, leyenda: LEYENDA, superficies: SUPERFICIES };
    }

    /** GET /historias-clinicas/:id/odontograma/piezas/:pieza: historial de la pieza (HU-73 esc. 3). */
    async historialDePieza(idHistoria, pieza, actor) {
        const numero = this.#validarPieza(pieza);
        await historiaService.acceder(idHistoria, actor);
        await historiaService.auditar(actor, ACCIONES.VER_ODONTOGRAMA, idHistoria, `pieza ${numero}`);
        return { pieza: numero, historial: (await odontogramaModel.historialDePieza(idHistoria, numero)).map(decorar) };
    }

    /**
     * POST /historias-clinicas/:id/odontograma (HU-73 esc. 2, 3 · FR-008, FR-009).
     * Cuerpo: { pieza, superficie, hallazgo } o { registros: [{ pieza, superficie, hallazgo }, …] } (hasta 32).
     */
    async registrar(idHistoria, datos = {}, actor) {
        const items = Array.isArray(datos.registros) ? datos.registros : [datos];
        const v = new Validador();
        if (!items.length || items.length > MAX_REGISTROS) v.agregar('registros', `Envíe entre 1 y ${MAX_REGISTROS} registros`);
        items.forEach((item, i) => {
            const pre = items.length > 1 || Array.isArray(datos.registros) ? `registros[${i}].` : '';
            const p = Number(texto(item?.pieza));
            if (!/^\d{2}$/.test(texto(item?.pieza)) || !(esPermanente(p) || esTemporal(p))) v.agregar(`${pre}pieza`, 'Pieza inexistente en la numeración FDI');
            v.enLista(`${pre}superficie`, item?.superficie, SUPERFICIES).enLista(`${pre}hallazgo`, item?.hallazgo, HALLAZGOS);
        });
        v.validar();
        const limpios = items.map((i) => ({ pieza: Number(i.pieza), superficie: texto(i.superficie).toUpperCase(), hallazgo: texto(i.hallazgo).toUpperCase() }));
        const claves = limpios.map((r) => `${r.pieza}-${r.superficie}`);
        if (new Set(claves).size !== claves.length) new Validador().agregar('registros', 'Hay pieza y superficie repetidas').validar();

        const { historia, ctx } = await historiaService.acceder(idHistoria, actor, { soloEspecialista: true });
        if (limpios.some((r) => esTemporal(r.pieza)) && !(await this.#admiteTemporales(historia.idPaciente))) {
            new Validador().agregar('pieza', `Las piezas temporales (51–85) solo se registran en menores de ${EDAD_TEMPORALES} años`).validar();
        }

        const ids = await db.transaccion(async (tx) => {
            await historiaModel.bloquear(idHistoria, tx);
            const creados = [];
            for (const r of limpios) {
                await odontogramaModel.retirarVigente(idHistoria, r.pieza, r.superficie, tx);
                creados.push(await odontogramaModel.crear({ ...r, idHistoria, idEspecialista: ctx.idEspecialista }, tx));
            }
            return creados;
        });
        await historiaService.auditar(actor, ACCIONES.ODONTOGRAMA, idHistoria, `piezas ${[...new Set(limpios.map((r) => r.pieza))].join(', ')}`);
        return (await odontogramaModel.buscarPorIds(ids)).map(decorar);
    }

    // ------------------------------------------------------------------ privados

    #validarPieza(pieza) {
        const n = Number(pieza);
        if (!/^\d{2}$/.test(texto(pieza)) || !(esPermanente(n) || esTemporal(n))) {
            new Validador().agregar('pieza', 'Pieza inexistente en la numeración FDI').validar();
        }
        return n;
    }

    /** HU-73 esc. 4. Sin fecha de nacimiento en el puerto (ficha mínima): se admiten (research R-05). */
    async #admiteTemporales(idPaciente) {
        const paciente = await puertos.pacientes.obtener(idPaciente);
        const nacimiento = paciente?.fechaNacimiento;
        if (!nacimiento) return true;
        const hoy = ahoraBogota(this.ahora()).fecha;
        const [a, m, d] = String(nacimiento).slice(0, 10).split('-').map(Number);
        const [ah, mh, dh] = hoy.split('-').map(Number);
        const edad = ah - a - (mh < m || (mh === m && dh < d) ? 1 : 0);
        return edad < EDAD_TEMPORALES;
    }
}

module.exports = new OdontogramaService();
module.exports.PERMANENTES = PERMANENTES;
module.exports.TEMPORALES = TEMPORALES;
module.exports.LEYENDA = LEYENDA;
