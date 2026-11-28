/**
 * Planes de pago y abonos (spec 010 · HU-86, HU-87 · research R-06, R-07).
 * Reglas:
 *  FR-017/FR-018 Plan con cuota inicial (primer pago), número de cuotas (1..PLAN_MAX_CUOTAS, TBD-04) y periodicidad.
 *  FR-019 Cuotas iguales en pesos enteros; la última absorbe la diferencia.
 *  RN-21  Un abono no supera el saldo y se aplica a la cuota pendiente más antigua; con saldo 0 el plan
 *         y el cobro quedan PAGADOS.
 * Las funciones puras calcularCuotas, aplicarAbono y estadoPlan se exportan para las pruebas unitarias.
 */

const db = require('../config/database');
const cobroModel = require('../models/cobro.model');
const planModel = require('../models/plan-pago.model');
const auditoria = require('./auditoria.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { aCentavos, dePesos } = require('../utils/dinero');
const { leerPago } = require('../utils/pagos');
const { ahoraBogota, sumarDias, sumarMeses } = require('../utils/fechas');

const PERIODICIDADES = ['QUINCENAL', 'MENSUAL'];
const DIAS_QUINCENA = 15;
const PESO = 100; // centavos

const maxCuotas = () => Number(process.env.PLAN_MAX_CUOTAS) || 12;
const mayus = (v) => (v === undefined || v === null ? '' : String(v).trim().toUpperCase());

/** Fecha de la cuota `indice` (0 = la primera), siempre contada desde la primera (R-06). */
function vencimiento(fechaPrimera, periodicidad, indice) {
    return periodicidad === 'QUINCENAL' ? sumarDias(fechaPrimera, DIAS_QUINCENA * indice) : sumarMeses(fechaPrimera, indice);
}

/** FR-019: [{ numero, fechaVencimiento, valor (centavos) }]; cuotas en pesos enteros, la última con la diferencia. */
function calcularCuotas({ saldo, numeroCuotas, periodicidad, fechaPrimeraCuota }) {
    const base = Math.floor(saldo / numeroCuotas / PESO) * PESO;
    return Array.from({ length: numeroCuotas }, (_, i) => ({
        numero: i + 1,
        fechaVencimiento: vencimiento(fechaPrimeraCuota, periodicidad, i),
        valor: i === numeroCuotas - 1 ? saldo - base * (numeroCuotas - 1) : base,
    }));
}

/**
 * RN-21: aplica `valor` a las cuotas no pagadas por número ascendente (la más antigua primero).
 * Devuelve [{ idCuota, numero, valor, valorPagado, estado }] solo de las cuotas que tocó.
 */
function aplicarAbono(cuotas, valor) {
    let resto = valor;
    const aplicaciones = [];
    for (const cuota of [...cuotas].sort((a, b) => a.numero - b.numero)) {
        if (resto <= 0) break;
        if (cuota.estado === 'PAGADA') continue;
        const aplicado = Math.min(resto, cuota.valor - cuota.valorPagado);
        if (aplicado <= 0) continue;
        resto -= aplicado;
        const valorPagado = cuota.valorPagado + aplicado;
        aplicaciones.push({
            idCuota: cuota.idCuota, numero: cuota.numero, valor: aplicado, valorPagado,
            estado: valorPagado === cuota.valor ? 'PAGADA' : cuota.estado,
        });
    }
    return aplicaciones;
}

/** Estado del plan tras un abono: saldo 0 -> PAGADO; con cuotas VENCIDAS -> EN_MORA; si no -> VIGENTE. */
function estadoPlan(saldo, cuotas) {
    if (saldo === 0) return 'PAGADO';
    return cuotas.some((q) => q.estado === 'VENCIDA') ? 'EN_MORA' : 'VIGENTE';
}

const cuotaEnPesos = (q) => ({
    idCuota: q.idCuota, numero: q.numero, fechaVencimiento: q.fechaVencimiento,
    valor: dePesos(q.valor), valorPagado: dePesos(q.valorPagado), pendiente: dePesos(q.pendiente), estado: q.estado,
});

class PlanPagoService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
    }

    hoy() {
        return ahoraBogota(this.ahora()).fecha;
    }

    /** POST /cobros/:id/plan-pago (HU-86 · FR-017, FR-018, FR-019). */
    async crear(idCobro, datos = {}, actor = {}) {
        const hoy = this.hoy();
        const v = new Validador()
            .entero('numeroCuotas', datos.numeroCuotas, { max: maxCuotas() })
            .enLista('periodicidad', datos.periodicidad, PERIODICIDADES)
            .fecha('fechaPrimeraCuota', datos.fechaPrimeraCuota, { obligatorio: false });
        if (!v.errores.fechaPrimeraCuota && datos.fechaPrimeraCuota && datos.fechaPrimeraCuota <= hoy) {
            v.agregar('fechaPrimeraCuota', 'Debe ser una fecha futura');
        }
        let cuotaInicial = 0;
        if (datos.cuotaInicial !== undefined && datos.cuotaInicial !== null && datos.cuotaInicial !== '') {
            cuotaInicial = aCentavos(datos.cuotaInicial);
            if (cuotaInicial === null || typeof datos.cuotaInicial === 'boolean') v.agregar('cuotaInicial', 'Debe ser un valor numérico mayor o igual a 0 con máximo 2 decimales');
        }
        const pagoInicial = cuotaInicial > 0
            ? leerPago(v, '', { metodo: datos.metodo, valor: datos.cuotaInicial, referencia: datos.referencia })
            : null;
        v.validar();

        const numeroCuotas = Number(datos.numeroCuotas);
        const periodicidad = mayus(datos.periodicidad);
        const fechaPrimeraCuota = datos.fechaPrimeraCuota || vencimiento(hoy, periodicidad, 1);

        let idPlanPago;
        try {
            idPlanPago = await db.transaccion(async (tx) => {
                const cobro = await cobroModel.bloquearCobro(idCobro, tx);
                if (!cobro) throw new ErrorNegocio(404, 'COBRO_NO_EXISTE', 'Cobro no encontrado');
                if (cobro.estado === 'ANULADO') throw new ErrorNegocio(409, 'COBRO_ANULADO', 'El cobro está anulado');
                if (cobro.formaPago !== 'PLAN_PAGO') throw new ErrorNegocio(409, 'COBRO_DE_CONTADO', 'El cobro es de contado: no admite plan de pago');
                if (await planModel.deCobro(idCobro, tx)) throw this.#planYaExiste();
                if (cuotaInicial >= cobro.total) {
                    throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { cuotaInicial: `Debe ser menor que el total (${dePesos(cobro.total)})` });
                }
                const saldo = cobro.total - cuotaInicial;
                const cuotas = calcularCuotas({ saldo, numeroCuotas, periodicidad, fechaPrimeraCuota });
                if (cuotas.some((q) => q.valor <= 0)) {
                    throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { numeroCuotas: 'El saldo no alcanza para tantas cuotas' });
                }
                const id = await planModel.insertarPlan({ idCobro, cuotaInicial, numeroCuotas, periodicidad, fechaPrimeraCuota, saldo }, tx);
                await planModel.insertarCuotas(id, cuotas, tx);
                if (pagoInicial) {
                    await cobroModel.insertarPago(idCobro, { ...pagoInicial, concepto: 'CUOTA_INICIAL', idRegistradoPor: actor.idUsuario }, tx);
                }
                return id;
            });
        } catch (error) {
            if (error?.code === 'ER_DUP_ENTRY' && String(error.message).includes('uq_plan_cobro')) throw this.#planYaExiste();
            throw error;
        }

        await auditoria.registrar({
            accion: auditoria.ACCIONES.CREAR_PLAN_PAGO, idUsuario: actor.idUsuario, entidad: 'PLAN_PAGO', idEntidad: idPlanPago,
            detalle: `Cobro ${idCobro}: inicial ${dePesos(cuotaInicial)}, ${numeroCuotas} cuotas ${periodicidad}`,
        });
        return this.obtener(idPlanPago);
    }

    /** GET /planes-pago/:id (HU-86 esc. 3): cronograma con valor, vencimiento y estado, y los pagos. */
    async obtener(idPlanPago) {
        const plan = await planModel.buscarPorId(idPlanPago);
        if (!plan) throw new ErrorNegocio(404, 'PLAN_NO_EXISTE', 'Plan de pago no encontrado');
        const [cuotas, pagos, cobro] = await Promise.all([
            planModel.cuotasDe(idPlanPago),
            cobroModel.pagosDe(plan.idCobro),
            cobroModel.buscarPorId(plan.idCobro),
        ]);
        return {
            idPlanPago: plan.idPlanPago,
            cobro: { idCobro: cobro.idCobro, numero: cobro.numero, total: dePesos(cobro.total), estado: cobro.estado, paciente: cobro.paciente },
            cuotaInicial: dePesos(plan.cuotaInicial),
            numeroCuotas: plan.numeroCuotas,
            periodicidad: plan.periodicidad,
            fechaPrimeraCuota: plan.fechaPrimeraCuota,
            saldo: dePesos(plan.saldo),
            estado: plan.estado,
            cuotas: cuotas.map(cuotaEnPesos),
            pagos: pagos.map((p) => ({
                idPago: p.idPago, concepto: p.concepto, metodo: p.metodo, valor: dePesos(p.valor), referencia: p.referencia, fecha: p.fecha,
                cuotas: p.cuotas.map((a) => ({ idCuota: a.idCuota, numeroCuota: a.numeroCuota, valor: dePesos(a.valor) })),
            })),
        };
    }

    /** POST /planes-pago/:id/abonos (HU-87 · FR-020, FR-021, FR-022, RN-21): research R-07. */
    async abonar(idPlanPago, datos = {}, actor = {}) {
        const v = new Validador();
        const pago = leerPago(v, '', datos);
        v.validar();

        const resultado = await db.transaccion(async (tx) => {
            const plan = await planModel.bloquearPlan(idPlanPago, tx);
            if (!plan) throw new ErrorNegocio(404, 'PLAN_NO_EXISTE', 'Plan de pago no encontrado');
            if (!['VIGENTE', 'EN_MORA'].includes(plan.estado)) {
                throw new ErrorNegocio(409, 'PLAN_NO_VIGENTE', `El plan está ${plan.estado.toLowerCase()}: no recibe abonos`);
            }
            if (pago.valor > plan.saldo) {
                throw new ErrorNegocio(422, 'ABONO_MAYOR_AL_SALDO', `El abono supera el saldo del plan (${dePesos(plan.saldo)})`,
                    { valor: `Máximo ${dePesos(plan.saldo)}`, saldo: dePesos(plan.saldo) });
            }
            const cuotas = await planModel.cuotasDe(idPlanPago, tx, { bloquear: true });
            const aplicaciones = aplicarAbono(cuotas, pago.valor);
            const idPago = await cobroModel.insertarPago(plan.idCobro, { ...pago, concepto: 'ABONO', idRegistradoPor: actor.idUsuario }, tx);
            for (const a of aplicaciones) await planModel.actualizarCuota(a.idCuota, a, tx);
            await planModel.insertarPagoCuota(idPago, aplicaciones, tx);

            const saldo = plan.saldo - pago.valor;
            const tocadas = new Map(aplicaciones.map((a) => [a.idCuota, a]));
            const estado = estadoPlan(saldo, cuotas.map((q) => ({ ...q, ...(tocadas.get(q.idCuota) ?? {}) })));
            await planModel.actualizarPlan(idPlanPago, { saldo, estado }, tx);
            const estadoCobro = estado === 'PAGADO' ? 'PAGADO' : plan.cobro.estado;
            if (estado === 'PAGADO') await cobroModel.cambiarEstado(plan.idCobro, 'PAGADO', tx);
            return { idPago, aplicaciones, saldo, estado, estadoCobro, idCobro: plan.idCobro };
        });

        await auditoria.registrar({
            accion: auditoria.ACCIONES.REGISTRAR_ABONO, idUsuario: actor.idUsuario, entidad: 'PAGO', idEntidad: resultado.idPago,
            detalle: `Plan ${idPlanPago}: abono ${dePesos(pago.valor)} ${pago.metodo}; saldo ${dePesos(resultado.saldo)}`,
        });
        const registrado = await cobroModel.buscarPago(resultado.idPago);
        return {
            pago: { idPago: registrado.idPago, idCobro: registrado.idCobro, concepto: registrado.concepto, metodo: registrado.metodo, valor: dePesos(registrado.valor), referencia: registrado.referencia, fecha: registrado.fecha },
            aplicado: resultado.aplicaciones.map((a) => ({ idCuota: a.idCuota, numeroCuota: a.numero, valor: dePesos(a.valor) })),
            saldo: dePesos(resultado.saldo),
            estadoPlan: resultado.estado,
            estadoCobro: resultado.estadoCobro,
            comprobante: `/api/v1/pagos/${resultado.idPago}/pdf`,
        };
    }

    #planYaExiste() {
        return new ErrorNegocio(409, 'PLAN_YA_EXISTE', 'El cobro ya tiene un plan de pago');
    }
}

module.exports = new PlanPagoService();
module.exports.calcularCuotas = calcularCuotas;
module.exports.aplicarAbono = aplicarAbono;
module.exports.estadoPlan = estadoPlan;
module.exports.vencimiento = vencimiento;
