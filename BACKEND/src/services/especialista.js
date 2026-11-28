/**
 * Servicio de Especialistas (spec 004-especialistas · HU-24 a HU-31).
 * Un especialista = USUARIO (rol ESPECIALISTA) + PERSONAL + ESPECIALISTA.
 *
 * Reglas:
 *  RN-07 Documento y correo únicos; un especialista inactivo no recibe citas;
 *        solo se elimina un especialista inactivo sin citas.
 *  FR-008 No se inactiva un especialista con citas pendientes.
 */

const db = require('../config/database');
const Especialista = require('../models/Especialista');
const Horario = require('../models/Horario');
const ErrorNegocio = require('../utils/ErrorNegocio');
const personalService = require('./personal');
const rolService = require('./rol.service');
const usuarioService = require('./usuario');
const { Validador, paginar } = require('../utils/validacion');

const SELECT_ESPECIALISTA = `
    SELECT e.*, p.id_usuario, p.tipo_documento, p.numero_documento, p.nombres, p.apellidos, p.cargo, p.telefono,
           u.email, u.estado
      FROM ESPECIALISTA e
      JOIN PERSONAL p ON p.id_personal = e.id_personal
      JOIN USUARIO u  ON u.id_usuario = p.id_usuario`;

class EspecialistaService {
    // ------------------------------------------------------------------ consultas

    /** Lista paginada; filtros: { q, estado, especialidad, page, limit } (FR-003, FR-004). */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.q) {
            condiciones.push('(p.nombres LIKE ? OR p.apellidos LIKE ? OR p.numero_documento LIKE ?)');
            parametros.push(...Array(3).fill(`%${filtros.q}%`));
        }
        if (filtros.estado) { condiciones.push('u.estado = ?'); parametros.push(String(filtros.estado).toUpperCase()); }
        if (filtros.especialidad) { condiciones.push('e.especialidad LIKE ?'); parametros.push(`%${filtros.especialidad}%`); }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(`SELECT COUNT(*) AS total FROM (${SELECT_ESPECIALISTA} ${where}) t`, parametros);
        const filas = await db.ejecutarConsulta(
            `${SELECT_ESPECIALISTA} ${where} ORDER BY p.apellidos, p.nombres LIMIT ? OFFSET ?`, [...parametros, limit, offset]);

        return { data: filas.map((f) => this.#aObjeto(f)), meta: { page, limit, total: Number(total) } };
    }

    async obtenerPorId(idEspecialista) {
        const filas = await db.ejecutarConsulta(`${SELECT_ESPECIALISTA} WHERE e.id_especialista = ?`, [idEspecialista]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', `No existe el especialista ${idEspecialista}`);
        }
        return this.#aObjeto(filas[0]);
    }

    /** Para "mi información" del especialista que inició sesión (FR-010). */
    async obtenerPorUsuario(idUsuario) {
        const filas = await db.ejecutarConsulta(`${SELECT_ESPECIALISTA} WHERE p.id_usuario = ?`, [idUsuario]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', 'El usuario no es un especialista');
        }
        return this.obtenerDetalle(filas[0].id_especialista);
    }

    /** Detalle con horario y próximas citas (FR-005). */
    async obtenerDetalle(idEspecialista) {
        const especialista = await this.obtenerPorId(idEspecialista);
        const horarios = await db.ejecutarConsulta(
            `SELECT * FROM HORARIO WHERE id_especialista = ?
              ORDER BY FIELD(dia_semana,'Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'), hora_inicio`,
            [idEspecialista]
        );
        const citas = await db.ejecutarConsulta(
            `SELECT c.id_cita, c.fecha_hora, c.motivo, c.estado_cita, CONCAT(pa.nombres, ' ', pa.apellidos) AS paciente
               FROM CITA c JOIN PACIENTE pa ON pa.id_paciente = c.id_paciente
              WHERE c.id_especialista = ? AND c.fecha_hora >= NOW() AND c.estado_cita = 'PROGRAMADA'
              ORDER BY c.fecha_hora LIMIT 10`,
            [idEspecialista]
        );
        return {
            ...especialista,
            horarios: horarios.map((h) => Horario.fromRow(h)),
            proximasCitas: citas.map((c) => ({
                idCita: c.id_cita, fechaHora: c.fecha_hora, motivo: c.motivo, estadoCita: c.estado_cita, paciente: c.paciente,
            })),
        };
    }

    // ------------------------------------------------------------------ escritura

    /**
     * Registra el especialista con su cuenta de rol ESPECIALISTA (HU-24).
     * datos: { email, password, tipoDocumento, numeroDocumento, nombres, apellidos, cargo, telefono,
     *          especialidad, registroMedico }
     */
    async crear(datos) {
        const idRol = await rolService.idPorNombre('ESPECIALISTA');
        const completos = { ...datos, idRol, cargo: datos.cargo || datos.especialidad };
        personalService.validarDatos(completos);
        this.#validarDatosProfesionales(completos);
        await this.#validarRegistroUnico(completos.registroMedico);

        const idEspecialista = await db.transaccion(async (tx) => {
            const idPersonal = await personalService.crear(completos, tx);
            const r = await tx.ejecutarConsulta(
                'INSERT INTO ESPECIALISTA (id_personal, especialidad, registro_medico) VALUES (?, ?, ?)',
                [idPersonal, completos.especialidad.trim(), completos.registroMedico.trim()]
            );
            return r.insertId;
        });
        return this.obtenerDetalle(idEspecialista);
    }

    /** Edita datos personales y profesionales (HU-28). */
    async actualizar(idEspecialista, datos) {
        const actual = await this.obtenerPorId(idEspecialista);
        const especialidad = datos.especialidad ?? actual.especialidad;
        const registroMedico = datos.registroMedico ?? actual.registroMedico;
        this.#validarDatosProfesionales({ especialidad, registroMedico });
        if (registroMedico !== actual.registroMedico) await this.#validarRegistroUnico(registroMedico, idEspecialista);

        await db.transaccion(async (tx) => {
            // personalService valida que esté activo y la unicidad de documento, celular y correo
            await personalService.actualizar(actual.idPersonal, { ...datos, idRol: undefined }, tx);
            await tx.ejecutarConsulta('UPDATE ESPECIALISTA SET especialidad = ?, registro_medico = ? WHERE id_especialista = ?',
                [especialidad.trim(), registroMedico.trim(), idEspecialista]);
        });
        return this.obtenerDetalle(idEspecialista);
    }

    /** Activa o inactiva (FR-007); no se inactiva con citas pendientes (FR-008). */
    async cambiarEstado(idEspecialista, estado) {
        const actual = await this.obtenerPorId(idEspecialista);
        if (String(estado).toUpperCase() === 'INACTIVO') {
            const pendientes = await this.#contarCitasPendientes(idEspecialista);
            if (pendientes > 0) {
                throw new ErrorNegocio(409, 'ESPECIALISTA_CON_CITAS',
                    `El especialista tiene ${pendientes} cita(s) pendiente(s); reasígnelas o cancélelas primero`);
            }
        }
        await usuarioService.cambiarEstado(actual.idUsuario, estado);
        return this.obtenerPorId(idEspecialista);
    }

    /** Elimina un especialista inactivo sin citas (HU-30, FR-009). */
    async eliminar(idEspecialista) {
        const actual = await this.obtenerPorId(idEspecialista);
        if (actual.estado !== 'INACTIVO') {
            throw new ErrorNegocio(409, 'ESPECIALISTA_ACTIVO', 'Solo se eliminan especialistas inactivos; primero inactívelo');
        }
        const [{ total }] = await db.ejecutarConsulta('SELECT COUNT(*) AS total FROM CITA WHERE id_especialista = ?', [idEspecialista]);
        if (Number(total) > 0) {
            throw new ErrorNegocio(409, 'ESPECIALISTA_CON_HISTORIA',
                'El especialista tiene citas registradas y no se puede eliminar; manténgalo inactivo');
        }
        // Al borrar el USUARIO se borran en cascada PERSONAL, ESPECIALISTA y sus HORARIOS
        await db.ejecutarConsulta('DELETE FROM USUARIO WHERE id_usuario = ?', [actual.idUsuario]);
        return true;
    }

    /** Lo usan citas y horarios: lanza error si no existe o está inactivo (RN-07). */
    async validarActivo(idEspecialista) {
        const especialista = await this.obtenerPorId(idEspecialista);
        if (especialista.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'El especialista está inactivo');
        }
        return especialista;
    }

    // ------------------------------------------------------------------ privados

    #validarDatosProfesionales(datos) {
        new Validador()
            .texto('especialidad', datos.especialidad, { max: 60 })
            .texto('registroMedico', datos.registroMedico, { max: 50 })
            .validar();
    }

    async #validarRegistroUnico(registro, idExcluir = 0) {
        const filas = await db.ejecutarConsulta(
            'SELECT 1 FROM ESPECIALISTA WHERE registro_medico = ? AND id_especialista <> ?', [String(registro).trim(), idExcluir]);
        if (filas.length) {
            throw new ErrorNegocio(409, 'REGISTRO_DUPLICADO', 'Ya existe un especialista con ese registro médico',
                { registroMedico: 'Ya registrado' });
        }
    }

    async #contarCitasPendientes(idEspecialista) {
        const [{ total }] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS total FROM CITA
              WHERE id_especialista = ? AND estado_cita IN ('PROGRAMADA','PENDIENTE_CONFIRMACION') AND fecha_hora >= NOW()`,
            [idEspecialista]
        );
        return Number(total);
    }

    #aObjeto(fila) {
        return {
            ...Especialista.fromRow(fila).toJSON(),
            idUsuario: fila.id_usuario,
            tipoDocumento: fila.tipo_documento,
            numeroDocumento: fila.numero_documento,
            nombres: fila.nombres,
            apellidos: fila.apellidos,
            cargo: fila.cargo,
            telefono: fila.telefono,
            email: fila.email,
            estado: fila.estado,
        };
    }
}

module.exports = new EspecialistaService();
