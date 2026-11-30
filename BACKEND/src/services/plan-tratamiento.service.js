/**
 * Servicio de Planes de tratamiento (spec 009-historia-clinica · HU-76).
 * Reglas:
 *  FR-015 Tratamientos ACTIVOS (RN-12, spec 007) con pieza FDI opcional y precio (por defecto el del catálogo);
 *         el total lo calcula el backend (constitución IV). Queda PROPUESTO.
 *  FR-016 Estados: PROPUESTO -> ACEPTADO -> EN_CURSO -> TERMINADO (ACEPTADO también puede terminar).
 *         Marcar un ítem realizado pasa el plan de ACEPTADO a EN_CURSO, y cuando todos están realizados, a
 *         TERMINADO. Solo se marcan ítems de planes aceptados o en curso (HU-76 esc. 3).
 * Registra en la spec 007 el verificador de uso `planes_tratamiento` (RN-13).
 */

const db = require('../config/database');
const planModel = require('../models/plan-tratamiento.model');
const evolucionModel = require('../models/evolucion.model');
const tratamientoService = require('./tratamiento.service');
const historiaService = require('./historia-clinica.service');
const { TEMPORALES, PERMANENTES } = require('./odontograma.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { ahoraBogota } = require('../utils/fechas');

const { ACCIONES } = historiaService;
const ESTADOS = ['PROPUESTO', 'ACEPTADO', 'EN_CURSO', 'TERMINADO'];
const TRANSICIONES = Object.freeze({
    PROPUESTO: ['ACEPTADO'],
    ACEPTADO: ['EN_CURSO', 'TERMINADO'],
    EN_CURSO: ['TERMINADO'],
    TERMINADO: [],
});
const MAX_ITEMS = 20;

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const redondear = (n) => Math.round(n * 100) / 100;

class PlanTratamientoService {
    constructor() {
        this.ahora = () => new Date();
        tratamientoService.usos.registrar('planes_tratamiento', (idTratamiento) => planModel.usosDeTratamiento(idTratamiento));
    }

    /** POST /historias-clinicas/:id/planes-tratamiento (HU-76 esc. 1 · FR-015). */
    async crear(idHistoria, datos = {}, actor) {
        const items = datos.tratamientos;
        const v = new Validador();
        if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) {
            v.agregar('tratamientos', `Incluya entre 1 y ${MAX_ITEMS} tratamientos`);
        } else {
            items.forEach((item, i) => {
                v.entero(`tratamientos[${i}].idTratamiento`, item?.idTratamiento)
                    .precio(`tratamientos[${i}].precio`, item?.precio, { obligatorio: false, min: tratamientoService.PRECIO_MINIMO });
                const pieza = texto(item?.pieza);
                if (pieza && !(PERMANENTES.includes(Number(pieza)) || TEMPORALES.includes(Number(pieza)))) {
                    v.agregar(`tratamientos[${i}].pieza`, 'Pieza inexistente en la numeración FDI');
                }
            });
        }
        v.validar();

        const { ctx } = await historiaService.acceder(idHistoria, actor, { soloEspecialista: true });
        const limpios = [];
        for (const item of items) {
            const tratamiento = await tratamientoService.exigirActivo(Number(item.idTratamiento));
            limpios.push({
                idTratamiento: tratamiento.idTratamiento,
                pieza: texto(item.pieza) ? Number(item.pieza) : null,
                precio: texto(item.precio) ? Number(item.precio) : tratamiento.precio,
            });
        }
        const total = redondear(limpios.reduce((suma, i) => suma + i.precio, 0));
        const idPlan = await db.transaccion(async (tx) => {
            const id = await planModel.crear({ idHistoria, idEspecialista: ctx.idEspecialista, fecha: ahoraBogota(this.ahora()).fecha, total }, tx);
            await planModel.crearDetalles(id, limpios, tx);
            return id;
        });
        await historiaService.auditar(actor, ACCIONES.PLAN, idHistoria, `plan ${idPlan}`);
        return this.#conDetalles(await planModel.buscarPorId(idPlan));
    }

    /** GET /historias-clinicas/:id/planes-tratamiento. */
    async listar(idHistoria, actor) {
        await historiaService.acceder(idHistoria, actor);
        const planes = await planModel.deHistoria(idHistoria);
        const detalles = await planModel.detallesDe(planes.map((p) => p.idPlan));
        await historiaService.auditar(actor, ACCIONES.VER, idHistoria, 'planes de tratamiento');
        return planes.map((p) => historiaService.conAvance(p, detalles.get(p.idPlan)));
    }

    /** PATCH /planes-tratamiento/:id/estado (HU-76 esc. 2 · FR-016). */
    async cambiarEstado(idPlan, datos = {}, actor) {
        new Validador().enLista('estado', datos.estado, ESTADOS).validar();
        const estado = texto(datos.estado).toUpperCase();
        const plan = await this.#obtener(idPlan);
        await historiaService.acceder(plan.idHistoria, actor);
        if (plan.estado === estado) throw new ErrorNegocio(409, 'MISMO_ESTADO', `El plan ya está ${estado.toLowerCase()}`);
        if (!TRANSICIONES[plan.estado].includes(estado)) {
            throw new ErrorNegocio(409, 'TRANSICION_INVALIDA', `Un plan ${plan.estado.toLowerCase()} no puede pasar a ${estado.toLowerCase()}`, {
                permitidos: TRANSICIONES[plan.estado],
            });
        }
        if ((await planModel.cambiarEstado(idPlan, estado, plan.estado)) === 0) {
            throw new ErrorNegocio(409, 'DATOS_DESACTUALIZADOS', 'El estado del plan cambió; recargue los datos');
        }
        await historiaService.auditar(actor, ACCIONES.PLAN_ESTADO, plan.idHistoria, `plan ${idPlan}: ${plan.estado} -> ${estado}`);
        return this.#conDetalles(await planModel.buscarPorId(idPlan));
    }

    /** PATCH /planes-tratamiento/:id/detalles/:idDetalle { realizado, idEvolucion? } (HU-76 esc. 3 · FR-016). */
    async marcarDetalle(idPlan, idDetalle, datos = {}, actor) {
        const v = new Validador().entero('idEvolucion', datos.idEvolucion, { obligatorio: false });
        if (typeof datos.realizado !== 'boolean') v.agregar('realizado', 'Debe ser true o false');
        v.validar();

        const plan = await this.#obtener(idPlan);
        await historiaService.acceder(plan.idHistoria, actor, { soloEspecialista: true });
        if (!['ACEPTADO', 'EN_CURSO'].includes(plan.estado)) {
            throw new ErrorNegocio(409, 'PLAN_NO_EN_EJECUCION', 'Solo se marca el avance de planes aceptados o en curso', { estado: plan.estado });
        }
        const detalles = (await planModel.detallesDe([idPlan])).get(idPlan);
        if (!detalles.some((d) => d.idDetalle === idDetalle)) throw new ErrorNegocio(404, 'DETALLE_NO_EXISTE', 'El tratamiento no pertenece a este plan');

        const idEvolucion = texto(datos.idEvolucion) ? Number(datos.idEvolucion) : null;
        if (idEvolucion) {
            const evolucion = await evolucionModel.buscarPorId(idEvolucion);
            if (!evolucion || evolucion.idHistoria !== plan.idHistoria) {
                throw new ErrorNegocio(409, 'EVOLUCION_DE_OTRA_HISTORIA', 'La evolución no pertenece a la historia de este plan');
            }
        }

        await db.transaccion(async (tx) => {
            await planModel.bloquear(idPlan, tx);
            await planModel.marcarDetalle(idDetalle, datos.realizado, idEvolucion, tx);
            const actuales = (await planModel.detallesDe([idPlan], tx)).get(idPlan);
            const realizados = actuales.filter((d) => d.realizado).length;
            if (realizados === actuales.length) await planModel.cambiarEstado(idPlan, 'TERMINADO', plan.estado, tx);
            else if (realizados > 0 && plan.estado === 'ACEPTADO') await planModel.cambiarEstado(idPlan, 'EN_CURSO', 'ACEPTADO', tx);
        });
        await historiaService.auditar(actor, ACCIONES.PLAN_AVANCE, plan.idHistoria, `plan ${idPlan}, ítem ${idDetalle}: ${datos.realizado}`);
        return this.#conDetalles(await planModel.buscarPorId(idPlan));
    }

    async #obtener(idPlan) {
        const plan = await planModel.buscarPorId(idPlan);
        if (!plan) throw new ErrorNegocio(404, 'PLAN_NO_EXISTE', 'Plan de tratamiento no encontrado');
        return plan;
    }

    async #conDetalles(plan) {
        return historiaService.conAvance(plan, (await planModel.detallesDe([plan.idPlan])).get(plan.idPlan));
    }
}

module.exports = new PlanTratamientoService();
module.exports.TRANSICIONES = TRANSICIONES;
