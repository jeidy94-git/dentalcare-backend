/**
 * Servicio de Tratamientos (spec 007-tratamientos · HU-50 a HU-55).
 * Reglas:
 *  RN-12 Precio mínimo $ 1.000 y nombre único; solo los tratamientos activos se agendan o cobran.
 *  RN-13 Un tratamiento usado en citas o cobros no se elimina: se inactiva.
 *
 * Para las specs 008 (citas) y 010 (cobros):
 *  - exigirActivo(idTratamiento) antes de crear una cita o un cobro (RN-12, SC-002).
 *  - usos.registrar('citas' | 'cobros', fn) para que HU-53 detecte el uso (RN-13).
 *
 * Esqueleto de la fase 1 (T008). Cada historia agrega aquí sus operaciones.
 */

const tratamientoModel = require('../models/tratamiento.model');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { crearRegistro } = require('../utils/registro-verificadores');

const TIPOS_USO = Object.freeze({ CITAS: 'citas', COBROS: 'cobros' });

class TratamientoService {
    constructor() {
        /** Verificadores de uso que registran las specs 008 y 010 (research R-03). */
        this.usos = crearRegistro('usos de tratamiento');
    }

    /** Tratamiento por id o 404. */
    async obtenerPorId(idTratamiento) {
        const tratamiento = await tratamientoModel.buscarPorId(idTratamiento);
        if (!tratamiento) {
            throw new ErrorNegocio(404, 'TRATAMIENTO_NO_EXISTE', 'Tratamiento no encontrado');
        }
        return tratamiento;
    }
}

module.exports = new TratamientoService();
module.exports.TIPOS_USO = TIPOS_USO;
