/**
 * Modelo HISTORIA_CLINICA y ANAMNESIS_REGISTRO (solo SQL). Spec 009-historia-clinica.
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 * No hay DELETE: la historia y la anamnesis registrada no se eliminan (RN-18, RNF-SAF-02).
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `h.id_historia, h.id_paciente, DATE_FORMAT(h.fecha_apertura, '%Y-%m-%d') AS fecha_apertura,
    h.antecedentes_medicos, h.antecedentes_odontologicos, h.alergias, h.medicamentos, h.habitos,
    h.id_especialista_apertura, h.created_at, h.updated_at,
    ue.nombre AS especialista_nombre, ue.apellido AS especialista_apellido`;

const DESDE = `FROM HISTORIA_CLINICA h
    JOIN ESPECIALISTA e ON e.id_especialista = h.id_especialista_apertura JOIN USUARIO ue ON ue.id_usuario = e.id_usuario`;

function aHistoria(f) {
    return {
        idHistoria: f.id_historia,
        idPaciente: f.id_paciente,
        fechaApertura: f.fecha_apertura,
        especialistaApertura: { idEspecialista: f.id_especialista_apertura, nombre: f.especialista_nombre, apellido: f.especialista_apellido },
        anamnesis: {
            antecedentesMedicos: f.antecedentes_medicos,
            antecedentesOdontologicos: f.antecedentes_odontologicos,
            alergias: f.alergias,
            medicamentos: f.medicamentos,
            habitos: f.habitos,
        },
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

async function buscarPorId(idHistoria, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE h.id_historia = ?`, [idHistoria]);
    return filas.length ? aHistoria(filas[0]) : null;
}

async function buscarPorPaciente(idPaciente, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE h.id_paciente = ?`, [idPaciente]);
    return filas.length ? aHistoria(filas[0]) : null;
}

/** Bloquea la historia (FOR UPDATE): serializa el odontograma y el avance de planes. */
async function bloquear(idHistoria, ejecutor) {
    await ejecutor.ejecutarConsulta('SELECT id_historia FROM HISTORIA_CLINICA WHERE id_historia = ? FOR UPDATE', [idHistoria]);
}

/** Inserta la historia con su anamnesis inicial. ER_DUP_ENTRY si el paciente ya tiene (UNIQUE). */
async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO HISTORIA_CLINICA (id_paciente, fecha_apertura, antecedentes_medicos, antecedentes_odontologicos, alergias,
                                       medicamentos, habitos, id_especialista_apertura)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.idPaciente, d.fechaApertura, d.antecedentesMedicos, d.antecedentesOdontologicos, d.alergias, d.medicamentos, d.habitos, d.idEspecialista]
    );
    return r.insertId;
}

/** Reemplaza la anamnesis vigente con bloqueo optimista. 0 = versión vieja. */
async function actualizarAnamnesis(idHistoria, d, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE HISTORIA_CLINICA
            SET antecedentes_medicos = ?, antecedentes_odontologicos = ?, alergias = ?, medicamentos = ?, habitos = ?,
                updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_historia = ? AND updated_at = ?`,
        [d.antecedentesMedicos, d.antecedentesOdontologicos, d.alergias, d.medicamentos, d.habitos, idHistoria, updatedAt]
    );
    return r.affectedRows;
}

/** Registro inmutable de cada apertura o actualización de la anamnesis (FR-003). */
async function registrarAnamnesis(idHistoria, d, idEspecialista, ejecutor = db) {
    await ejecutor.ejecutarConsulta(
        `INSERT INTO ANAMNESIS_REGISTRO (id_historia, antecedentes_medicos, antecedentes_odontologicos, alergias, medicamentos, habitos, id_especialista)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [idHistoria, d.antecedentesMedicos, d.antecedentesOdontologicos, d.alergias, d.medicamentos, d.habitos, idEspecialista]
    );
}

async function registrosAnamnesis(idHistoria, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT a.id_registro, a.antecedentes_medicos, a.antecedentes_odontologicos, a.alergias, a.medicamentos, a.habitos,
                a.id_especialista, a.created_at, u.nombre, u.apellido
           FROM ANAMNESIS_REGISTRO a JOIN ESPECIALISTA e ON e.id_especialista = a.id_especialista JOIN USUARIO u ON u.id_usuario = e.id_usuario
          WHERE a.id_historia = ? ORDER BY a.created_at, a.id_registro`,
        [idHistoria]
    );
    return filas.map((f) => ({
        idRegistro: f.id_registro,
        fechaHora: isoBogota(f.created_at),
        especialista: { idEspecialista: f.id_especialista, nombre: f.nombre, apellido: f.apellido },
        anamnesis: {
            antecedentesMedicos: f.antecedentes_medicos, antecedentesOdontologicos: f.antecedentes_odontologicos,
            alergias: f.alergias, medicamentos: f.medicamentos, habitos: f.habitos,
        },
    }));
}

/**
 * RN-17 (research R-03): el especialista es «tratante» del paciente si tiene o tuvo una cita con él,
 * abrió su historia o registró una evolución en ella.
 */
async function esTratante(idEspecialista, idPaciente, ejecutor = db) {
    const [{ tratante }] = await ejecutor.ejecutarConsulta(
        `SELECT (EXISTS (SELECT 1 FROM CITA WHERE id_especialista = ? AND id_paciente = ?)
              OR EXISTS (SELECT 1 FROM HISTORIA_CLINICA WHERE id_especialista_apertura = ? AND id_paciente = ?)
              OR EXISTS (SELECT 1 FROM EVOLUCION ev JOIN HISTORIA_CLINICA h ON h.id_historia = ev.id_historia
                          WHERE ev.id_especialista = ? AND h.id_paciente = ?)) AS tratante`,
        [idEspecialista, idPaciente, idEspecialista, idPaciente, idEspecialista, idPaciente]
    );
    return Boolean(Number(tratante));
}

/** Alergias registradas del paciente (puerto `alertas`, RNF-SAF-01). null si no tiene historia. */
async function alergiasDePaciente(idPaciente, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta('SELECT alergias FROM HISTORIA_CLINICA WHERE id_paciente = ?', [idPaciente]);
    return filas.length ? filas[0].alergias : null;
}

/** Hasta 5 historias con anotaciones del especialista (verificador de uso para la spec 004, HU-30). */
async function deEspecialista(idEspecialista, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT DISTINCT h.id_historia, h.id_paciente FROM HISTORIA_CLINICA h
          WHERE h.id_especialista_apertura = ?
             OR EXISTS (SELECT 1 FROM EVOLUCION ev WHERE ev.id_historia = h.id_historia AND ev.id_especialista = ?)
          ORDER BY h.id_historia LIMIT 5`,
        [idEspecialista, idEspecialista]
    );
    return filas.map((f) => ({ idHistoria: f.id_historia, idPaciente: f.id_paciente }));
}

/** Ids de los tratamientos (de la lista) que exigen consentimiento informado (RN-19). */
async function requierenConsentimiento(idsTratamiento, ejecutor = db) {
    const unicos = [...new Set(idsTratamiento)];
    if (!unicos.length) return [];
    const filas = await ejecutor.ejecutarConsulta(
        'SELECT id_tratamiento, nombre FROM TRATAMIENTO WHERE requiere_consentimiento = 1 AND id_tratamiento IN (?) ORDER BY id_tratamiento',
        [unicos]
    );
    return filas.map((f) => ({ idTratamiento: f.id_tratamiento, nombre: f.nombre }));
}

module.exports = {
    buscarPorId,
    buscarPorPaciente,
    bloquear,
    crear,
    actualizarAnamnesis,
    registrarAnamnesis,
    registrosAnamnesis,
    esTratante,
    alergiasDePaciente,
    deEspecialista,
    requierenConsentimiento,
};
