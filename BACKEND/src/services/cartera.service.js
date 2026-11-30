/**
 * Cartera: pagos pendientes, mora y recordatorios de cuota (spec 010 · HU-88 · research R-08).
 *  FR-023 Lista las cuotas que vencen hasta una fecha (por defecto hoy) y las vencidas, con paciente,
 *         contacto, valor, días de mora y saldo del plan.
 *  FR-024 Pasada diaria e idempotente: cuota PENDIENTE vencida -> VENCIDA; plan con vencidas -> EN_MORA.
 *         La ejecutan `npm run cartera`, el servidor cada hora con CARTERA_ACTIVA=true y GET /cuotas.
 *  FR-025 Recordatorio por correo desde la lista.
 */

const planModel = require('../models/plan-pago.model');
const correo = require('./correo.service');
const auditoria = require('./auditoria.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar } = require('../utils/validacion');
const { dePesos, formatoCop } = require('../utils/dinero');
const { ahoraBogota, diasEntre } = require('../utils/fechas');

const ESTADOS_CUOTA = ['PENDIENTE', 'VENCIDA', 'PAGADA'];

class CarteraService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
    }

    hoy() {
        return ahoraBogota(this.ahora()).fecha;
    }

    /** Pasada de mora (FR-024). Devuelve { cuotasVencidas, planesEnMora } (cuántas cambió). */
    async actualizarMora(hoy = this.hoy()) {
        const cuotasVencidas = await planModel.marcarVencidas(hoy);
        const planesEnMora = await planModel.marcarEnMora();
        return { cuotasVencidas, planesEnMora };
    }

    /** GET /cuotas?estado&venceHasta&page&limit (HU-88 esc. 1 · FR-023). */
    async pendientes(consulta = {}) {
        const hoy = this.hoy();
        const estados = String(consulta.estado ?? 'PENDIENTE,VENCIDA').split(',').map((e) => e.trim().toUpperCase()).filter(Boolean);
        const v = new Validador().fecha('venceHasta', consulta.venceHasta, { obligatorio: false });
        if (!estados.length || estados.some((e) => !ESTADOS_CUOTA.includes(e))) {
            v.agregar('estado', `Valores permitidos (separados por coma): ${ESTADOS_CUOTA.join(', ')}`);
        }
        v.validar();

        await this.actualizarMora(hoy);
        const { page, limit, offset } = paginar(consulta);
        const filtros = { estados, venceHasta: consulta.venceHasta || hoy };
        const [cuotas, total] = await Promise.all([
            planModel.cuotasPendientes({ ...filtros, limit, offset }),
            planModel.contarPendientes(filtros),
        ]);
        const pacientes = await puertos.pacientes.obtenerVarios(cuotas.map((q) => q.idPaciente));
        return {
            data: cuotas.map((q) => {
                const p = pacientes.get(q.idPaciente);
                return {
                    idCuota: q.idCuota,
                    numero: q.numero,
                    fechaVencimiento: q.fechaVencimiento,
                    valor: dePesos(q.valor),
                    valorPagado: dePesos(q.valorPagado),
                    pendiente: dePesos(q.pendiente),
                    estado: q.estado,
                    diasMora: q.estado === 'PAGADA' ? 0 : Math.max(0, diasEntre(q.fechaVencimiento, hoy)),
                    plan: { ...q.plan, saldo: dePesos(q.plan.saldo) },
                    cobro: q.cobro,
                    paciente: p
                        ? { idPaciente: p.idPaciente, nombre: p.nombre, apellido: p.apellido, celular: p.celular, correo: p.correo }
                        : { idPaciente: q.idPaciente },
                };
            }),
            meta: { page, limit, total },
        };
    }

    /** POST /cuotas/:id/recordatorio (HU-88 esc. 3 · FR-025). */
    async recordar(idCuota, actor = {}) {
        const cuota = await planModel.buscarCuota(idCuota);
        if (!cuota) throw new ErrorNegocio(404, 'CUOTA_NO_EXISTE', 'Cuota no encontrada');
        if (cuota.estado === 'PAGADA') throw new ErrorNegocio(409, 'CUOTA_PAGADA', 'La cuota ya está pagada');
        if (!['VIGENTE', 'EN_MORA'].includes(cuota.plan.estado)) {
            throw new ErrorNegocio(409, 'PLAN_NO_VIGENTE', `El plan está ${cuota.plan.estado.toLowerCase()}`);
        }
        const paciente = await puertos.pacientes.obtener(cuota.idPaciente);
        if (!paciente?.correo) throw new ErrorNegocio(409, 'PACIENTE_SIN_CORREO', 'El paciente no tiene correo registrado: llámelo');

        try {
            await correo.enviar(this.mensaje(cuota, paciente));
        } catch (error) {
            if (process.env.NODE_ENV !== 'test') console.error(`[cartera] Recordatorio de la cuota ${idCuota}: ${error.message}`);
            throw new ErrorNegocio(503, 'CORREO_NO_ENVIADO', 'No se pudo enviar el correo: intente más tarde o llame al paciente');
        }
        await auditoria.registrar({
            accion: auditoria.ACCIONES.RECORDAR_CUOTA, idUsuario: actor.idUsuario, entidad: 'CUOTA', idEntidad: idCuota,
            detalle: `Cuota ${cuota.numero} del cobro ${cuota.cobro.numero}: ${dePesos(cuota.pendiente)}`,
        });
        return {
            enviado: true,
            para: paciente.correo,
            cuota: { idCuota: cuota.idCuota, numero: cuota.numero, pendiente: dePesos(cuota.pendiente), fechaVencimiento: cuota.fechaVencimiento },
        };
    }

    /** Correo del recordatorio: valor pendiente y fecha de la cuota (HU-88 esc. 3). */
    mensaje(cuota, paciente) {
        const consultorio = process.env.CONSULTORIO_NOMBRE || 'DentalCare';
        const direccion = process.env.CONSULTORIO_DIRECCION || 'la sede de DentalCare';
        const vencida = cuota.estado === 'VENCIDA';
        return {
            para: paciente.correo,
            asunto: `Recordatorio de pago: cuota ${cuota.numero} del cobro ${cuota.cobro.numero}`,
            texto: [
                `Hola, ${paciente.nombre}:`,
                '',
                `Le recordamos que la cuota ${cuota.numero} de su plan de pago (cobro ${cuota.cobro.numero}) por ${formatoCop(cuota.pendiente)}`,
                `${vencida ? 'venció' : 'vence'} el ${cuota.fechaVencimiento}. Saldo total del plan: ${formatoCop(cuota.plan.saldo)}.`,
                '',
                `Puede pagar en ${consultorio}, ${direccion}. Si ya realizó el pago, ignore este mensaje.`,
            ].join('\n'),
        };
    }
}

module.exports = new CarteraService();
