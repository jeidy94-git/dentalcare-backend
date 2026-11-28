/**
 * Modelo PACIENTE (solo SQL). Spec 003: ficha mínima creada en el registro en línea (HU-21).
 * La spec 006 amplía la tabla y este modelo.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

function aPaciente(f) {
    return {
        idPaciente: f.id_paciente,
        idUsuario: f.id_usuario,
        autorizaDatosSensibles: Boolean(f.autoriza_datos_sensibles),
        fechaAutorizacion: isoBogota(f.fecha_autorizacion),
        estado: f.estado,
    };
}

/** Crea la ficha con la autorización de datos sensibles fechada ahora (Ley 1581). Devuelve el id. */
async function crearFichaMinima(idUsuario, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO PACIENTE (id_usuario, autoriza_datos_sensibles, fecha_autorizacion, estado)
         VALUES (?, 1, CURRENT_TIMESTAMP(3), 'ACTIVO')`,
        [idUsuario]
    );
    return r.insertId;
}

async function buscarPorUsuario(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT id_paciente, id_usuario, autoriza_datos_sensibles, fecha_autorizacion, estado
           FROM PACIENTE WHERE id_usuario = ?`,
        [idUsuario]
    );
    return filas.length ? aPaciente(filas[0]) : null;
}

module.exports = { crearFichaMinima, buscarPorUsuario };
