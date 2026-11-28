/**
 * Servicio de Consultas / Evoluciones (spec 009-historia-clinica · HU-73).
 * Cada consulta se registra sobre una cita, con los servicios realizados (CONSULTA_SERVICIO).
 *
 * Reglas:
 *  FR-004 La evolución se asocia a una cita, con fecha y hora del servidor.
 *  FR-005 / RN-18 Las evoluciones no se modifican ni se eliminan (no hay métodos para eso).
 *  FR-006 Al registrar la evolución, la cita queda COMPLETADA.
 *  Una cita tiene como máximo una consulta (UNIQUE id_cita); una cita cancelada no se atiende.
 */

const db = require('../config/database');
const Consulta = require('../models/Consulta');
const ConsultaServicio = require('../models/ConsultaServicio');
const ErrorNegocio = require('../utils/ErrorNegocio');
const logAuditoria = require('./logAuditoria');
const { Validador, limpio } = require('../utils/validacion');

class ConsultaService {
    async obtenerPorId(idConsulta) {
        const filas = await db.ejecutarConsulta('SELECT * FROM CONSULTA WHERE id_consulta = ?', [idConsulta]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'CONSULTA_NO_EXISTE', `No existe la consulta ${idConsulta}`);
        }
        return this.#conServicios(filas[0]);
    }

    async obtenerPorCita(idCita) {
        const filas = await db.ejecutarConsulta('SELECT * FROM CONSULTA WHERE id_cita = ?', [idCita]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'CONSULTA_NO_EXISTE', `La cita ${idCita} no tiene consulta registrada`);
        }
        return this.#conServicios(filas[0]);
    }

    /** Evoluciones del paciente en orden cronológico, con especialista y servicios (FR-012). */
    async listarPorPaciente(idPaciente) {
        const filas = await db.ejecutarConsulta(
            `SELECT co.*, c.fecha_hora, CONCAT(pe.nombres, ' ', pe.apellidos) AS especialista
               FROM CONSULTA co
               JOIN CITA c         ON c.id_cita = co.id_cita
               JOIN ESPECIALISTA e ON e.id_especialista = c.id_especialista
               JOIN PERSONAL pe    ON pe.id_personal = e.id_personal
              WHERE c.id_paciente = ?
              ORDER BY co.fecha_consulta ASC`,
            [idPaciente]
        );
        const resultado = [];
        for (const fila of filas) {
            resultado.push({ ...(await this.#conServicios(fila)), fechaCita: fila.fecha_hora, especialista: fila.especialista });
        }
        return resultado;
    }

    /**
     * Registra la evolución de una cita (HU-73) en una transacción.
     * datos: { idCita, motivoConsulta, diagnostico, procedimientoRealizado, prescripcionMedica,
     *          servicios: [{ idServicio, cantidad, observaciones }] }
     */
    async registrar(datos, idUsuario) {
        new Validador()
            .entero('idCita', datos.idCita)
            .texto('motivoConsulta', datos.motivoConsulta, { max: 255 })
            .texto('diagnostico', datos.diagnostico, { max: 5000 })
            .texto('procedimientoRealizado', datos.procedimientoRealizado, { max: 5000 })
            .texto('prescripcionMedica', datos.prescripcionMedica, { obligatorio: false, max: 5000 })
            .validar();
        const servicios = await this.#validarServicios(datos.servicios);

        const idConsulta = await db.transaccion(async (tx) => {
            // FOR UPDATE bloquea la cita para que no se registren dos consultas a la vez
            const citas = await tx.ejecutarConsulta('SELECT estado_cita FROM CITA WHERE id_cita = ? FOR UPDATE', [datos.idCita]);
            if (citas.length === 0) {
                throw new ErrorNegocio(404, 'CITA_NO_EXISTE', `No existe la cita ${datos.idCita}`);
            }
            if (citas[0].estado_cita === 'CANCELADA') {
                throw new ErrorNegocio(409, 'CITA_CANCELADA', 'No se puede registrar la consulta de una cita cancelada');
            }
            const existe = await tx.ejecutarConsulta('SELECT 1 FROM CONSULTA WHERE id_cita = ?', [datos.idCita]);
            if (existe.length) {
                throw new ErrorNegocio(409, 'CONSULTA_EXISTENTE',
                    'La cita ya tiene una consulta registrada; las evoluciones no se modifican');
            }

            const r = await tx.ejecutarConsulta(
                `INSERT INTO CONSULTA (id_cita, motivo_consulta, diagnostico, procedimiento_realizado, prescripcion_medica)
                 VALUES (?, ?, ?, ?, ?)`,
                [datos.idCita, datos.motivoConsulta.trim(), datos.diagnostico.trim(), datos.procedimientoRealizado.trim(),
                    limpio(datos.prescripcionMedica)]
            );
            for (const s of servicios) {
                await tx.ejecutarConsulta(
                    'INSERT INTO CONSULTA_SERVICIO (id_consulta, id_servicio, cantidad, observaciones) VALUES (?, ?, ?, ?)',
                    [r.insertId, s.idServicio, s.cantidad, s.observaciones]
                );
            }
            await tx.ejecutarConsulta("UPDATE CITA SET estado_cita = 'COMPLETADA' WHERE id_cita = ?", [datos.idCita]);
            return r.insertId;
        });

        await logAuditoria.registrar(idUsuario, 'INSERT', 'CONSULTA', `Evolución ${idConsulta} de la cita ${datos.idCita}`);
        return this.obtenerPorId(idConsulta);
    }

    // ------------------------------------------------------------------ privados

    /** Servicios opcionales: activos, sin repetir y con cantidad >= 1. */
    async #validarServicios(lista) {
        if (lista === undefined || lista === null) return [];
        if (!Array.isArray(lista)) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { servicios: 'Debe ser una lista' });
        }
        const vistos = new Set();
        const resultado = [];
        for (const [i, s] of lista.entries()) {
            new Validador()
                .entero(`servicios[${i}].idServicio`, s.idServicio)
                .entero(`servicios[${i}].cantidad`, s.cantidad ?? 1, { min: 1, max: 100 })
                .texto(`servicios[${i}].observaciones`, s.observaciones, { obligatorio: false, max: 1000 })
                .validar();
            const id = Number(s.idServicio);
            if (vistos.has(id)) {
                throw new ErrorNegocio(422, 'SERVICIO_REPETIDO', 'Un servicio no puede repetirse en la consulta',
                    { [`servicios[${i}].idServicio`]: 'Repetido' });
            }
            vistos.add(id);
            const filas = await db.ejecutarConsulta('SELECT nombre_servicio, estado FROM SERVICIO WHERE id_servicio = ?', [id]);
            if (filas.length === 0) {
                throw new ErrorNegocio(422, 'SERVICIO_NO_EXISTE', `No existe el servicio ${id}`);
            }
            if (filas[0].estado !== 'ACTIVO') {
                throw new ErrorNegocio(409, 'SERVICIO_INACTIVO', `El servicio "${filas[0].nombre_servicio}" está inactivo`);
            }
            resultado.push({ idServicio: id, cantidad: Number(s.cantidad ?? 1), observaciones: limpio(s.observaciones) });
        }
        return resultado;
    }

    async #conServicios(fila) {
        const servicios = await db.ejecutarConsulta(
            `SELECT cs.*, s.nombre_servicio, s.precio_base
               FROM CONSULTA_SERVICIO cs JOIN SERVICIO s ON s.id_servicio = cs.id_servicio
              WHERE cs.id_consulta = ?`,
            [fila.id_consulta]
        );
        return {
            ...Consulta.fromRow(fila).toJSON(),
            servicios: servicios.map((s) => ({
                ...ConsultaServicio.fromRow(s).toJSON(),
                nombreServicio: s.nombre_servicio,
                precioBase: Number(s.precio_base),
            })),
        };
    }
}

module.exports = new ConsultaService();
