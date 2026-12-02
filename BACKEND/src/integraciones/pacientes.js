/**
 * Puerto `pacientes`: implementación por defecto (spec 008). La reemplaza la spec 006.
 *  obtener(id)        -> { idPaciente, idUsuario, nombre, apellido, tipoDocumento, numeroDocumento, correo, celular, estado } | null
 *  idPorUsuario(id)   -> idPaciente | null
 *  obtenerVarios(ids) -> Map<idPaciente, paciente> en una consulta (spec 010)
 * tipoDocumento, celular y obtenerVarios son la ampliación aditiva de la spec 010
 * (specs/010-cobros-pagos/contracts/integracion-006-009-012.md §2).
 */
const modelo = require('../models/integracion.model');

module.exports = {
    obtener: (idPaciente) => modelo.pacientePorId(idPaciente),
    idPorUsuario: (idUsuario) => modelo.pacienteIdPorUsuario(idUsuario),
    obtenerVarios: (ids) => modelo.pacientesPorIds(ids),
};
