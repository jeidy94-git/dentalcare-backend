/**
 * Servicio de Citas (spec 008-citas · HU-56 a HU-69).
 *
 *  - Alcance por identidad (RNF-PRI-03, research R-03): paciente -> solo sus citas; especialista -> su agenda;
 *    las escrituras de recepción (crear, editar, tratamientos, eliminar) son del personal.
 *  - Orden de validación al agendar (research R-05): campos (422) -> festivo (422, RN-28) -> fecha pasada (422)
 *    -> paciente (404/409) -> especialista (404/409) -> tratamientos activos (RN-12) -> horario (409)
 *    -> transacción con bloqueo del especialista y del paciente y verificación de cruces (RN-14, SC-001).
 *  - Ventanas: el personal no edita a menos de 48 h (RN-15); el paciente no reprograma ni cancela
 *    a menos de 24 h (RN-16).
 *  - Al cargarse registra los verificadores reales en otras specs:
 *      · spec 007 (RN-13): tratamientoService.usos 'citas'  -> un tratamiento usado no se elimina.
 *      · spec 002 (HU-16 esc. 3): pendientes 'citas_futuras' -> reasignar antes de inactivar al especialista.
 * Datos de otras specs solo por puertos (src/integraciones/).
 */

const db = require('../config/database');
const citaModel = require('../models/cita.model');
const tratamientoService = require('./tratamiento.service');
const pendientes = require('./pendientes.service');
const festivos = require('./festivos.service');
const disponibilidad = require('./disponibilidad.service');
const correo = require('./correo.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');
const { textoSqlBogota, ahoraBogota, inicioDe, sumarMinutos, sumarDias, diaSemana } = require('../utils/fechas');

const HORA_MS = 60 * 60 * 1000;
const VENTANA_PERSONAL_H = 48; // RN-15
const VENTANA_PACIENTE_H = 24; // RN-16
const MAX_TRATAMIENTOS = 10;
const ESTADOS = ['PENDIENTE', 'REALIZADA', 'CANCELADA'];

const sinPermiso = (mensaje = 'No tiene acceso a esta cita') => new ErrorNegocio(403, 'SIN_PERMISO', mensaje);
const redondear = (n) => Math.round(n * 100) / 100;

/** NO_APLICA | PENDIENTE | ENVIADO | FALLIDO (FR-025). */
function estadoRecordatorio(c) {
    if (c.recordatorioEnviado) return 'ENVIADO';
    if (c.estado !== 'PENDIENTE') return 'NO_APLICA';
    if (c.recordatorioIntentos >= 3) return 'FALLIDO';
    return 'PENDIENTE';
}

/** Objeto Cita del contrato: con tratamientos, total, recordatorio y acciones (FR-006, FR-014). */
function decorar(cita, tratamientos = []) {
    const { recordatorioEnviado, recordatorioIntentos, ...resto } = cita;
    return {
        ...resto,
        tratamientos: tratamientos.map(({ idTratamiento, nombre, precio, duracionMin }) => ({ idTratamiento, nombre, precio, duracionMin })),
        total: redondear(tratamientos.reduce((suma, t) => suma + t.precio, 0)),
        recordatorio: estadoRecordatorio(cita),
        acciones: cita.estado === 'PENDIENTE' ? ['ver', 'editar', 'cambiar_estado', 'tratamientos'] : ['ver'],
    };
}

/** tratamientos: arreglo no vacío de ids, sin repetir (RN-14). */
function validarTratamientos(v, lista, { obligatorio = true } = {}) {
    if (lista === undefined || lista === null) {
        if (obligatorio) v.agregar('tratamientos', 'Obligatorio: incluya al menos un tratamiento');
        return;
    }
    if (!Array.isArray(lista) || lista.length === 0) v.agregar('tratamientos', 'Incluya al menos un tratamiento');
    else if (lista.length > MAX_TRATAMIENTOS) v.agregar('tratamientos', `Máximo ${MAX_TRATAMIENTOS} tratamientos`);
    else if (!lista.every((id) => typeof id !== 'boolean' && /^[1-9]\d{0,9}$/.test(String(id)))) v.agregar('tratamientos', 'Identificadores inválidos');
    else if (new Set(lista.map(Number)).size !== lista.length) v.agregar('tratamientos', 'Hay tratamientos repetidos');
}

class CitaService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();

        tratamientoService.usos.registrar(tratamientoService.TIPOS_USO.CITAS, (idTratamiento) =>
            citaModel.usosDeTratamiento(idTratamiento)
        );
        pendientes.registrarVerificador(pendientes.TIPOS.CITAS_FUTURAS, async (idUsuario) =>
            (await citaModel.pendientesFuturas({ idUsuario }, textoSqlBogota(this.ahora()))).map((c) => ({
                idCita: c.idCita, fecha: c.fecha, horaInicio: c.horaInicio, paciente: c.paciente,
            }))
        );
    }

    // ------------------------------------------------------------------ alcance

    /** RNF-PRI-03: { tipo: 'paciente', idPaciente } | { tipo: 'especialista', idEspecialista } | { tipo: 'personal' } */
    async alcanceDe(actor) {
        const idPaciente = await puertos.pacientes.idPorUsuario(actor.idUsuario);
        if (idPaciente) return { tipo: 'paciente', idPaciente };
        const idEspecialista = await puertos.especialistas.idPorUsuario(actor.idUsuario);
        if (idEspecialista) return { tipo: 'especialista', idEspecialista };
        return { tipo: 'personal' };
    }

    /** Cita o 404. */
    async obtenerCita(idCita) {
        const cita = await citaModel.buscarPorId(idCita);
        if (!cita) throw new ErrorNegocio(404, 'CITA_NO_EXISTE', 'Cita no encontrada');
        return cita;
    }

    /** 403 si la cita no está en el alcance del actor (HU-66 esc. 2, HU-67 esc. 2). */
    exigirAlcance(cita, alcance) {
        const propia =
            alcance.tipo === 'personal'
            || (alcance.tipo === 'paciente' && cita.idPaciente === alcance.idPaciente)
            || (alcance.tipo === 'especialista' && cita.idEspecialista === alcance.idEspecialista);
        if (!propia) throw sinPermiso();
    }

    async #exigirPersonal(actor) {
        if ((await this.alcanceDe(actor)).tipo !== 'personal') throw sinPermiso('Esta operación es de la recepción del consultorio');
    }

    async #exigirPaciente(actor) {
        const alcance = await this.alcanceDe(actor);
        if (alcance.tipo !== 'paciente') throw sinPermiso('Solo un paciente usa este portal');
        return alcance;
    }

    // ------------------------------------------------------------------ para otras specs (contrato §3)

    /**
     * Citas PENDIENTES futuras de un especialista (004 · RN-07; 005 · RN-08).
     * Filtros opcionales: fecha ('YYYY-MM-DD') o diaSemana (1 = lunes … 7 = domingo).
     */
    async pendientesFuturasDeEspecialista(idEspecialista, { fecha, diaSemana: dia } = {}) {
        const citas = await citaModel.pendientesFuturas({ idEspecialista }, textoSqlBogota(this.ahora()));
        return citas
            .filter((c) => (!fecha || c.fecha === fecha) && (!dia || diaSemana(c.fecha) === Number(dia)))
            .map((c) => decorar(c));
    }

    /** Citas de un paciente (006 · RN-11 y detalle). soloFuturas: solo las PENDIENTES que aún no empiezan. */
    async dePaciente(idPaciente, { soloFuturas = false } = {}) {
        const ahora = this.ahora();
        const filtros = soloFuturas ? { idPaciente, estado: 'PENDIENTE', desde: ahoraBogota(ahora).fecha } : { idPaciente };
        const citas = (await citaModel.listar({ ...filtros, limit: 1000, offset: 0 }))
            .filter((c) => !soloFuturas || inicioDe(c.fecha, c.horaInicio) > ahora);
        const tratamientos = await citaModel.tratamientosDe(citas.map((c) => c.idCita));
        return citas.map((c) => decorar(c, tratamientos.get(c.idCita)));
    }

    // ------------------------------------------------------------------ consulta

    /** GET /citas (HU-57, HU-59 · FR-005, FR-008). */
    async listar(consulta = {}, actor) {
        const alcance = await this.alcanceDe(actor);
        const forzado = {};
        if (alcance.tipo === 'paciente') forzado.idPaciente = alcance.idPaciente;
        if (alcance.tipo === 'especialista') forzado.idEspecialista = alcance.idEspecialista;
        return this.#listar(consulta, forzado);
    }

    /** GET /especialistas/me/citas (HU-66 · FR-018). */
    async misCitasEspecialista(actor, consulta = {}) {
        const alcance = await this.alcanceDe(actor);
        if (alcance.tipo !== 'especialista') throw sinPermiso('Solo los especialistas tienen agenda propia');
        return this.#listar(consulta, { idEspecialista: alcance.idEspecialista });
    }

    /** GET /pacientes/me/citas (HU-67 · FR-019). */
    async misCitasPaciente(actor, consulta = {}) {
        const { idPaciente } = await this.#exigirPaciente(actor);
        return this.#listar(consulta, { idPaciente });
    }

    async #listar(consulta, forzado) {
        const v = new Validador()
            .fecha('fecha', consulta.fecha, { obligatorio: false })
            .fecha('desde', consulta.desde, { obligatorio: false })
            .fecha('hasta', consulta.hasta, { obligatorio: false })
            .entero('especialista', consulta.especialista, { obligatorio: false })
            .entero('paciente', consulta.paciente, { obligatorio: false })
            .enLista('estado', consulta.estado, ESTADOS, { obligatorio: false })
            .texto('q', consulta.q, { obligatorio: false, max: 100 });
        if (!v.errores.desde && !v.errores.hasta && consulta.desde && consulta.hasta && consulta.hasta < consulta.desde) {
            v.agregar('hasta', 'Debe ser igual o posterior a desde');
        }
        v.validar();

        const { page, limit, offset } = paginar(consulta);
        const filtros = {
            fecha: limpio(consulta.fecha),
            desde: limpio(consulta.desde),
            hasta: limpio(consulta.hasta),
            idEspecialista: consulta.especialista ? Number(consulta.especialista) : null,
            idPaciente: consulta.paciente ? Number(consulta.paciente) : null,
            estado: consulta.estado ? String(consulta.estado).toUpperCase() : null,
            q: limpio(consulta.q),
            ...forzado,
        };
        const [citas, total] = await Promise.all([citaModel.listar({ ...filtros, limit, offset }), citaModel.contar(filtros)]);
        const tratamientos = await citaModel.tratamientosDe(citas.map((c) => c.idCita));
        return { data: citas.map((c) => decorar(c, tratamientos.get(c.idCita))), meta: { page, limit, total } };
    }

    /** GET /citas/:id (HU-58 · FR-007): agrega las alertas médicas (RNF-SAF-01) y el estado de cobro. */
    async obtener(idCita, actor) {
        const cita = await this.obtenerCita(idCita);
        this.exigirAlcance(cita, await this.alcanceDe(actor));
        const [base, alertas, cobro] = await Promise.all([
            this.#decorada(cita),
            puertos.alertas.dePaciente(cita.idPaciente),
            puertos.cobros.estadoCobro(cita.idCita),
        ]);
        return { ...base, alertas, cobro };
    }

    /** GET /citas/:id/tratamientos (HU-65 · FR-017). */
    async listarTratamientos(idCita, actor) {
        const cita = await this.obtenerCita(idCita);
        this.exigirAlcance(cita, await this.alcanceDe(actor));
        return this.#tratamientosConTotal(idCita);
    }

    // ------------------------------------------------------------------ recepción

    /** POST /citas (HU-56 · FR-001 a FR-004). */
    async crear(datos = {}, actor) {
        await this.#exigirPersonal(actor);
        const v = new Validador()
            .entero('idPaciente', datos.idPaciente)
            .entero('idEspecialista', datos.idEspecialista)
            .fecha('fecha', datos.fecha)
            .hora('horaInicio', datos.horaInicio)
            .hora('horaFin', datos.horaFin, { obligatorio: false })
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 120 });
        validarTratamientos(v, datos.tratamientos);
        this.#validarHoraFin(v, datos);
        v.validar();

        const { cita } = await this.#agendar({
            idPaciente: Number(datos.idPaciente),
            idEspecialista: Number(datos.idEspecialista),
            fecha: datos.fecha,
            horaInicio: String(datos.horaInicio).slice(0, 5),
            horaFin: datos.horaFin ? String(datos.horaFin).slice(0, 5) : null,
            idsTratamiento: datos.tratamientos.map(Number),
            descripcion: limpio(datos.descripcion),
            origen: 'RECEPCION',
        });
        return cita;
    }

    /** PUT /citas/:id (HU-60 · FR-009, FR-010, RN-15). */
    async actualizar(idCita, datos = {}, actor) {
        await this.#exigirPersonal(actor);
        const cita = await this.obtenerCita(idCita);
        this.#exigirPendiente(cita);
        if (this.#horasHasta(cita) < VENTANA_PERSONAL_H) {
            throw new ErrorNegocio(409, 'CITA_PROXIMA', 'Faltan menos de 2 días para la cita: ya no se puede editar, pero puede cancelarla', { sugerencia: 'cancelar' });
        }
        const v = new Validador()
            .fecha('fecha', datos.fecha)
            .hora('horaInicio', datos.horaInicio)
            .hora('horaFin', datos.horaFin, { obligatorio: false })
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 120 })
            .fechaHoraIso('updatedAt', datos.updatedAt);
        validarTratamientos(v, datos.tratamientos, { obligatorio: false });
        this.#validarHoraFin(v, datos);
        v.validar();

        return this.#reagendar(cita, {
            fecha: datos.fecha,
            horaInicio: String(datos.horaInicio).slice(0, 5),
            horaFin: datos.horaFin ? String(datos.horaFin).slice(0, 5) : null,
            descripcion: datos.descripcion === undefined ? cita.descripcion : limpio(datos.descripcion),
            idsTratamiento: datos.tratamientos ? datos.tratamientos.map(Number) : null,
            updatedAt: datos.updatedAt,
        });
    }

    /** PATCH /citas/:id/estado (HU-62 · FR-013, FR-014). El especialista solo cambia las suyas. */
    async cambiarEstado(idCita, datos = {}, actor) {
        const alcance = await this.alcanceDe(actor);
        const cita = await this.obtenerCita(idCita);
        if (alcance.tipo === 'paciente') throw sinPermiso('Para cancelar su cita use el portal del paciente');
        this.exigirAlcance(cita, alcance);

        const v = new Validador().enLista('estado', datos.estado, ['REALIZADA', 'CANCELADA']);
        const estado = datos.estado ? String(datos.estado).toUpperCase() : null;
        if (estado === 'CANCELADA') v.texto('motivo', datos.motivo, { min: 5, max: 200 });
        v.validar();

        this.#exigirPendiente(cita);
        const motivo = estado === 'CANCELADA' ? limpio(datos.motivo) : null;
        if (!(await citaModel.cambiarEstado(idCita, estado, motivo))) this.#exigirPendiente({ estado: 'CAMBIADA' });
        return this.#decorada(await this.obtenerCita(idCita));
    }

    /** DELETE /citas/:id (HU-61 · FR-011, FR-012). */
    async eliminar(idCita, actor) {
        await this.#exigirPersonal(actor);
        const cita = await this.obtenerCita(idCita);
        if (cita.estado === 'PENDIENTE') {
            throw new ErrorNegocio(409, 'CITA_PENDIENTE', 'Una cita pendiente no se elimina: cancélela', { sugerencia: 'cancelar' });
        }
        if (cita.estado === 'REALIZADA' || (await puertos.cobros.estadoCobro(idCita)).cobrada) {
            throw new ErrorNegocio(409, 'CITA_NO_ELIMINABLE', 'La cita está realizada o cobrada: se conserva para el historial');
        }
        await citaModel.eliminar(idCita);
        return { eliminado: true };
    }

    /** POST /citas/:id/tratamientos (HU-63 · FR-015). */
    async agregarTratamientos(idCita, datos = {}, actor) {
        await this.#exigirPersonal(actor);
        const v = new Validador();
        validarTratamientos(v, datos.tratamientos);
        v.validar();
        const cita = await this.obtenerCita(idCita);
        this.#exigirPendiente(cita);

        const ids = datos.tratamientos.map(Number);
        const actuales = (await citaModel.tratamientosDe([idCita])).get(idCita) || [];
        const repetidos = ids.filter((id) => actuales.some((t) => t.idTratamiento === id));
        if (repetidos.length) {
            throw new ErrorNegocio(409, 'TRATAMIENTO_REPETIDO', 'El tratamiento ya está en la cita', { tratamientos: repetidos });
        }
        const items = [];
        for (const id of ids) items.push({ idTratamiento: id, precio: (await tratamientoService.exigirActivo(id)).precio });
        await citaModel.agregarTratamientos(idCita, items);
        return this.#tratamientosConTotal(idCita);
    }

    /** DELETE /citas/:id/tratamientos/:idTratamiento (HU-64 · FR-016). */
    async quitarTratamiento(idCita, idTratamiento, actor) {
        await this.#exigirPersonal(actor);
        const cita = await this.obtenerCita(idCita);
        this.#exigirPendiente(cita);
        const actuales = (await citaModel.tratamientosDe([idCita])).get(idCita) || [];
        if (!actuales.some((t) => t.idTratamiento === idTratamiento)) {
            throw new ErrorNegocio(404, 'TRATAMIENTO_NO_ASIGNADO', 'El tratamiento no está en la cita');
        }
        if (actuales.length <= 1) {
            throw new ErrorNegocio(409, 'ULTIMO_TRATAMIENTO', 'La cita debe tener al menos un tratamiento');
        }
        // Dos quitas simultáneas no pueden dejar la cita vacía: bloquea la cita y vuelve a contar.
        await db.transaccion(async (tx) => {
            await citaModel.bloquearCita(idCita, tx);
            await citaModel.quitarTratamiento(idCita, idTratamiento, tx);
            if (!(await citaModel.contarTratamientos(idCita, tx))) {
                throw new ErrorNegocio(409, 'ULTIMO_TRATAMIENTO', 'La cita debe tener al menos un tratamiento');
            }
        });
        return { eliminado: true };
    }

    // ------------------------------------------------------------------ portal del paciente

    /** POST /pacientes/me/citas (HU-68 · FR-021). Si el espacio se ocupó, ofrece alternativas. */
    async solicitar(actor, datos = {}) {
        const { idPaciente } = await this.#exigirPaciente(actor);
        new Validador()
            .entero('idEspecialista', datos.idEspecialista)
            .entero('idTratamiento', datos.idTratamiento)
            .fecha('fecha', datos.fecha)
            .hora('horaInicio', datos.horaInicio)
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 120 })
            .validar();

        const idEspecialista = Number(datos.idEspecialista);
        const idTratamiento = Number(datos.idTratamiento);
        try {
            const { cita, paciente } = await this.#agendar({
                idPaciente,
                idEspecialista,
                fecha: datos.fecha,
                horaInicio: String(datos.horaInicio).slice(0, 5),
                horaFin: null,
                idsTratamiento: [idTratamiento],
                descripcion: limpio(datos.descripcion),
                origen: 'PACIENTE',
            });
            await this.#notificar(paciente, 'Su cita en DentalCare quedó agendada', cita, 'Su cita quedó agendada');
            return cita;
        } catch (error) {
            if (!['CRUCE_ESPECIALISTA', 'CRUCE_PACIENTE'].includes(error.codigo)) throw error;
            const { duracionMin } = await tratamientoService.exigirActivo(idTratamiento);
            const alternativas = (await disponibilidad.espacios({ idEspecialista, desde: datos.fecha, hasta: sumarDias(datos.fecha, 6), duracion: duracionMin })).slice(0, 5);
            throw new ErrorNegocio(409, error.codigo, `${error.message}. Elija otro espacio`, { ...(error.detalles || {}), alternativas });
        }
    }

    /** PUT /pacientes/me/citas/:id (HU-69 · FR-022, FR-023, RN-16). */
    async reprogramar(actor, idCita, datos = {}) {
        const cita = await this.#citaDelPaciente(actor, idCita);
        new Validador().fecha('fecha', datos.fecha).hora('horaInicio', datos.horaInicio).fechaHoraIso('updatedAt', datos.updatedAt).validar();
        const nueva = await this.#reagendar(cita, {
            fecha: datos.fecha,
            horaInicio: String(datos.horaInicio).slice(0, 5),
            horaFin: null,
            descripcion: cita.descripcion,
            idsTratamiento: null,
            updatedAt: datos.updatedAt,
        });
        await this.#notificar(await puertos.pacientes.obtener(cita.idPaciente), 'Su cita en DentalCare fue reprogramada', nueva, 'Su cita fue reprogramada');
        return nueva;
    }

    /** PATCH /pacientes/me/citas/:id/cancelacion (HU-69 · FR-022, FR-023, RN-16). */
    async cancelar(actor, idCita, datos = {}) {
        const cita = await this.#citaDelPaciente(actor, idCita);
        new Validador().texto('motivo', datos.motivo, { min: 5, max: 200 }).validar();
        if (!(await citaModel.cambiarEstado(idCita, 'CANCELADA', limpio(datos.motivo)))) this.#exigirPendiente({ estado: 'CAMBIADA' });
        const cancelada = await this.#decorada(await this.obtenerCita(idCita));
        await this.#notificar(await puertos.pacientes.obtener(cita.idPaciente), 'Su cita en DentalCare fue cancelada', cancelada, 'Su cita fue cancelada');
        return cancelada;
    }

    /** Cita propia, pendiente y a 24 horas o más (RN-16). */
    async #citaDelPaciente(actor, idCita) {
        const alcance = await this.#exigirPaciente(actor);
        const cita = await this.obtenerCita(idCita);
        this.exigirAlcance(cita, alcance);
        this.#exigirPendiente(cita);
        if (this.#horasHasta(cita) < VENTANA_PACIENTE_H) {
            throw new ErrorNegocio(409, 'FUERA_DE_PLAZO', 'Faltan menos de 24 horas para la cita: comuníquese con el consultorio para reprogramarla o cancelarla');
        }
        return cita;
    }

    // ------------------------------------------------------------------ reglas compartidas

    /** Valida y crea la cita con sus tratamientos (FR-001 a FR-004). Devuelve { cita, paciente }. */
    async #agendar(d) {
        await this.#exigirFuturo(d.fecha, d.horaInicio);
        const paciente = await puertos.pacientes.obtener(d.idPaciente);
        if (!paciente) throw new ErrorNegocio(404, 'PACIENTE_NO_EXISTE', 'Paciente no encontrado');
        if (paciente.estado !== 'ACTIVO') throw new ErrorNegocio(409, 'PACIENTE_INACTIVO', 'El paciente está inactivo');
        await this.#exigirEspecialista(d.idEspecialista);

        const tratamientos = [];
        for (const id of d.idsTratamiento) tratamientos.push(await tratamientoService.exigirActivo(id));
        const horaFin = this.#horaFin(d.horaInicio, d.horaFin, tratamientos);
        await this.#exigirHorario(d.idEspecialista, d.fecha, d.horaInicio, horaFin);

        const idCita = await db.transaccion(async (tx) => {
            await this.#exigirSinCruces({ ...d, horaFin }, tx);
            const id = await citaModel.crear(
                { idPaciente: d.idPaciente, idEspecialista: d.idEspecialista, fecha: d.fecha, horaInicio: d.horaInicio, horaFin, descripcion: d.descripcion, origen: d.origen },
                tx
            );
            await citaModel.agregarTratamientos(id, tratamientos.map((t) => ({ idTratamiento: t.idTratamiento, precio: t.precio })), tx);
            return id;
        });
        return { cita: await this.#decorada(await this.obtenerCita(idCita)), paciente };
    }

    /** Mueve la cita (y opcionalmente reemplaza sus tratamientos conservando los precios ya pactados). */
    async #reagendar(cita, d) {
        await this.#exigirFuturo(d.fecha, d.horaInicio);
        await this.#exigirEspecialista(cita.idEspecialista);

        const actuales = (await citaModel.tratamientosDe([cita.idCita])).get(cita.idCita) || [];
        let items = actuales;
        if (d.idsTratamiento) {
            items = [];
            for (const id of d.idsTratamiento) {
                const previo = actuales.find((t) => t.idTratamiento === id);
                items.push(previo || (await tratamientoService.exigirActivo(id)));
            }
        }
        const horaFin = this.#horaFin(d.horaInicio, d.horaFin, items);
        await this.#exigirHorario(cita.idEspecialista, d.fecha, d.horaInicio, horaFin);

        await db.transaccion(async (tx) => {
            await this.#exigirSinCruces(
                { idEspecialista: cita.idEspecialista, idPaciente: cita.idPaciente, fecha: d.fecha, horaInicio: d.horaInicio, horaFin, excluirId: cita.idCita },
                tx
            );
            const cambios = await citaModel.actualizarConVersion(
                cita.idCita, { fecha: d.fecha, horaInicio: d.horaInicio, horaFin, descripcion: d.descripcion }, new Date(d.updatedAt), tx
            );
            if (!cambios) {
                throw new ErrorNegocio(409, 'DATOS_DESACTUALIZADOS', 'La cita cambió desde que abrió el formulario: vuelva a cargarla');
            }
            if (d.idsTratamiento) {
                await citaModel.reemplazarTratamientos(cita.idCita, items.map((t) => ({ idTratamiento: t.idTratamiento, precio: t.precio })), tx);
            }
        });
        return this.#decorada(await this.obtenerCita(cita.idCita));
    }

    /** RN-28 y FR-001: ni festivos ni fechas u horas pasadas. */
    async #exigirFuturo(fecha, horaInicio) {
        await festivos.exigirNoFestivo(fecha);
        if (inicioDe(fecha, horaInicio) <= this.ahora()) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { fecha: 'La fecha y hora ya pasaron' });
        }
    }

    async #exigirEspecialista(idEspecialista) {
        const especialista = await puertos.especialistas.obtener(idEspecialista);
        if (!especialista) throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', 'Especialista no encontrado');
        if (especialista.estado !== 'ACTIVO') throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'El especialista está inactivo');
        return especialista;
    }

    /** FR-003: la cita completa cabe en una franja del día (con la novedad vigente, si la hay). */
    async #exigirHorario(idEspecialista, fecha, horaInicio, horaFin) {
        const franjas = await puertos.agenda.franjasDelDia(idEspecialista, fecha);
        if (!franjas.some((f) => f.horaInicio <= horaInicio && horaFin <= f.horaFin)) {
            throw new ErrorNegocio(409, 'FUERA_DE_HORARIO', 'La cita está fuera del horario del especialista', { franjas });
        }
    }

    /** RN-14 / FR-002 dentro de la transacción: bloquea especialista y paciente (en ese orden) y busca cruces. */
    async #exigirSinCruces(d, tx) {
        await citaModel.bloquearEspecialista(d.idEspecialista, tx);
        await citaModel.bloquearPaciente(d.idPaciente, tx);
        const cruces = await citaModel.cruces(
            { idEspecialista: d.idEspecialista, idPaciente: d.idPaciente, fecha: d.fecha, horaInicio: d.horaInicio, horaFin: d.horaFin, excluirId: d.excluirId || 0 },
            tx
        );
        if (cruces.especialista.length) throw new ErrorNegocio(409, 'CRUCE_ESPECIALISTA', 'El especialista ya tiene una cita en ese horario');
        if (cruces.paciente.length) throw new ErrorNegocio(409, 'CRUCE_PACIENTE', 'El paciente ya tiene una cita pendiente en ese horario');
    }

    /** FR-004: sin horaFin se propone inicio + suma de las duraciones. */
    #horaFin(horaInicio, horaFin, tratamientos) {
        if (horaFin) return horaFin;
        const propuesta = sumarMinutos(horaInicio, tratamientos.reduce((s, t) => s + t.duracionMin, 0));
        if (!propuesta) throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { horaFin: 'La cita terminaría después de la medianoche' });
        return propuesta;
    }

    #validarHoraFin(v, datos) {
        if (datos.horaFin && !v.errores.horaFin && !v.errores.horaInicio && String(datos.horaFin).slice(0, 5) <= String(datos.horaInicio).slice(0, 5)) {
            v.agregar('horaFin', 'Debe ser posterior a la hora de inicio');
        }
    }

    #exigirPendiente(cita) {
        if (cita.estado !== 'PENDIENTE') throw new ErrorNegocio(409, 'CITA_NO_EDITABLE', 'La cita ya está realizada o cancelada');
    }

    #horasHasta(cita) {
        return (inicioDe(cita.fecha, cita.horaInicio).getTime() - this.ahora().getTime()) / HORA_MS;
    }

    async #decorada(cita) {
        return decorar(cita, (await citaModel.tratamientosDe([cita.idCita])).get(cita.idCita));
    }

    async #tratamientosConTotal(idCita) {
        const { tratamientos, total } = decorar({ idCita, estado: 'PENDIENTE' }, (await citaModel.tratamientosDe([idCita])).get(idCita));
        return { tratamientos, total };
    }

    /** Correo al paciente (FR-021, FR-023). Un fallo del correo no deshace la operación. */
    async #notificar(paciente, asunto, cita, encabezado) {
        if (!paciente?.correo) return;
        const especialista = `${cita.especialista.nombre} ${cita.especialista.apellido}`;
        const texto = [
            `Hola, ${paciente.nombre}:`,
            '',
            `${encabezado}: ${cita.fecha} a las ${cita.horaInicio} con ${especialista} (estado: ${cita.estado}).`,
            '',
            'Puede reprogramarla o cancelarla en el portal hasta 24 horas antes; después, llame al consultorio.',
        ].join('\n');
        try {
            await correo.enviar({ para: paciente.correo, asunto, texto });
        } catch (error) {
            if (process.env.NODE_ENV !== 'test') console.warn(`[citas] No se pudo enviar el correo de la cita ${cita.idCita}: ${error.message}`);
        }
    }
}

module.exports = new CitaService();
