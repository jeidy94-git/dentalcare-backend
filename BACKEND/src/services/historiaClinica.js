/**
 * Servicio de Historia clínica (spec 009-historia-clinica · HU-71 a HU-77).
 *
 * Reglas:
 *  FR-001 Una única historia clínica por paciente.
 *  RN-17 Solo el especialista tratante y el Administrador acceden a la historia completa;
 *        cada acceso queda en la bitácora (LOG_AUDITORIA).
 *  RN-18 Las evoluciones y el odontograma nunca se editan ni se eliminan (ver consulta.js y odontograma.js).
 *  La historia clínica no se elimina (no hay método eliminar).
 */

const db = require('../config/database');
const HistoriaClinica = require('../models/HistoriaClinica');
const ErrorNegocio = require('../utils/ErrorNegocio');
const pacienteService = require('./paciente');
const consultaService = require('./consulta');
const odontogramaService = require('./odontograma');
const logAuditoria = require('./logAuditoria');
const { Validador, limpio } = require('../utils/validacion');

class HistoriaClinicaService {
    /**
     * ¿Puede este usuario ver la historia del paciente? (RN-17)
     * Administrador: siempre. Especialista: solo si ha tenido citas con el paciente.
     */
    async puedeAcceder(idUsuario, nombreRol, idPaciente) {
        if (nombreRol === 'ADMINISTRADOR') return true;
        if (nombreRol !== 'ESPECIALISTA') return false;
        const filas = await db.ejecutarConsulta(
            `SELECT 1 FROM CITA c
               JOIN ESPECIALISTA e ON e.id_especialista = c.id_especialista
               JOIN PERSONAL p     ON p.id_personal = e.id_personal
              WHERE p.id_usuario = ? AND c.id_paciente = ? LIMIT 1`,
            [idUsuario, idPaciente]
        );
        return filas.length > 0;
    }

    /** Solo la cabecera (antecedentes, alergias, observaciones); deja registro del acceso. */
    async obtenerPorPaciente(idPaciente, idUsuario) {
        const historia = await this.#buscarPorPaciente(idPaciente);
        await logAuditoria.registrar(idUsuario, 'VER_HISTORIA_CLINICA', 'HISTORIA_CLINICA',
            `Consulta de la historia ${historia.idHistoria} del paciente ${idPaciente}`);
        return historia;
    }

    /** Historia completa: cabecera, paciente, evoluciones y odontograma vigente (FR-012). */
    async obtenerCompleta(idPaciente, idUsuario) {
        const paciente = await pacienteService.obtenerPorId(idPaciente);
        const historia = await this.#buscarPorPaciente(idPaciente);
        const evoluciones = await consultaService.listarPorPaciente(idPaciente);
        const odontograma = await odontogramaService.estadoVigente(historia.idHistoria);

        await logAuditoria.registrar(idUsuario, 'VER_HISTORIA_CLINICA', 'HISTORIA_CLINICA',
            `Consulta completa de la historia ${historia.idHistoria} del paciente ${idPaciente}`);

        return {
            ...historia.toJSON(),
            paciente,
            alertas: { alergias: historia.alergias, antecedentesMedicos: historia.antecedentesMedicos },
            evoluciones,
            odontograma,
        };
    }

    /** Abre la historia del paciente (HU-71). datos: { antecedentesMedicos, alergias, observaciones } */
    async abrir(idPaciente, datos, idUsuario) {
        await pacienteService.obtenerPorId(idPaciente);
        this.#validar(datos);

        const existe = await db.ejecutarConsulta('SELECT id_historia FROM HISTORIA_CLINICA WHERE id_paciente = ?', [idPaciente]);
        if (existe.length) {
            throw new ErrorNegocio(409, 'HISTORIA_EXISTENTE', 'El paciente ya tiene una historia clínica abierta',
                { idHistoria: existe[0].id_historia });
        }

        const r = await db.ejecutarConsulta(
            'INSERT INTO HISTORIA_CLINICA (id_paciente, antecedentes_medicos, alergias, observaciones) VALUES (?, ?, ?, ?)',
            [idPaciente, limpio(datos.antecedentesMedicos), limpio(datos.alergias), limpio(datos.observaciones)]
        );
        await logAuditoria.registrar(idUsuario, 'INSERT', 'HISTORIA_CLINICA', `Apertura de la historia ${r.insertId} del paciente ${idPaciente}`);
        return this.#buscarPorPaciente(idPaciente);
    }

    /**
     * Actualiza la anamnesis (FR-003). Queda en la bitácora quién la cambió, cuándo y qué campos.
     */
    async actualizarAnamnesis(idPaciente, datos, idUsuario) {
        const actual = await this.#buscarPorPaciente(idPaciente);
        const nuevos = {
            antecedentesMedicos: datos.antecedentesMedicos !== undefined ? datos.antecedentesMedicos : actual.antecedentesMedicos,
            alergias: datos.alergias !== undefined ? datos.alergias : actual.alergias,
            observaciones: datos.observaciones !== undefined ? datos.observaciones : actual.observaciones,
        };
        this.#validar(nuevos);

        const cambiados = Object.keys(nuevos).filter((k) => (limpio(nuevos[k]) ?? null) !== (actual[k] ?? null));
        if (cambiados.length === 0) return actual;

        await db.ejecutarConsulta(
            'UPDATE HISTORIA_CLINICA SET antecedentes_medicos = ?, alergias = ?, observaciones = ? WHERE id_historia = ?',
            [limpio(nuevos.antecedentesMedicos), limpio(nuevos.alergias), limpio(nuevos.observaciones), actual.idHistoria]
        );
        await logAuditoria.registrar(idUsuario, 'UPDATE', 'HISTORIA_CLINICA',
            `Actualización de anamnesis de la historia ${actual.idHistoria}: ${cambiados.join(', ')}`);
        return this.#buscarPorPaciente(idPaciente);
    }

    // ------------------------------------------------------------------ privados

    async #buscarPorPaciente(idPaciente) {
        const filas = await db.ejecutarConsulta('SELECT * FROM HISTORIA_CLINICA WHERE id_paciente = ?', [idPaciente]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'HISTORIA_NO_EXISTE', `El paciente ${idPaciente} no tiene historia clínica`);
        }
        return HistoriaClinica.fromRow(filas[0]);
    }

    #validar(datos) {
        new Validador()
            .texto('antecedentesMedicos', datos.antecedentesMedicos, { obligatorio: false, max: 5000 })
            .texto('alergias', datos.alergias, { obligatorio: false, max: 2000 })
            .texto('observaciones', datos.observaciones, { obligatorio: false, max: 5000 })
            .validar();
    }
}

module.exports = new HistoriaClinicaService();
