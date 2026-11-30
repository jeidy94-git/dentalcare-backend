/**
 * Puerto `agenda`: implementación por defecto (spec 008). La reemplaza la spec 005.
 *  franjasDelDia(idEspecialista, 'YYYY-MM-DD') -> [{ horaInicio: 'HH:MM', horaFin: 'HH:MM' }]
 *
 * Supuesto de la 008 (por confirmar con la 005): una NOVEDAD VIGENTE de esa fecha reemplaza el horario
 * semanal del día por [hora_entrada, hora_salida]. Si no hay, se usan las franjas ACTIVAS de HORARIO.
 */
const modelo = require('../models/integracion.model');
const { diaSemana } = require('../utils/fechas');

module.exports = {
    async franjasDelDia(idEspecialista, fecha) {
        const novedad = await modelo.novedadVigente(idEspecialista, fecha);
        if (novedad) return [{ horaInicio: novedad.horaEntrada, horaFin: novedad.horaSalida }];
        return modelo.franjasHorario(idEspecialista, diaSemana(fecha));
    },
};
