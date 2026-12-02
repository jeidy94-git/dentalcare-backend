/**
 * Servicio de Asistencia del personal (spec 005-horarios-novedades · HU-41).
 * Reglas:
 *  FR-015 Llegada y salida con la HORA DEL SERVIDOR (constitución IV), nunca con una hora del cuerpo.
 *         Retraso: llegar 15 minutos o más después del inicio de la primera franja del día (agenda de ese día,
 *         con la novedad activa si la hay). Un registro por especialista y día.
 *  FR-016 Resumen por periodo y especialista: días trabajados, retrasos e inasistencias. Inasistencia = día
 *         hábil (no festivo, RN-28), ya transcurrido, con horario (franjas semanales o novedad no cancelada)
 *         y sin registro de llegada (research R-04).
 *
 * Alcance: la recepción registra para cualquier especialista (`idEspecialista` en el cuerpo); un especialista
 * solo registra y consulta la suya (RNF-PRI-03).
 * Para la spec 004 (HU-30): registra el verificador de uso `asistencias`.
 */

const asistenciaModel = require('../models/asistencia.model');
const horarioModel = require('../models/horario.model');
const novedadModel = require('../models/novedad.model');
const especialistaService = require('./especialista.service');
const festivos = require('./festivos.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');
const { ahoraBogota, aMinutos, diaSemana, diasEntre, rangoFechas, sumarDias } = require('../utils/fechas');

const MINUTOS_RETRASO = 15; //  FR-015
const MAX_DIAS_RANGO = 92; //   resumen de hasta un trimestre (research R-04)

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

class AsistenciaService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
        especialistaService.usos.registrar('asistencias', (idEspecialista) => asistenciaModel.deEspecialista(idEspecialista));
    }

    // ------------------------------------------------------------------ registro

    /** POST /asistencias/llegada (HU-41 esc. 1). */
    async registrarLlegada(datos = {}, actor) {
        const idEspecialista = await this.#especialistaObjetivo(datos, actor);
        const { fecha, hora } = ahoraBogota(this.ahora());
        if (await asistenciaModel.buscarDelDia(idEspecialista, fecha)) {
            throw new ErrorNegocio(409, 'LLEGADA_YA_REGISTRADA', 'La llegada de hoy ya está registrada');
        }
        const franjas = await puertos.agenda.franjasDelDia(idEspecialista, fecha);
        const inicio = franjas.length ? franjas[0].horaInicio : null;
        const tarde = inicio ? aMinutos(hora) - aMinutos(inicio) : 0;
        const minutosRetraso = tarde >= MINUTOS_RETRASO ? tarde : 0;

        let id;
        try {
            id = await asistenciaModel.registrarLlegada({
                idEspecialista, fecha, horaLlegada: hora, minutosRetraso, observacion: limpio(datos.observacion), idRegistradoPor: actor.idUsuario,
            });
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') throw new ErrorNegocio(409, 'LLEGADA_YA_REGISTRADA', 'La llegada de hoy ya está registrada');
            throw error;
        }
        return this.#decorar(await asistenciaModel.buscarPorId(id), inicio);
    }

    /** POST /asistencias/salida (HU-41 esc. 2): calcula el tiempo trabajado. */
    async registrarSalida(datos = {}, actor) {
        const idEspecialista = await this.#especialistaObjetivo(datos, actor);
        const { fecha, hora } = ahoraBogota(this.ahora());
        const registro = await asistenciaModel.buscarDelDia(idEspecialista, fecha);
        if (!registro) throw new ErrorNegocio(409, 'SIN_LLEGADA', 'Registre primero la llegada de hoy');
        if (registro.horaSalida || (await asistenciaModel.registrarSalida(registro.idAsistencia, hora, limpio(datos.observacion))) === 0) {
            throw new ErrorNegocio(409, 'SALIDA_YA_REGISTRADA', 'La salida de hoy ya está registrada');
        }
        return this.#decorar(await asistenciaModel.buscarPorId(registro.idAsistencia));
    }

    // ------------------------------------------------------------------ consulta

    /**
     * GET /asistencias?especialista&desde&hasta&page&limit (HU-41 esc. 3 · FR-016).
     * data = { registros (paginados), resumen (por especialista, todo el periodo) }. Por defecto: el mes en curso.
     */
    async listar(filtros = {}, actor) {
        const hoy = ahoraBogota(this.ahora()).fecha;
        const v = new Validador()
            .entero('especialista', filtros.especialista, { obligatorio: false })
            .fecha('desde', filtros.desde, { obligatorio: false })
            .fecha('hasta', filtros.hasta, { obligatorio: false });
        v.validar();
        const desde = texto(filtros.desde) || `${hoy.slice(0, 8)}01`;
        const hasta = texto(filtros.hasta) || hoy;
        if (hasta < desde) v.agregar('hasta', 'Debe ser igual o posterior a desde');
        else if (diasEntre(desde, hasta) >= MAX_DIAS_RANGO) v.agregar('hasta', `El periodo no puede superar ${MAX_DIAS_RANGO} días`);
        v.validar();

        const propio = await puertos.especialistas.idPorUsuario(actor.idUsuario);
        const idEspecialista = propio || (texto(filtros.especialista) ? Number(filtros.especialista) : undefined);
        const { page, limit, offset } = paginar(filtros);
        const criterios = { idEspecialista, desde, hasta };
        const [registros, total, resumen] = await Promise.all([
            asistenciaModel.listar({ ...criterios, limit, offset }),
            asistenciaModel.contar(criterios),
            this.#resumen(criterios, hoy),
        ]);
        return {
            data: { desde, hasta, registros: registros.map((r) => this.#decorar(r)), resumen },
            meta: { page, limit, total },
        };
    }

    // ------------------------------------------------------------------ privados

    /** Especialista sobre el que se registra: el propio si el actor es especialista; si no, el del cuerpo (activo). */
    async #especialistaObjetivo(datos, actor) {
        new Validador().texto('observacion', datos.observacion, { obligatorio: false, max: 200 }).validar();
        const propio = await puertos.especialistas.idPorUsuario(actor.idUsuario);
        if (propio) {
            if (texto(datos.idEspecialista) && Number(datos.idEspecialista) !== propio) {
                throw new ErrorNegocio(403, 'SIN_PERMISO', 'Solo puede registrar su propia asistencia');
            }
            return propio;
        }
        new Validador().entero('idEspecialista', datos.idEspecialista).validar();
        const especialista = await puertos.especialistas.obtener(Number(datos.idEspecialista));
        if (!especialista) throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', 'Especialista no encontrado');
        if (especialista.estado !== 'ACTIVO') throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'El especialista está inactivo');
        return especialista.idEspecialista;
    }

    /** FR-016: { idEspecialista, nombre, apellido, diasConHorario, diasTrabajados, retrasos, inasistencias, fechasInasistencia }. */
    async #resumen({ idEspecialista, desde, hasta }, hoy) {
        const especialistas = idEspecialista
            ? [await puertos.especialistas.obtener(idEspecialista)].filter(Boolean)
            : await puertos.especialistas.listarActivos();
        const agregados = await asistenciaModel.agregadoPorEspecialista({ idEspecialista, desde, hasta });
        const ultimoDia = hasta < hoy ? hasta : sumarDias(hoy, -1); // hoy aún puede llegar
        const dias = desde <= ultimoDia ? rangoFechas(desde, ultimoDia) : [];
        const festivosDelRango = await this.#festivos(dias);

        const resumen = [];
        for (const e of especialistas) {
            const franjas = await horarioModel.activasDeEspecialista(e.idEspecialista);
            const diasSemana = new Set(franjas.map((f) => f.diaSemana));
            const conNovedad = dias.length ? await novedadModel.noCanceladasEnRango(e.idEspecialista, desde, ultimoDia) : new Set();
            const propio = agregados.get(e.idEspecialista) || { fechas: new Set(), retrasos: 0 };
            const laborables = dias.filter((f) => !festivosDelRango.has(f) && (conNovedad.has(f) || diasSemana.has(diaSemana(f))));
            const faltas = laborables.filter((f) => !propio.fechas.has(f));
            resumen.push({
                idEspecialista: e.idEspecialista,
                nombre: e.nombre,
                apellido: e.apellido,
                diasConHorario: laborables.length,
                diasTrabajados: propio.fechas.size,
                retrasos: propio.retrasos,
                inasistencias: faltas.length,
                fechasInasistencia: faltas,
            });
        }
        return resumen;
    }

    async #festivos(dias) {
        const anios = [...new Set(dias.map((d) => Number(d.slice(0, 4))))];
        const conjunto = new Set();
        for (const anio of anios) {
            (await festivos.festivosDe(anio)).festivos.forEach((f) => conjunto.add(f.fecha));
        }
        return conjunto;
    }

    /** + retraso (bool), minutosTrabajados (null sin salida) y horaProgramada si se conoce. */
    #decorar(r, horaProgramada) {
        const minutosTrabajados = r.horaSalida ? aMinutos(r.horaSalida) - aMinutos(r.horaLlegada) : null;
        const extra = horaProgramada !== undefined ? { horaProgramada } : {};
        return { ...r, ...extra, retraso: r.minutosRetraso >= MINUTOS_RETRASO, minutosTrabajados };
    }
}

module.exports = new AsistenciaService();
module.exports.MINUTOS_RETRASO = MINUTOS_RETRASO;
