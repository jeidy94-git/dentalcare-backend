/**
 * Puerto `especialistas`: implementación por defecto (spec 008). La reemplaza la spec 004.
 *  obtener(id)          -> { idEspecialista, idUsuario, nombre, apellido, estado } | null
 *  idPorUsuario(id)     -> idEspecialista | null
 *  listarActivos()      -> [{ idEspecialista, idUsuario, nombre, apellido, estado }]
 */
const modelo = require('../models/integracion.model');

module.exports = {
    obtener: (idEspecialista) => modelo.especialistaPorId(idEspecialista),
    idPorUsuario: (idUsuario) => modelo.especialistaIdPorUsuario(idUsuario),
    listarActivos: () => modelo.especialistasActivos(),
};
