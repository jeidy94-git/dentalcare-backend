/**
 * Espacios libres para agendar (spec 008 · FR-020, HU-56, HU-68 · research R-09).
 *
 * Un espacio es un inicio cada 15 minutos dentro de una franja del especialista (puerto `agenda`,
 * con la novedad VIGENTE si la hay) en el que cabe la duración pedida sin cruzarse con una cita
 * PENDIENTE. Los festivos (RN-28) y las horas que ya pasaron no tienen espacios.
 */

const citaModel = require('../models/cita.model');
const festivos = require('./festivos.service');
const tratamientoService = require('./tratamiento.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { ahoraBogota, inicioDe, aMinutos, deMinutos, sumarDias, rangoFechas, seCruzan } = require('../utils/fechas');

const PASO_MIN = 15;
const MAX_DIAS = 31;

class DisponibilidadService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
    }

    /** [{ fecha, horaInicio, horaFin }] de un especialista entre dos fechas (inclusive). */
    async espacios({ idEspecialista, desde, hasta, duracion }) {
        const ahora = this.ahora();
        const resultado = [];
        for (const fecha of rangoFechas(desde, hasta)) {
            if ((await festivos.esFestivo(fecha)).festivo) continue;
            const franjas = await puertos.agenda.franjasDelDia(idEspecialista, fecha);
            if (!franjas.length) continue;
            const ocupados = await citaModel.ocupadosDelDia(idEspecialista, fecha);
            for (const franja of franjas) {
                const fin = aMinutos(franja.horaFin);
                for (let inicio = aMinutos(franja.horaInicio); inicio + duracion <= fin; inicio += PASO_MIN) {
                    const horaInicio = deMinutos(inicio);
                    const horaFin = deMinutos(inicio + duracion);
                    if (inicioDe(fecha, horaInicio) <= ahora) continue;
                    if (ocupados.some((o) => seCruzan(horaInicio, horaFin, o.horaInicio, o.horaFin))) continue;
                    resultado.push({ fecha, horaInicio, horaFin });
                }
            }
        }
        return resultado;
    }

    /** GET /especialistas/:id/disponibilidad?fecha&duracion|tratamiento (HU-56). */
    async porEspecialista(idEspecialista, consulta = {}) {
        const v = new Validador().fecha('fecha', consulta.fecha);
        if (consulta.tratamiento === undefined) v.entero('duracion', consulta.duracion, { min: 5, max: 480 });
        else v.entero('tratamiento', consulta.tratamiento);
        v.validar();
        await this.#exigirEspecialista(idEspecialista);
        const duracion = await this.#duracion(consulta);
        return this.espacios({ idEspecialista, desde: consulta.fecha, hasta: consulta.fecha, duracion });
    }

    /** GET /disponibilidad?tratamiento&especialista?&desde&hasta (HU-68 esc. 1). */
    async paraPaciente(consulta = {}) {
        const hoy = ahoraBogota(this.ahora()).fecha;
        const desde = consulta.desde || hoy;
        const hasta = consulta.hasta || sumarDias(desde, 6);
        const v = new Validador()
            .entero('tratamiento', consulta.tratamiento)
            .entero('especialista', consulta.especialista, { obligatorio: false })
            .fecha('desde', desde)
            .fecha('hasta', hasta);
        if (!v.errores.desde && !v.errores.hasta) {
            if (hasta < desde) v.agregar('hasta', 'Debe ser igual o posterior a desde');
            else if (sumarDias(desde, MAX_DIAS - 1) < hasta) v.agregar('hasta', `El rango máximo es de ${MAX_DIAS} días`);
        }
        v.validar();

        const duracion = await this.#duracion({ tratamiento: consulta.tratamiento });
        const especialistas = consulta.especialista
            ? [await this.#exigirEspecialista(Number(consulta.especialista))]
            : await puertos.especialistas.listarActivos();

        const resultado = [];
        for (const e of especialistas) {
            const libres = await this.espacios({ idEspecialista: e.idEspecialista, desde: desde < hoy ? hoy : desde, hasta, duracion });
            for (const l of libres) resultado.push({ idEspecialista: e.idEspecialista, nombre: e.nombre, apellido: e.apellido, ...l });
        }
        return resultado.sort((a, b) => `${a.fecha}${a.horaInicio}`.localeCompare(`${b.fecha}${b.horaInicio}`) || a.idEspecialista - b.idEspecialista);
    }

    async #exigirEspecialista(idEspecialista) {
        const especialista = await puertos.especialistas.obtener(idEspecialista);
        if (!especialista) throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', 'Especialista no encontrado');
        if (especialista.estado !== 'ACTIVO') throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'El especialista está inactivo');
        return especialista;
    }

    async #duracion({ tratamiento, duracion }) {
        if (tratamiento !== undefined) return (await tratamientoService.exigirActivo(Number(tratamiento))).duracionMin;
        return Number(duracion);
    }
}

module.exports = new DisponibilidadService();
