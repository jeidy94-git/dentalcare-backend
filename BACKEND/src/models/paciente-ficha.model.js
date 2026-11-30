/**
 * Modelo PACIENTE_FICHA y PACIENTE_ACUDIENTE (solo SQL). Spec 006-pacientes.
 * Tablas satélite 1:1 con PACIENTE (data-model.md): la 006 no altera PACIENTE ni USUARIO.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 */

const db = require('../config/database');

/** Crea o reemplaza la ficha demográfica (upsert: el registro en línea no la crea, research R-07). */
async function guardarFicha(idPaciente, f, ejecutor = db) {
    await ejecutor.ejecutarConsulta(
        `INSERT INTO PACIENTE_FICHA (id_paciente, fecha_nacimiento, sexo, eps, contacto_emergencia, telefono_emergencia)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE fecha_nacimiento = VALUES(fecha_nacimiento), sexo = VALUES(sexo), eps = VALUES(eps),
                                 contacto_emergencia = VALUES(contacto_emergencia),
                                 telefono_emergencia = VALUES(telefono_emergencia)`,
        [idPaciente, f.fechaNacimiento, f.sexo, f.eps, f.contactoEmergencia, f.telefonoEmergencia]
    );
}

/** Solo los datos de emergencia y la EPS (portal del paciente, HU-49). Devuelve affectedRows (0 = sin ficha). */
async function actualizarContactoFicha(idPaciente, f, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE PACIENTE_FICHA
            SET eps = ?, contacto_emergencia = ?, telefono_emergencia = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_paciente = ?`,
        [f.eps, f.contactoEmergencia, f.telefonoEmergencia, idPaciente]
    );
    return r.affectedRows;
}

/** Crea o reemplaza el acudiente (HU-42 esc. 3). */
async function guardarAcudiente(idPaciente, a, ejecutor = db) {
    await ejecutor.ejecutarConsulta(
        `INSERT INTO PACIENTE_ACUDIENTE (id_paciente, nombre, tipo_documento, numero_documento, parentesco, celular)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE nombre = VALUES(nombre), tipo_documento = VALUES(tipo_documento),
                                 numero_documento = VALUES(numero_documento), parentesco = VALUES(parentesco),
                                 celular = VALUES(celular)`,
        [idPaciente, a.nombre, a.tipoDocumento, a.numeroDocumento, a.parentesco, a.celular]
    );
}

module.exports = { guardarFicha, actualizarContactoFicha, guardarAcudiente };
