/**
 * Servicio del Tablero de indicadores (spec 012 · HU-91 a HU-96). Solo lectura; se calcula en cada consulta,
 * así que refleja al instante cada cobro, abono o anulación (FR-003, RN-24).
 * Contrato: specs/012-tablero-indicadores/contracts/indicadores.api.md · Decisiones: research.md
 *
 * Acceso (research R-01, sin tocar seed.sql):
 *   HU-91, HU-92, HU-93 -> tablero.ver o cobros.ver (la Recepcionista ya ve todos los cobros y sus totales).
 *   HU-95              -> tablero.ver + insumos.ver.      HU-96 -> tablero.ver.
 *   HU-94 reutiliza GET /tratamientos?estado=activo de la spec 007 (meta.total).
 * Usa la 011 por insumoService.masConsumidos y los nombres de especialistas por el puerto `especialistas` (008/004).
 */

const indicadorModel = require('../models/indicador.model');
const insumoService = require('./insumo.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { ahoraBogota, sumarDias, sumarMeses } = require('../utils/fechas');

const METODOS = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'];
const TOP_POR_DEFECTO = 5;
const UMBRAL_INSUMOS = 5; // FR-005: «menos de 5 unidades o su mínimo configurado» -> el mayor de los dos
const SIN_DATOS = 'Sin datos para el periodo';

const sinPermiso = () => new ErrorNegocio(403, 'SIN_PERMISO', 'No tiene permiso para ver este indicador');
const redondear = (valor) => Math.round(valor * 100) / 100;
const sumar = (filas, campo = 'total') => redondear(filas.reduce((s, f) => s + f[campo], 0));

/** HU-93 / HU-96: los tres métodos siempre presentes (series completas para los gráficos). */
function porMetodo(filas) {
    return METODOS.map((metodo) => {
        const f = filas.find((x) => x.metodo === metodo);
        return { metodo, total: f ? f.total : 0, pagos: f ? f.pagos : 0 };
    });
}

class IndicadorService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
    }

    hoy() {
        return ahoraBogota(this.ahora()).fecha;
    }

    // ------------------------------------------------------------------ HU-91

    /** GET /indicadores/tratamientos-por-especialista?fecha (FR-001): todos los especialistas activos, con 0 si no tienen. */
    async tratamientosPorEspecialista(consulta = {}, actor) {
        this.#exigirCaja(actor);
        const fecha = this.#fecha(consulta.fecha);
        const [conteos, activos] = await Promise.all([
            indicadorModel.tratamientosPorEspecialista(fecha, fecha),
            puertos.especialistas.listarActivos(),
        ]);
        const porId = new Map(conteos.map((c) => [c.idEspecialista, c]));
        const ids = new Set([...activos.map((e) => e.idEspecialista), ...conteos.map((c) => c.idEspecialista)]);
        const nombres = new Map(activos.map((e) => [e.idEspecialista, e]));
        for (const id of ids) {
            if (!nombres.has(id)) nombres.set(id, (await puertos.especialistas.obtener(id)) || { nombre: null, apellido: null });
        }
        const filas = [...ids].map((id) => ({
            idEspecialista: id,
            nombre: nombres.get(id).nombre,
            apellido: nombres.get(id).apellido,
            tratamientos: porId.get(id)?.tratamientos ?? 0,
            cobros: porId.get(id)?.cobros ?? 0,
        }));
        const maximo = Math.max(0, ...filas.map((f) => f.tratamientos));
        filas.sort((a, b) => b.tratamientos - a.tratamientos || String(a.apellido).localeCompare(String(b.apellido), 'es'));
        const total = sumar(filas, 'tratamientos');
        return {
            fecha,
            especialistas: filas.map((f) => ({ ...f, esMayor: maximo > 0 && f.tratamientos === maximo })),
            total,
            ...this.#sinDatos(total === 0),
        };
    }

    // ------------------------------------------------------------------ HU-92

    /** GET /indicadores/tratamientos-top?mes&limite (FR-002): por cantidad vendida, con ingreso bruto. */
    async tratamientosTop(consulta = {}, actor) {
        this.#exigirCaja(actor);
        const v = new Validador().entero('limite', consulta.limite, { obligatorio: false, min: 1, max: 20 });
        const { mes, desde, hasta } = this.#mes(consulta.mes, v);
        const limite = consulta.limite ? Number(consulta.limite) : TOP_POR_DEFECTO;
        const tratamientos = await indicadorModel.tratamientosTop(desde, hasta, limite);
        return { mes, tratamientos, ...this.#sinDatos(tratamientos.length === 0) };
    }

    // ------------------------------------------------------------------ HU-93

    /** GET /indicadores/ingresos-dia?fecha (FR-003, SC-002): recaudado por método, sin cobros anulados. */
    async ingresosDia(consulta = {}, actor) {
        this.#exigirCaja(actor);
        const fecha = this.#fecha(consulta.fecha);
        const metodos = porMetodo(await indicadorModel.recaudadoPorMetodo(fecha, fecha));
        const total = sumar(metodos);
        return { fecha, total, pagos: metodos.reduce((s, m) => s + m.pagos, 0), porMetodo: metodos, ...this.#sinDatos(total === 0) };
    }

    // ------------------------------------------------------------------ HU-95

    /** GET /indicadores/insumos?desde&hasta (FR-005): más consumidos (por defecto los últimos 7 días) y en alerta. */
    async insumos(consulta = {}, actor) {
        if (!actor?.permisos?.has('tablero.ver') || !actor.permisos.has('insumos.ver')) throw sinPermiso();
        const v = new Validador().fecha('desde', consulta.desde, { obligatorio: false }).fecha('hasta', consulta.hasta, { obligatorio: false });
        v.validar();
        const hasta = consulta.hasta || this.hoy();
        const desde = consulta.desde || sumarDias(hasta, -6);
        if (hasta < desde) throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { hasta: 'Debe ser igual o posterior a desde' });
        const [masConsumidos, enAlerta] = await Promise.all([
            insumoService.masConsumidos({ desde, hasta, limite: TOP_POR_DEFECTO }),
            indicadorModel.insumosEnAlerta(UMBRAL_INSUMOS),
        ]);
        return {
            desde,
            hasta,
            masConsumidos,
            enAlerta,
            alerta: enAlerta.length ? `${enAlerta.length} insumo(s) con baja existencia: revise y registre la compra` : null,
            ...this.#sinDatos(masConsumidos.length === 0 && enAlerta.length === 0),
        };
    }

    // ------------------------------------------------------------------ HU-96

    /** GET /indicadores/mensual?mes (FR-006, FR-007): series para barras y circulares. */
    async mensual(consulta = {}, actor) {
        if (!actor?.permisos?.has('tablero.ver')) throw sinPermiso();
        const { mes, desde, hasta } = this.#mes(consulta.mes, new Validador());
        const [tratamientosTop, ganancias, metodosFilas, porEspecialistaFilas, insumos, activos] = await Promise.all([
            indicadorModel.tratamientosTop(desde, hasta, TOP_POR_DEFECTO),
            indicadorModel.facturado(desde, hasta),
            indicadorModel.recaudadoPorMetodo(desde, hasta),
            indicadorModel.recaudadoPorEspecialista(desde, hasta),
            insumoService.masConsumidos({ desde, hasta, limite: 10 }),
            puertos.especialistas.listarActivos(),
        ]);
        const metodos = porMetodo(metodosFilas);
        const nombres = new Map(activos.map((e) => [e.idEspecialista, e]));
        const pagosPorEspecialista = [];
        for (const f of porEspecialistaFilas.sort((a, b) => b.total - a.total)) {
            const e = f.idEspecialista === null ? null : nombres.get(f.idEspecialista) || (await puertos.especialistas.obtener(f.idEspecialista));
            pagosPorEspecialista.push({
                idEspecialista: f.idEspecialista,
                especialista: e ? `${e.nombre} ${e.apellido}` : 'Sin especialista (cobros sin cita)',
                total: f.total,
            });
        }
        const pagosTotales = { total: sumar(metodos), porMetodo: metodos };
        const vacio = ganancias.total === 0 && pagosTotales.total === 0 && insumos.length === 0;
        return {
            mes,
            tratamientosTop,
            ganancias: { facturadoNeto: ganancias.total, cobros: ganancias.cobros },
            pagosTotales,
            pagosPorEspecialista,
            insumos,
            ...this.#sinDatos(vacio),
        };
    }

    // ------------------------------------------------------------------ privados

    /** HU-91 a HU-93: tablero.ver o cobros.ver (research R-01). */
    #exigirCaja(actor) {
        const permisos = actor?.permisos;
        if (!permisos?.has('tablero.ver') && !permisos?.has('cobros.ver')) throw sinPermiso();
    }

    #sinDatos(vacio) {
        return { sinDatos: vacio, mensaje: vacio ? SIN_DATOS : null };
    }

    #fecha(valor) {
        new Validador().fecha('fecha', valor, { obligatorio: false }).validar();
        return valor ? String(valor).trim() : this.hoy();
    }

    /** 'AAAA-MM' (por defecto, el mes en curso de Bogotá) -> rango de su primer a su último día. */
    #mes(valor, v) {
        if (valor !== undefined && valor !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(valor).trim())) {
            v.agregar('mes', 'Use el formato AAAA-MM');
        }
        v.validar();
        const mes = valor ? String(valor).trim() : this.hoy().slice(0, 7);
        const desde = `${mes}-01`;
        return { mes, desde, hasta: sumarDias(sumarMeses(desde, 1), -1) };
    }
}

module.exports = new IndicadorService();
module.exports.UMBRAL_INSUMOS = UMBRAL_INSUMOS;
