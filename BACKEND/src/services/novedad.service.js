/**
 * Servicio de Novedades de horario (spec 005-horarios-novedades · HU-34 a HU-40).
 * Reglas:
 *  RN-09 La jornada (entre entrada y salida) es de al menos 3 horas (422). El estado avanza:
 *        PENDIENTE -> VIGENTE | CANCELADA | TERMINADA y VIGENTE -> TERMINADA | CANCELADA; nunca vuelve
 *        a uno anterior (HU-40 esc. 2). CANCELADA y TERMINADA no admiten acciones (FR-014).
 *  FR-007 Una novedad PENDIENTE o VIGENTE reemplaza el horario de su fecha (puerto `agenda`, research R-02)
 *        y la respuesta lista las citas pendientes que quedan fuera, para reprogramarlas (no bloquea).
 *  Una sola novedad activa por especialista y fecha (409), para que la agenda no sea ambigua (research R-03).
 *
 * Alcance (RNF-PRI-03, FR-009): el especialista solo ve las suyas y no las escribe (HU-34: Administrador).
 */

const db = require('../config/database');
const novedadModel = require('../models/novedad.model');
const horarioModel = require('../models/horario.model');
const citaService = require('./cita.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar } = require('../utils/validacion');
const { ahoraBogota, aMinutos } = require('../utils/fechas');

const ESTADOS = ['PENDIENTE', 'VIGENTE', 'CANCELADA', 'TERMINADA'];
const ACTIVAS = ['PENDIENTE', 'VIGENTE'];
const TRANSICIONES = Object.freeze({
    PENDIENTE: ['VIGENTE', 'CANCELADA', 'TERMINADA'],
    VIGENTE: ['TERMINADA', 'CANCELADA'],
    CANCELADA: [],
    TERMINADA: [],
});
const JORNADA_MINIMA_MIN = 180; // RN-09
const MAX_CITAS_DIA = 100;

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const hhmm = (v) => texto(v).slice(0, 5);
const sinPermiso = (mensaje) => new ErrorNegocio(403, 'SIN_PERMISO', mensaje);

function acciones(estado) {
    if (estado === 'PENDIENTE') return ['ver', 'editar', 'cambiar_estado', 'eliminar'];
    if (estado === 'VIGENTE') return ['ver', 'editar', 'cambiar_estado'];
    return ['ver'];
}
const decorar = (n) => ({ ...n, acciones: acciones(n.estado) });

class NovedadService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
    }

    async #propio(actor) {
        return puertos.especialistas.idPorUsuario(actor.idUsuario);
    }

    async #exigirPersonal(actor) {
        if (await this.#propio(actor)) throw sinPermiso('Las novedades de horario las registra la administración');
    }

    // ------------------------------------------------------------------ consultas

    /** GET /novedades?page&limit&especialista&desde&hasta&estado (HU-35, HU-37 · FR-008, FR-011). */
    async listar(filtros = {}, actor) {
        const propio = await this.#propio(actor);
        return this.#listar(filtros, propio);
    }

    /** GET /especialistas/me/novedades (HU-35 esc. 2 · FR-009). */
    async misNovedades(actor, filtros = {}) {
        const propio = await this.#propio(actor);
        if (!propio) throw sinPermiso('Solo los especialistas tienen novedades propias');
        return this.#listar(filtros, propio);
    }

    /** GET /novedades/:id con las citas del especialista ese día (HU-36 · FR-010). */
    async obtener(idNovedad, actor) {
        const novedad = await this.#obtener(idNovedad);
        const propio = await this.#propio(actor);
        if (propio && propio !== novedad.idEspecialista) throw sinPermiso('Solo puede consultar sus propias novedades');
        const { data: citas } = await citaService.listar(
            { fecha: novedad.fecha, especialista: novedad.idEspecialista, limit: MAX_CITAS_DIA },
            actor
        );
        return { ...decorar(novedad), citasDelDia: citas };
    }

    // ------------------------------------------------------------------ escritura

    /** POST /novedades (HU-34 · FR-005, FR-006, FR-007, RN-09). Queda PENDIENTE. */
    async crear(datos = {}, actor) {
        await this.#exigirPersonal(actor);
        this.#validar(datos).validar();
        const limpios = this.#normalizar(datos);
        await this.#exigirEspecialistaActivo(limpios.idEspecialista);

        const id = await db.transaccion(async (tx) => {
            await horarioModel.bloquearEspecialista(limpios.idEspecialista, tx);
            await this.#exigirUnicaDelDia(limpios, 0, tx);
            return novedadModel.crear(limpios, tx);
        });
        return this.#conCitasAfectadas(await this.#obtener(id));
    }

    /** PUT /novedades/:id (HU-38 · FR-012). Solo PENDIENTE o VIGENTE; `updatedAt` = versión leída. */
    async actualizar(idNovedad, datos = {}, actor) {
        await this.#exigirPersonal(actor);
        this.#validar(datos).fechaHoraIso('updatedAt', datos.updatedAt).validar();
        const actual = await this.#obtener(idNovedad);
        this.#exigirActiva(actual);
        const limpios = this.#normalizar(datos);
        if (limpios.idEspecialista !== actual.idEspecialista) await this.#exigirEspecialistaActivo(limpios.idEspecialista);

        await db.transaccion(async (tx) => {
            await horarioModel.bloquearEspecialista(limpios.idEspecialista, tx);
            await this.#exigirUnicaDelDia(limpios, idNovedad, tx);
            const filas = await novedadModel.actualizarConVersion(idNovedad, limpios, new Date(datos.updatedAt), tx);
            if (filas === 0) {
                throw new ErrorNegocio(409, 'DATOS_DESACTUALIZADOS', 'La novedad fue modificada por otra persona; recargue los datos antes de guardar');
            }
        });
        return this.#conCitasAfectadas(await this.#obtener(idNovedad));
    }

    /** PATCH /novedades/:id/estado (HU-40 · FR-014, RN-09). */
    async cambiarEstado(idNovedad, datos = {}, actor) {
        await this.#exigirPersonal(actor);
        new Validador().enLista('estado', datos.estado, ESTADOS).validar();
        const estado = texto(datos.estado).toUpperCase();
        const actual = await this.#obtener(idNovedad);
        if (actual.estado === estado) throw new ErrorNegocio(409, 'MISMO_ESTADO', `La novedad ya está ${estado.toLowerCase()}`);
        if (!TRANSICIONES[actual.estado].includes(estado)) {
            throw new ErrorNegocio(409, 'TRANSICION_INVALIDA', `Una novedad ${actual.estado.toLowerCase()} no puede pasar a ${estado.toLowerCase()}`, {
                permitidos: TRANSICIONES[actual.estado],
            });
        }
        if ((await novedadModel.cambiarEstado(idNovedad, estado, actual.estado)) === 0) {
            throw new ErrorNegocio(409, 'DATOS_DESACTUALIZADOS', 'El estado de la novedad cambió; recargue los datos');
        }
        return decorar(await this.#obtener(idNovedad));
    }

    /** DELETE /novedades/:id (HU-39 · FR-013). Solo PENDIENTE; la agenda vuelve al horario semanal. */
    async eliminar(idNovedad, actor) {
        await this.#exigirPersonal(actor);
        const actual = await this.#obtener(idNovedad);
        if (actual.estado !== 'PENDIENTE') {
            throw new ErrorNegocio(409, 'NOVEDAD_NO_ELIMINABLE', 'Solo se eliminan novedades pendientes; cancélela en su lugar', {
                sugerencia: 'cancelar',
            });
        }
        if ((await novedadModel.eliminar(idNovedad)) === 0) {
            throw new ErrorNegocio(409, 'NOVEDAD_NO_ELIMINABLE', 'La novedad cambió de estado; recargue los datos', { sugerencia: 'cancelar' });
        }
        return { eliminado: true };
    }

    // ------------------------------------------------------------------ privados

    async #listar(filtros, propio) {
        const v = new Validador()
            .entero('especialista', filtros.especialista, { obligatorio: false })
            .fecha('desde', filtros.desde, { obligatorio: false })
            .fecha('hasta', filtros.hasta, { obligatorio: false })
            .enLista('estado', filtros.estado, ESTADOS, { obligatorio: false });
        if (!v.errores.desde && !v.errores.hasta && texto(filtros.desde) && texto(filtros.hasta) && filtros.hasta < filtros.desde) {
            v.agregar('hasta', 'Debe ser igual o posterior a desde');
        }
        v.validar();
        const { page, limit, offset } = paginar(filtros);
        const criterios = {
            idEspecialista: propio || (texto(filtros.especialista) ? Number(filtros.especialista) : undefined),
            desde: texto(filtros.desde) || undefined,
            hasta: texto(filtros.hasta) || undefined,
            estado: texto(filtros.estado).toUpperCase() || undefined,
        };
        const [data, total] = await Promise.all([
            novedadModel.listar({ ...criterios, limit, offset }),
            novedadModel.contar(criterios),
        ]);
        return { data: data.map(decorar), meta: { page, limit, total } };
    }

    /** FR-005 / FR-006 / RN-09: todos los campos, fecha no pasada y jornada de 3 horas o más. */
    #validar(d) {
        const v = new Validador()
            .entero('idEspecialista', d.idEspecialista)
            .fecha('fecha', d.fecha)
            .hora('horaEntrada', d.horaEntrada)
            .hora('horaSalida', d.horaSalida)
            .texto('motivo', d.motivo, { min: 5, max: 500 });
        if (!v.errores.fecha && texto(d.fecha) < ahoraBogota(this.ahora()).fecha) v.agregar('fecha', 'No puede ser una fecha pasada');
        if (!v.errores.horaEntrada && !v.errores.horaSalida && aMinutos(hhmm(d.horaSalida)) - aMinutos(hhmm(d.horaEntrada)) < JORNADA_MINIMA_MIN) {
            v.agregar('horaSalida', 'La jornada entre la entrada y la salida debe ser de al menos 3 horas');
        }
        return v;
    }

    #normalizar(d) {
        return {
            idEspecialista: Number(d.idEspecialista),
            fecha: texto(d.fecha),
            horaEntrada: hhmm(d.horaEntrada),
            horaSalida: hhmm(d.horaSalida),
            motivo: texto(d.motivo),
        };
    }

    async #obtener(idNovedad) {
        const novedad = await novedadModel.buscarPorId(idNovedad);
        if (!novedad) throw new ErrorNegocio(404, 'NOVEDAD_NO_EXISTE', 'Novedad no encontrada');
        return novedad;
    }

    #exigirActiva(novedad) {
        if (!ACTIVAS.includes(novedad.estado)) {
            throw new ErrorNegocio(409, 'NOVEDAD_NO_EDITABLE', `Una novedad ${novedad.estado.toLowerCase()} no se edita`);
        }
    }

    async #exigirEspecialistaActivo(idEspecialista) {
        const especialista = await puertos.especialistas.obtener(idEspecialista);
        if (!especialista) throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', 'Especialista no encontrado');
        if (especialista.estado !== 'ACTIVO') throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'El especialista está inactivo');
    }

    async #exigirUnicaDelDia(d, excluirId, tx) {
        const otra = await novedadModel.activaDelDia(d.idEspecialista, d.fecha, excluirId, tx);
        if (otra) {
            throw new ErrorNegocio(409, 'NOVEDAD_DUPLICADA', 'El especialista ya tiene una novedad pendiente o vigente ese día; edítela', {
                idNovedad: otra.idNovedad,
            });
        }
    }

    /** HU-34 esc. 3 / FR-007: citas pendientes de esa fecha que no caben en [entrada, salida]. */
    async #conCitasAfectadas(novedad) {
        const citas = await citaService.pendientesFuturasDeEspecialista(novedad.idEspecialista, { fecha: novedad.fecha });
        const fuera = citas.filter((c) => c.horaInicio < novedad.horaEntrada || c.horaFin > novedad.horaSalida);
        return {
            ...decorar(novedad),
            citasFueraDeHorario: fuera.map((c) => ({ idCita: c.idCita, fecha: c.fecha, horaInicio: c.horaInicio, horaFin: c.horaFin, paciente: c.paciente })),
        };
    }
}

module.exports = new NovedadService();
module.exports.ESTADOS = ESTADOS;
module.exports.TRANSICIONES = TRANSICIONES;
