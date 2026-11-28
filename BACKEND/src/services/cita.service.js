/**
 * Servicio de Citas (spec 008-citas · HU-56 a HU-70). Esqueleto de la fase 2 (T011).
 *
 *  - Alcance por identidad (RNF-PRI-03, research R-03): paciente -> solo sus citas; especialista -> su agenda.
 *  - Al cargarse registra los verificadores reales en otras specs:
 *      · spec 007 (RN-13): tratamientoService.usos 'citas'  -> un tratamiento usado no se elimina.
 *      · spec 002 (HU-16 esc. 3): pendientes 'citas_futuras' -> reasignar antes de inactivar al especialista.
 * Datos de otras specs solo por puertos (src/integraciones/).
 */

const citaModel = require('../models/cita.model');
const tratamientoService = require('./tratamiento.service');
const pendientes = require('./pendientes.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { textoSqlBogota } = require('../utils/fechas');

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

    /** 403 si la cita no está en el alcance del actor (HU-67 esc. 2). */
    exigirAlcance(cita, alcance) {
        const propia =
            alcance.tipo === 'personal'
            || (alcance.tipo === 'paciente' && cita.idPaciente === alcance.idPaciente)
            || (alcance.tipo === 'especialista' && cita.idEspecialista === alcance.idEspecialista);
        if (!propia) throw new ErrorNegocio(403, 'SIN_PERMISO', 'No tiene acceso a esta cita');
    }
}

module.exports = new CitaService();
