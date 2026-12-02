/**
 * Servicio de Horarios (spec 005-horarios-novedades · HU-32, HU-33).
 * Reglas:
 *  RN-08 Las franjas de un mismo especialista y día no se superponen (409); una franja con citas futuras
 *        no se reduce, mueve ni inactiva sin reasignar esas citas (409 con la lista).
 *  HU-32 Horas HH:MM entre 06:00 y 21:00, fin > inicio (422); el especialista debe existir y estar activo.
 *
 * Integración (contrato 008 §2, research R-02): configura el puerto `agenda`. Una novedad PENDIENTE o VIGENTE
 * de la fecha reemplaza el horario semanal por [horaEntrada, horaSalida]; si no hay, se usan las franjas ACTIVAS.
 *
 * Alcance (RNF-PRI-03, research R-05): un especialista solo consulta sus franjas y no las escribe.
 */

const db = require('../config/database');
const horarioModel = require('../models/horario.model');
const novedadModel = require('../models/novedad.model');
const citaService = require('./cita.service');
const { puertos, configurar } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');
const { aMinutos, diaSemana } = require('../utils/fechas');

const ESTADOS = ['ACTIVO', 'INACTIVO'];
const HORA_MINIMA = '06:00';
const HORA_MAXIMA = '21:00';

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const hhmm = (v) => texto(v).slice(0, 5);
const sinPermiso = (mensaje) => new ErrorNegocio(403, 'SIN_PERMISO', mensaje);

/** ¿La cita [horaInicio, horaFin] cabe completa en la franja? */
const cabe = (cita, franja) => franja.horaInicio <= cita.horaInicio && cita.horaFin <= franja.horaFin;
/** ¿Se cruzan dos franjas? Los extremos que solo se tocan no se cruzan (mañana 08-12 y tarde 12-18 conviven). */
const seCruzan = (a, b) => aMinutos(a.horaInicio) < aMinutos(b.horaFin) && aMinutos(b.horaInicio) < aMinutos(a.horaFin);

class HorarioService {
    constructor() {
        configurar('agenda', { franjasDelDia: (idEspecialista, fecha) => this.franjasDelDia(idEspecialista, fecha) });
    }

    // ------------------------------------------------------------------ puerto `agenda` (008)

    /** [{ horaInicio, horaFin }] ordenadas: la novedad activa de la fecha o las franjas ACTIVAS del día. */
    async franjasDelDia(idEspecialista, fecha) {
        const novedad = await novedadModel.activaDelDia(idEspecialista, fecha);
        if (novedad) return [{ horaInicio: novedad.horaEntrada, horaFin: novedad.horaSalida }];
        const franjas = await horarioModel.activasDelDia(idEspecialista, diaSemana(fecha));
        return franjas.map((f) => ({ horaInicio: f.horaInicio, horaFin: f.horaFin }));
    }

    // ------------------------------------------------------------------ alcance

    /** idEspecialista si el actor es especialista; null si es personal administrativo. */
    async especialistaDe(actor) {
        return puertos.especialistas.idPorUsuario(actor.idUsuario);
    }

    async #exigirPersonal(actor) {
        if (await this.especialistaDe(actor)) throw sinPermiso('Los horarios los configura la administración del consultorio');
    }

    // ------------------------------------------------------------------ consultas

    /** GET /horarios?especialista&dia&estado&page&limit (HU-33 · FR-003). El especialista solo ve las suyas. */
    async listar(filtros = {}, actor) {
        new Validador()
            .entero('especialista', filtros.especialista, { obligatorio: false })
            .entero('dia', filtros.dia, { obligatorio: false, min: 1, max: 7 })
            .enLista('estado', filtros.estado, ESTADOS, { obligatorio: false })
            .validar();
        const propio = await this.especialistaDe(actor);
        const { page, limit, offset } = paginar(filtros);
        const criterios = {
            idEspecialista: propio || (texto(filtros.especialista) ? Number(filtros.especialista) : undefined),
            diaSemana: texto(filtros.dia) ? Number(filtros.dia) : undefined,
            estado: texto(filtros.estado).toUpperCase() || undefined,
        };
        const [data, total] = await Promise.all([
            horarioModel.listar({ ...criterios, limit, offset }),
            horarioModel.contar(criterios),
        ]);
        return { data: data.map((h) => this.#decorar(h)), meta: { page, limit, total } };
    }

    /** GET /horarios/:id (HU-33). */
    async obtener(idHorario, actor) {
        const horario = await this.#obtener(idHorario);
        const propio = await this.especialistaDe(actor);
        if (propio && propio !== horario.idEspecialista) throw sinPermiso('Solo puede consultar sus propias franjas');
        return this.#decorar(horario);
    }

    // ------------------------------------------------------------------ escritura

    /** POST /horarios (HU-32 · FR-001, FR-002, RN-08). */
    async crear(datos = {}, actor) {
        await this.#exigirPersonal(actor);
        this.#validar(new Validador().entero('idEspecialista', datos.idEspecialista), datos).validar();
        const limpios = { idEspecialista: Number(datos.idEspecialista), ...this.#normalizar(datos) };
        await this.#exigirEspecialistaActivo(limpios.idEspecialista);

        const id = await db.transaccion(async (tx) => {
            await horarioModel.bloquearEspecialista(limpios.idEspecialista, tx);
            await this.#exigirSinSuperposicion(limpios, 0, tx);
            return horarioModel.crear(limpios, tx);
        });
        return this.#decorar(await this.#obtener(id));
    }

    /** PUT /horarios/:id (HU-33 esc. 2-3 · FR-004, RN-08). `updatedAt` = versión leída. */
    async actualizar(idHorario, datos = {}, actor) {
        await this.#exigirPersonal(actor);
        this.#validar(new Validador(), datos).fechaHoraIso('updatedAt', datos.updatedAt).validar();
        const actual = await this.#obtener(idHorario);
        const nuevo = { idEspecialista: actual.idEspecialista, ...this.#normalizar(datos) };

        await db.transaccion(async (tx) => {
            await horarioModel.bloquearEspecialista(actual.idEspecialista, tx);
            if (actual.estado === 'ACTIVO') {
                await this.#exigirSinSuperposicion(nuevo, idHorario, tx);
                await this.#exigirSinCitasAfectadas(actual, nuevo, tx);
            }
            const filas = await horarioModel.actualizarConVersion(idHorario, nuevo, new Date(datos.updatedAt), tx);
            if (filas === 0) {
                throw new ErrorNegocio(409, 'DATOS_DESACTUALIZADOS', 'La franja fue modificada por otra persona; recargue los datos antes de guardar');
            }
        });
        return this.#decorar(await this.#obtener(idHorario));
    }

    /** PATCH /horarios/:id/estado (HU-33 · FR-004). Activar revisa superposición; inactivar, citas futuras. */
    async cambiarEstado(idHorario, datos = {}, actor) {
        await this.#exigirPersonal(actor);
        new Validador().enLista('estado', datos.estado, ESTADOS).validar();
        const estado = texto(datos.estado).toUpperCase();
        const actual = await this.#obtener(idHorario);
        if (actual.estado === estado) throw new ErrorNegocio(409, 'MISMO_ESTADO', `La franja ya está ${estado.toLowerCase()}`);

        await db.transaccion(async (tx) => {
            await horarioModel.bloquearEspecialista(actual.idEspecialista, tx);
            if (estado === 'ACTIVO') {
                await this.#exigirEspecialistaActivo(actual.idEspecialista);
                await this.#exigirSinSuperposicion(actual, idHorario, tx);
            } else {
                await this.#exigirSinCitasAfectadas(actual, null, tx);
            }
            await horarioModel.cambiarEstado(idHorario, estado, tx);
        });
        return this.#decorar(await this.#obtener(idHorario));
    }

    /** DELETE /horarios/:id: inactivación lógica (spec 005, API sugerida; constitución II). */
    async eliminar(idHorario, actor) {
        const actual = await this.#obtener(idHorario);
        if (actual.estado === 'INACTIVO') return this.#decorar(actual);
        return this.cambiarEstado(idHorario, { estado: 'INACTIVO' }, actor);
    }

    // ------------------------------------------------------------------ privados

    #validar(v, d) {
        v.entero('diaSemana', d.diaSemana, { min: 1, max: 7 })
            .hora('horaInicio', d.horaInicio)
            .hora('horaFin', d.horaFin)
            .texto('consultorio', d.consultorio, { obligatorio: false, max: 20 });
        if (!v.errores.horaInicio && hhmm(d.horaInicio) < HORA_MINIMA) v.agregar('horaInicio', `Debe ser desde las ${HORA_MINIMA}`);
        if (!v.errores.horaFin && hhmm(d.horaFin) > HORA_MAXIMA) v.agregar('horaFin', `Debe ser hasta las ${HORA_MAXIMA}`);
        if (!v.errores.horaInicio && !v.errores.horaFin && hhmm(d.horaFin) <= hhmm(d.horaInicio)) {
            v.agregar('horaFin', 'Debe ser posterior a la hora de inicio');
        }
        return v;
    }

    #normalizar(d) {
        return { diaSemana: Number(d.diaSemana), horaInicio: hhmm(d.horaInicio), horaFin: hhmm(d.horaFin), consultorio: limpio(d.consultorio) };
    }

    async #obtener(idHorario) {
        const horario = await horarioModel.buscarPorId(idHorario);
        if (!horario) throw new ErrorNegocio(404, 'HORARIO_NO_EXISTE', 'Franja de horario no encontrada');
        return horario;
    }

    async #exigirEspecialistaActivo(idEspecialista) {
        const especialista = await puertos.especialistas.obtener(idEspecialista);
        if (!especialista) throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', 'Especialista no encontrado');
        if (especialista.estado !== 'ACTIVO') throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'El especialista está inactivo');
    }

    /** RN-08 / HU-32 esc. 2: sin cruce con otra franja ACTIVA del mismo especialista y día. */
    async #exigirSinSuperposicion(franja, excluirId, tx) {
        const otras = await horarioModel.activasDelDia(franja.idEspecialista, franja.diaSemana, excluirId, tx);
        const cruces = otras.filter((o) => seCruzan(o, franja));
        if (cruces.length) {
            throw new ErrorNegocio(409, 'HORARIO_SUPERPUESTO', 'La franja se superpone con otra del mismo día', {
                franjas: cruces.map(({ idHorario, horaInicio, horaFin }) => ({ idHorario, horaInicio, horaFin })),
            });
        }
    }

    /**
     * RN-08 / HU-33 esc. 3: citas PENDIENTES futuras que hoy caben en la franja `actual` y que con el cambio
     * (`nuevo`, o null si se inactiva) no cabrían en ninguna franja de su día. Las fechas con novedad activa
     * no dependen del horario semanal y se ignoran.
     */
    async #exigirSinCitasAfectadas(actual, nuevo, tx) {
        const citas = (await citaService.pendientesFuturasDeEspecialista(actual.idEspecialista, { diaSemana: actual.diaSemana }))
            .filter((c) => cabe(c, actual));
        if (!citas.length) return;

        const conNovedad = await novedadModel.fechasConNovedadActiva(actual.idEspecialista, citas.map((c) => c.fecha), tx);
        const otras = await horarioModel.activasDelDia(actual.idEspecialista, actual.diaSemana, actual.idHorario, tx);
        const disponibles = nuevo && nuevo.diaSemana === actual.diaSemana ? [...otras, nuevo] : otras;
        const afectadas = citas.filter((c) => !conNovedad.has(c.fecha) && !disponibles.some((f) => cabe(c, f)));
        if (afectadas.length) {
            throw new ErrorNegocio(
                409,
                'CITAS_AFECTADAS',
                `La franja tiene ${afectadas.length} cita(s) futura(s) que quedarían por fuera; reasígnelas antes del cambio`,
                { citas: afectadas.map((c) => ({ idCita: c.idCita, fecha: c.fecha, horaInicio: c.horaInicio, horaFin: c.horaFin, paciente: c.paciente })) }
            );
        }
    }

    #decorar(h) {
        return { ...h, acciones: h.estado === 'ACTIVO' ? ['ver', 'editar', 'cambiar_estado'] : ['ver', 'cambiar_estado'] };
    }
}

module.exports = new HorarioService();
module.exports.ESTADOS = ESTADOS;
