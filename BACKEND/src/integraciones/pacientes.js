/**
 * Puerto `pacientes`: implementación por defecto (spec 008). La reemplaza la spec 006.
 *  obtener(id)       -> { idPaciente, idUsuario, nombre, apellido, numeroDocumento, correo, estado } | null
 *  idPorUsuario(id)  -> idPaciente | null
 */
const modelo = require('../models/integracion.model');

module.exports = {
    obtener: (idPaciente) => modelo.pacientePorId(idPaciente),
    idPorUsuario: (idUsuario) => modelo.pacienteIdPorUsuario(idUsuario),
};
