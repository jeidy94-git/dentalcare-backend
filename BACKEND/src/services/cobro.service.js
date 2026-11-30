/**
 * Servicio de Cobros (spec 010-cobros-pagos · HU-78 a HU-85).
 * Reglas:
 *  RN-20 Un cobro tiene al menos un tratamiento; una cita se cobra una sola vez y solo si está REALIZADA.
 *  RN-22 Un cobro anulado no suma en los totales y no se elimina; si tuvo abonos de plan, exige la devolución.
 *  FR-002 Subtotal, descuento y total se calculan en el servidor, en centavos (research R-02).
 *  RNF-PRI-03 El paciente solo ve sus cobros (portal y PDF por identidad).
 *
 * Conexiones con otras specs al cargarse (research R-01):
 *  - configurar('cobros', { estadoCobro }) para la 008 (HU-58, HU-61).
 *  - tratamientoService.usos 'cobros' para la 007 (RN-13).
 *  - pendientes 'cobros_pendientes' para la 002 (RN-05).
 * Plan de pago y abonos: plan-pago.service · cartera: cartera.service · PDF: comprobante.service.
 */

const db = require('../config/database');
const cobroModel = require('../models/cobro.model');
const planModel = require('../models/plan-pago.model');
const citaModel = require('../models/cita.model');
const tratamientoService = require('./tratamiento.service');
const pendientes = require('./pendientes.service');
const auditoria = require('./auditoria.service');
const { puertos, configurar } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');
const { aCentavos, dePesos, sumar } = require('../utils/dinero');
const { leerPago } = require('../utils/pagos');

const FORMAS_PAGO = ['CONTADO', 'PLAN_PAGO'];
const ESTADOS = ['PAGADO', 'PENDIENTE', 'ANULADO'];
const MAX_TRATAMIENTOS = 20;
const MAX_CANTIDAD = 20;
const MAX_PAGOS = 10;

const sinPermiso = (mensaje = 'No tiene acceso a este cobro') => new ErrorNegocio(403, 'SIN_PERMISO', mensaje);
const mayus = (v) => (v === undefined || v === null ? '' : String(v).trim().toUpperCase());
const esDuplicado = (error, indice) => error?.code === 'ER_DUP_ENTRY' && String(error.message).includes(indice);

/** Saldo del cobro (research R-10): anulado 0, con plan el del plan, si no total − pagado. */
function saldoDe(cobro) {
    if (cobro.estado === 'ANULADO') return 0;
    if (cobro.idPlanPago) return cobro.planSaldo;
    return cobro.total - cobro.pagado;
}

const pagoEnPesos = (p) => ({
    idPago: p.idPago, concepto: p.concepto, metodo: p.metodo, valor: dePesos(p.valor), referencia: p.referencia, fecha: p.fecha,
    cuotas: p.cuotas.map((a) => ({ idCuota: a.idCuota, numeroCuota: a.numeroCuota, valor: dePesos(a.valor) })),
});

const cuotaEnPesos = (q) => ({
    idCuota: q.idCuota, numero: q.numero, fechaVencimiento: q.fechaVencimiento,
    valor: dePesos(q.valor), valorPagado: dePesos(q.valorPagado), pendiente: dePesos(q.pendiente), estado: q.estado,
});

/** Fila del listado (FR-009): sin detalle. */
function filaEnPesos(cobro) {
    return {
        idCobro: cobro.idCobro,
        numero: cobro.numero,
        fecha: cobro.fecha,
        paciente: { idPaciente: cobro.paciente.idPaciente, nombre: cobro.paciente.nombre, apellido: cobro.paciente.apellido, numeroDocumento: cobro.paciente.numeroDocumento },
        total: dePesos(cobro.total),
        pagado: dePesos(cobro.pagado),
        saldo: dePesos(saldoDe(cobro)),
        formaPago: cobro.formaPago,
        estado: cobro.estado,
        anulado: cobro.estado === 'ANULADO',
    };
}

class CobroService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();

        configurar('cobros', { estadoCobro: (idCita) => this.estadoCobro(idCita) });
        tratamientoService.usos.registrar(tratamientoService.TIPOS_USO.COBROS, (idTratamiento) =>
            cobroModel.usosDeTratamiento(idTratamiento)
        );
        pendientes.registrarVerificador(pendientes.TIPOS.COBROS_PENDIENTES, async (idUsuario) =>
            (await cobroModel.pendientesDeUsuario(idUsuario)).map((p) => ({ ...p, saldo: dePesos(p.saldo) }))
        );
    }

    // ------------------------------------------------------------------ puerto de la 008

    /** Puerto `cobros` (008 · HU-58, HU-61): exactamente { cobrada: false } o { cobrada: true, idCobro, numero }. */
    async estadoCobro(idCita) {
        const cobro = (await cobroModel.vigentesDeCitas([idCita])).get(idCita);
        return cobro ? { cobrada: true, idCobro: cobro.idCobro, numero: cobro.numero } : { cobrada: false };
    }

    // ------------------------------------------------------------------ alcance

    /** { tipo: 'personal' } con cobros.ver, o { tipo: 'paciente', idPaciente }; nadie más (RNF-PRI-03). */
    async alcanceDe(actor) {
        if (actor?.permisos?.has('cobros.ver')) return { tipo: 'personal' };
        const idPaciente = await puertos.pacientes.idPorUsuario(actor?.idUsuario);
        if (idPaciente) return { tipo: 'paciente', idPaciente };
        throw sinPermiso('No tiene permiso para ver cobros');
    }

    /** El cobro existe y el actor puede verlo (PDF, HU-84 esc. 2). Devuelve el cobro. */
    async exigirAcceso(idCobro, actor) {
        const cobro = await this.obtenerCobro(idCobro);
        const alcance = await this.alcanceDe(actor);
        if (alcance.tipo === 'paciente' && cobro.idPaciente !== alcance.idPaciente) throw sinPermiso();
        return cobro;
    }

    async obtenerCobro(idCobro, ejecutor) {
        const cobro = await cobroModel.buscarPorId(idCobro, ejecutor);
        if (!cobro) throw new ErrorNegocio(404, 'COBRO_NO_EXISTE', 'Cobro no encontrado');
        return cobro;
    }

    // ------------------------------------------------------------------ consultas

    /** GET /cobros (HU-81, HU-82 · FR-009, FR-011, FR-012): paginado, con totales sin anulados. */
    async listar(consulta = {}) {
        const v = new Validador()
            .entero('paciente', consulta.paciente, { obligatorio: false })
            .fecha('desde', consulta.desde, { obligatorio: false })
            .fecha('hasta', consulta.hasta, { obligatorio: false })
            .enLista('estado', consulta.estado, ESTADOS, { obligatorio: false })
            .enLista('formaPago', consulta.formaPago, FORMAS_PAGO, { obligatorio: false })
            .texto('q', consulta.q, { obligatorio: false, max: 60 });
        if (!v.errores.desde && !v.errores.hasta && consulta.desde && consulta.hasta && consulta.hasta < consulta.desde) {
            v.agregar('hasta', 'Debe ser igual o posterior a desde');
        }
        v.validar();

        const { page, limit, offset } = paginar(consulta);
        const filtros = {
            idPaciente: consulta.paciente ? Number(consulta.paciente) : null,
            desde: consulta.desde || null,
            hasta: consulta.hasta || null,
            estado: mayus(consulta.estado) || null,
            formaPago: mayus(consulta.formaPago) || null,
            q: limpio(consulta.q),
        };
        const [cobros, total, totales] = await Promise.all([
            cobroModel.listar({ ...filtros, limit, offset }),
            cobroModel.contar(filtros),
            cobroModel.totales(filtros),
        ]);
        return {
            data: cobros.map(filaEnPesos),
            meta: {
                page, limit, total,
                totales: { facturado: dePesos(totales.facturado), recaudado: dePesos(totales.recaudado), saldo: dePesos(totales.saldo) },
            },
        };
    }

    /** GET /cobros/:id (HU-81 esc. 2 · FR-010): encabezado, detalle, pagos, plan con cuotas y acciones. */
    async obtener(idCobro, actor) {
        return this.detalle(await this.obtenerCobro(idCobro), actor);
    }

    /** Arma el detalle completo de un cobro ya leído. */
    async detalle(cobro, actor) {
        const [detalle, pagos, plan] = await Promise.all([
            cobroModel.detalleDe([cobro.idCobro]),
            cobroModel.pagosDe(cobro.idCobro),
            cobro.idPlanPago ? planModel.buscarPorId(cobro.idPlanPago) : null,
        ]);
        const cuotas = plan ? await planModel.cuotasDe(plan.idPlanPago) : [];
        const anulado = cobro.estado === 'ANULADO';
        return {
            idCobro: cobro.idCobro,
            numero: cobro.numero,
            fecha: cobro.fecha,
            paciente: cobro.paciente,
            cita: cobro.cita,
            detalle: detalle.get(cobro.idCobro).map((d) => ({
                idTratamiento: d.idTratamiento, nombre: d.nombre, cantidad: d.cantidad,
                precioUnitario: dePesos(d.precioUnitario), subtotal: dePesos(d.subtotal),
            })),
            subtotal: dePesos(cobro.subtotal),
            descuento: dePesos(cobro.descuento),
            total: dePesos(cobro.total),
            pagado: dePesos(cobro.pagado),
            saldo: dePesos(saldoDe(cobro)),
            formaPago: cobro.formaPago,
            estado: cobro.estado,
            anulado,
            anulacion: cobro.anulacion
                ? { ...cobro.anulacion, devolucion: cobro.anulacion.devolucion ? { ...cobro.anulacion.devolucion, valor: dePesos(cobro.anulacion.devolucion.valor) } : null }
                : null,
            pagos: pagos.map(pagoEnPesos),
            plan: plan
                ? {
                    idPlanPago: plan.idPlanPago, cuotaInicial: dePesos(plan.cuotaInicial), numeroCuotas: plan.numeroCuotas,
                    periodicidad: plan.periodicidad, fechaPrimeraCuota: plan.fechaPrimeraCuota, saldo: dePesos(plan.saldo),
                    estado: plan.estado, cuotas: cuotas.map(cuotaEnPesos),
                }
                : null,
            acciones: {
                anular: !anulado && Boolean(actor?.permisos?.has('cobros.anular')),
                crearPlan: !anulado && cobro.formaPago === 'PLAN_PAGO' && !plan,
                abonar: Boolean(plan) && ['VIGENTE', 'EN_MORA'].includes(plan.estado),
                pdf: true,
            },
        };
    }

    /** Para la spec 006 (contrato 010 §4): cobros de un paciente y su saldo total (sin anulados). */
    async dePaciente(idPaciente) {
        const cobros = await cobroModel.listar({ idPaciente, limit: 1000, offset: 0 });
        const filas = cobros.map(filaEnPesos);
        return { cobros: filas, saldoTotal: dePesos(sumar(cobros.map(saldoDe))) };
    }

    /** GET /pacientes/:id/citas?estado&cobrada (HU-79 esc. 1 · FR-004): citas del paciente por cobrar. */
    async citasPorCobrar(idPaciente, consulta = {}) {
        const v = new Validador().enLista('estado', consulta.estado, ['REALIZADA', 'PENDIENTE'], { obligatorio: false });
        if (consulta.cobrada !== undefined && !['true', 'false'].includes(String(consulta.cobrada))) v.agregar('cobrada', 'Use true o false');
        v.validar();
        if (!(await puertos.pacientes.obtener(idPaciente))) throw new ErrorNegocio(404, 'PACIENTE_NO_EXISTE', 'Paciente no encontrado');

        const estado = mayus(consulta.estado) || 'REALIZADA';
        const cobrada = String(consulta.cobrada ?? 'false') === 'true';
        const citas = await citaModel.listar({ idPaciente, estado, limit: 500, offset: 0 });
        const ids = citas.map((c) => c.idCita);
        const [tratamientos, cobros] = await Promise.all([citaModel.tratamientosDe(ids), cobroModel.vigentesDeCitas(ids)]);
        return citas
            .filter((c) => cobros.has(c.idCita) === cobrada)
            .map((c) => {
                const lista = tratamientos.get(c.idCita);
                const cobro = cobros.get(c.idCita);
                return {
                    idCita: c.idCita, fecha: c.fecha, horaInicio: c.horaInicio, horaFin: c.horaFin,
                    especialista: c.especialista, estado: c.estado, descripcion: c.descripcion,
                    tratamientos: lista.map((t) => ({ idTratamiento: t.idTratamiento, nombre: t.nombre, precio: t.precio })),
                    total: dePesos(sumar(lista.map((t) => aCentavos(t.precio)))),
                    cobro: cobro ? { cobrada: true, ...cobro } : { cobrada: false },
                };
            });
    }

    /** GET /pacientes/me/cobros (HU-85 · FR-016): solo los del paciente, sin acciones de anulación. */
    async misCobros(actor, consulta = {}) {
        const idPaciente = await puertos.pacientes.idPorUsuario(actor?.idUsuario);
        if (!idPaciente) throw sinPermiso('Solo un paciente usa este portal');
        const { page, limit, offset } = paginar(consulta);
        const [cobros, total] = await Promise.all([
            cobroModel.listar({ idPaciente, limit, offset }),
            cobroModel.contar({ idPaciente }),
        ]);
        const ids = cobros.map((c) => c.idCobro);
        const [detalle, proximas] = await Promise.all([cobroModel.detalleDe(ids), planModel.proximasDeCobros(ids)]);
        return {
            data: cobros.map((c) => ({
                idCobro: c.idCobro,
                numero: c.numero,
                fecha: c.fecha,
                tratamientos: detalle.get(c.idCobro).map((d) => d.nombre),
                total: dePesos(c.total),
                pagado: dePesos(c.pagado),
                saldo: dePesos(saldoDe(c)),
                formaPago: c.formaPago,
                estado: c.estado,
                anulado: c.estado === 'ANULADO',
                proximasCuotas: c.estado === 'ANULADO' ? [] : proximas.get(c.idCobro).map((q) => ({
                    numero: q.numero, fechaVencimiento: q.fechaVencimiento, pendiente: dePesos(q.pendiente), estado: q.estado,
                })),
                acciones: { pdf: true, anular: false },
            })),
            meta: { page, limit, total },
        };
    }

    // ------------------------------------------------------------------ escritura

    /** POST /cobros (HU-78, HU-79, HU-80 · FR-001 a FR-008, RN-20): orden de validación de research R-04. */
    async crear(datos = {}, actor = {}) {
        const entrada = this.#validarEntrada(datos);

        const paciente = await puertos.pacientes.obtener(entrada.idPaciente);
        if (!paciente) throw new ErrorNegocio(404, 'PACIENTE_NO_EXISTE', 'Paciente no encontrado');
        if (paciente.estado !== 'ACTIVO') throw new ErrorNegocio(409, 'PACIENTE_INACTIVO', 'El paciente está inactivo');

        const deLaCita = entrada.idCita ? await this.#exigirCitaCobrable(entrada.idCita, entrada.idPaciente) : null;
        const items = await this.#detalle(entrada.tratamientos, deLaCita);

        const subtotal = sumar(items.map((i) => i.subtotal));
        if (entrada.descuento > subtotal) {
            throw new ErrorNegocio(422, 'VALIDACION', 'El descuento no puede superar el subtotal', { descuento: `Máximo ${dePesos(subtotal)}` });
        }
        const total = subtotal - entrada.descuento;
        this.#exigirPagosCuadran(entrada, total);

        let idCobro;
        try {
            idCobro = await db.transaccion(async (tx) => {
                const numero = await cobroModel.siguienteNumero(tx);
                const id = await cobroModel.insertarCobro({
                    numero, idPaciente: entrada.idPaciente, idCita: entrada.idCita,
                    estado: entrada.formaPago === 'CONTADO' ? 'PAGADO' : 'PENDIENTE',
                    subtotal, descuento: entrada.descuento, total, formaPago: entrada.formaPago, idRegistradoPor: actor.idUsuario,
                }, tx);
                await cobroModel.insertarDetalle(id, items, tx);
                for (const pago of entrada.pagos) {
                    await cobroModel.insertarPago(id, { ...pago, concepto: 'CONTADO', idRegistradoPor: actor.idUsuario }, tx);
                }
                return id;
            });
        } catch (error) {
            if (esDuplicado(error, 'uq_cobro_cita_vigente')) throw this.#citaYaCobrada();
            throw error;
        }

        const cobro = await this.obtenerCobro(idCobro);
        await auditoria.registrar({
            accion: auditoria.ACCIONES.CREAR_COBRO, idUsuario: actor.idUsuario, entidad: 'COBRO', idEntidad: idCobro,
            detalle: `${cobro.numero} por ${dePesos(total)} (${entrada.formaPago}) al paciente ${entrada.idPaciente}`,
        });
        return this.detalle(cobro, actor);
    }

    /** PATCH /cobros/:id/anulacion (HU-83 · FR-012, FR-013, RN-22): research R-09. */
    async anular(idCobro, datos = {}, actor = {}) {
        const v = new Validador().texto('motivo', datos.motivo, { min: 5, max: 200 });
        const traeDevolucion = datos.devolucion !== undefined && datos.devolucion !== null;
        const devolucion = traeDevolucion ? leerPago(v, 'devolucion', datos.devolucion) : null;
        v.validar();

        await db.transaccion(async (tx) => {
            const cobro = await cobroModel.bloquearCobro(idCobro, tx);
            if (!cobro) throw new ErrorNegocio(404, 'COBRO_NO_EXISTE', 'Cobro no encontrado');
            if (cobro.estado === 'ANULADO') throw new ErrorNegocio(409, 'COBRO_YA_ANULADO', 'El cobro ya está anulado');

            const abonado = sumar((await cobroModel.pagosDe(idCobro, tx)).map((p) => p.valor));
            if (cobro.formaPago === 'PLAN_PAGO' && abonado > 0 && !devolucion) {
                throw new ErrorNegocio(409, 'DEVOLUCION_REQUERIDA',
                    'El cobro tiene abonos: registre la devolución de lo abonado para anularlo', { abonado: dePesos(abonado) });
            }
            if (devolucion && devolucion.valor !== abonado) {
                throw new ErrorNegocio(422, 'VALIDACION', 'La devolución debe ser igual a lo abonado',
                    { 'devolucion.valor': `Debe ser ${dePesos(abonado)}` });
            }
            await cobroModel.anular(idCobro, { motivo: limpio(datos.motivo), idUsuario: actor.idUsuario, devolucion }, tx);
            await planModel.anularDeCobro(idCobro, tx);
        });

        const cobro = await this.obtenerCobro(idCobro);
        await auditoria.registrar({
            accion: auditoria.ACCIONES.ANULAR_COBRO, idUsuario: actor.idUsuario, entidad: 'COBRO', idEntidad: idCobro,
            detalle: `${cobro.numero}: ${limpio(datos.motivo)}${devolucion ? ` · devolución ${dePesos(devolucion.valor)} ${devolucion.metodo}` : ''}`,
        });
        return this.detalle(cobro, actor);
    }

    // ------------------------------------------------------------------ privados

    #citaYaCobrada() {
        return new ErrorNegocio(409, 'CITA_YA_COBRADA', 'La cita ya fue cobrada');
    }

    /** Paso 1 de R-04: todos los errores de campos juntos (422). */
    #validarEntrada(datos) {
        const v = new Validador()
            .entero('idPaciente', datos.idPaciente, { max: 2147483647 })
            .entero('idCita', datos.idCita, { obligatorio: false, max: 2147483647 })
            .enLista('formaPago', datos.formaPago, FORMAS_PAGO);
        const formaPago = mayus(datos.formaPago);
        const idCita = datos.idCita === undefined || datos.idCita === null || datos.idCita === '' ? null : Number(datos.idCita);

        let tratamientos = null;
        if (datos.tratamientos === undefined || datos.tratamientos === null) {
            if (!idCita) v.agregar('tratamientos', 'Obligatorio: incluya al menos un tratamiento o una cita');
        } else if (!Array.isArray(datos.tratamientos) || datos.tratamientos.length === 0) {
            v.agregar('tratamientos', 'Incluya al menos un tratamiento');
        } else if (datos.tratamientos.length > MAX_TRATAMIENTOS) {
            v.agregar('tratamientos', `Máximo ${MAX_TRATAMIENTOS} tratamientos`);
        } else {
            tratamientos = datos.tratamientos.map((t, i) => {
                const item = t && typeof t === 'object' ? t : {};
                v.entero(`tratamientos[${i}].idTratamiento`, item.idTratamiento, { max: 2147483647 });
                v.entero(`tratamientos[${i}].cantidad`, item.cantidad, { obligatorio: false, max: MAX_CANTIDAD });
                return { idTratamiento: Number(item.idTratamiento), cantidad: item.cantidad === undefined ? 1 : Number(item.cantidad) };
            });
            if (new Set(tratamientos.map((t) => t.idTratamiento)).size !== tratamientos.length) {
                v.agregar('tratamientos', 'Hay tratamientos repetidos: use la cantidad');
            }
        }

        let descuento = 0;
        if (datos.descuento !== undefined && datos.descuento !== null && datos.descuento !== '') {
            descuento = aCentavos(datos.descuento);
            if (descuento === null || typeof datos.descuento === 'boolean') v.agregar('descuento', 'Debe ser un valor numérico mayor o igual a 0 con máximo 2 decimales');
        }

        const pagos = [];
        if (datos.pagos !== undefined && datos.pagos !== null) {
            if (formaPago === 'PLAN_PAGO') {
                v.agregar('pagos', 'Un cobro con plan de pago no lleva pagos: la cuota inicial se registra al crear el plan');
            } else if (!Array.isArray(datos.pagos)) {
                v.agregar('pagos', 'Debe ser una lista de pagos');
            } else if (datos.pagos.length > MAX_PAGOS) {
                v.agregar('pagos', `Máximo ${MAX_PAGOS} pagos`);
            } else {
                datos.pagos.forEach((p, i) => pagos.push(leerPago(v, `pagos[${i}]`, p)));
            }
        }
        v.validar();
        return { idPaciente: Number(datos.idPaciente), idCita, formaPago, tratamientos, descuento, pagos };
    }

    /** Paso 3 de R-04: la cita existe, es del paciente, está REALIZADA y no está cobrada. Devuelve sus tratamientos. */
    async #exigirCitaCobrable(idCita, idPaciente) {
        const cita = await citaModel.buscarPorId(idCita);
        if (!cita) throw new ErrorNegocio(404, 'CITA_NO_EXISTE', 'Cita no encontrada');
        if (cita.idPaciente !== idPaciente) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { idCita: 'La cita es de otro paciente' });
        }
        if (cita.estado === 'CANCELADA') throw new ErrorNegocio(409, 'CITA_CANCELADA', 'Una cita cancelada no se cobra');
        if (cita.estado !== 'REALIZADA') throw new ErrorNegocio(409, 'CITA_NO_REALIZADA', 'Solo se cobran citas realizadas');
        if ((await this.estadoCobro(idCita)).cobrada) throw this.#citaYaCobrada();
        return (await citaModel.tratamientosDe([idCita])).get(idCita);
    }

    /** Paso 4 de R-04: los de la cita a su precio; los demás activos al precio del catálogo (RN-12). */
    async #detalle(pedidos, deLaCita) {
        const precioCita = new Map((deLaCita ?? []).map((t) => [t.idTratamiento, aCentavos(t.precio)]));
        const lista = pedidos ?? [...precioCita.keys()].map((idTratamiento) => ({ idTratamiento, cantidad: 1 }));
        const items = [];
        for (const { idTratamiento, cantidad } of lista) {
            const precioUnitario = precioCita.has(idTratamiento)
                ? precioCita.get(idTratamiento)
                : aCentavos((await tratamientoService.exigirActivo(idTratamiento)).precio);
            items.push({ idTratamiento, cantidad, precioUnitario, subtotal: precioUnitario * cantidad });
        }
        return items;
    }

    /** Paso 6 de R-04: contado = pagos exactos; plan = sin pagos y total mayor que 0. */
    #exigirPagosCuadran({ formaPago, pagos }, total) {
        if (formaPago === 'PLAN_PAGO') {
            if (total === 0) throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { formaPago: 'Un cobro de valor 0 se registra de contado' });
            return;
        }
        const pagado = sumar(pagos.map((p) => p.valor));
        if (pagado !== total) {
            throw new ErrorNegocio(422, 'PAGOS_NO_CUADRAN', 'En un cobro de contado los pagos deben sumar exactamente el total',
                { total: dePesos(total), pagado: dePesos(pagado) });
        }
    }
}

module.exports = new CobroService();
module.exports.saldoDe = saldoDe;
