/**
 * Servicio de Citas (spec 008-citas).
 * Aquí van las reglas de negocio y el SQL de la tabla CITA.
 * El controlador (cuando exista) solo llama a estos métodos y responde.
 *
 * Estados reales de la base de datos: PROGRAMADA, COMPLETADA, CANCELADA
 * (equivalen a pendiente, realizada y cancelada de la spec).
 */

const db = require('../config/database');
const Cita = require('../models/Cita');
const ErrorNegocio = require('../utils/ErrorNegocio');

const ESTADOS = {
    PROGRAMADA: 'PROGRAMADA',
    COMPLETADA: 'COMPLETADA',
    CANCELADA: 'CANCELADA',
};

const DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const HORAS_MINIMAS_PARA_EDITAR = 48; // RN-15: no se edita a menos de 2 días

// SELECT base con los nombres de paciente, especialista y servicio para la agenda
const SELECT_CITA = `
    SELECT c.*,
           CONCAT(pa.nombres, ' ', pa.apellidos) AS nombre_paciente,
           CONCAT(pe.nombres, ' ', pe.apellidos) AS nombre_especialista,
           s.nombre_servicio
      FROM CITA c
      JOIN PACIENTE pa     ON pa.id_paciente = c.id_paciente
      JOIN ESPECIALISTA e  ON e.id_especialista = c.id_especialista
      JOIN PERSONAL pe     ON pe.id_personal = e.id_personal
      JOIN SERVICIO s      ON s.id_servicio = c.id_servicio`;

class CitaService {
    // =====================================================================
    // Consultas
    // =====================================================================

    /**
     * Lista paginada de citas con filtros (HU-57 agenda, HU-59 búsqueda).
     * filtros: { page, limit, estado, idPaciente, idEspecialista, desde, hasta, q }
     */
    async listar(filtros = {}) {
        const page = Math.max(1, parseInt(filtros.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(filtros.limit, 10) || 10));

        const condiciones = [];
        const parametros = [];

        if (filtros.estado) {
            condiciones.push('c.estado_cita = ?');
            parametros.push(String(filtros.estado).toUpperCase());
        }
        if (filtros.idPaciente) {
            condiciones.push('c.id_paciente = ?');
            parametros.push(filtros.idPaciente);
        }
        if (filtros.idEspecialista) {
            condiciones.push('c.id_especialista = ?');
            parametros.push(filtros.idEspecialista);
        }
        if (filtros.desde) {
            condiciones.push('c.fecha_hora >= ?');
            parametros.push(filtros.desde);
        }
        if (filtros.hasta) {
            condiciones.push('c.fecha_hora < DATE_ADD(?, INTERVAL 1 DAY)');
            parametros.push(filtros.hasta);
        }
        if (filtros.q) {
            condiciones.push(`(CONCAT(pa.nombres, ' ', pa.apellidos) LIKE ?
                           OR CONCAT(pe.nombres, ' ', pe.apellidos) LIKE ?
                           OR c.motivo LIKE ?)`);
            const texto = `%${filtros.q}%`;
            parametros.push(texto, texto, texto);
        }

        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS total
               FROM CITA c
               JOIN PACIENTE pa     ON pa.id_paciente = c.id_paciente
               JOIN ESPECIALISTA e  ON e.id_especialista = c.id_especialista
               JOIN PERSONAL pe     ON pe.id_personal = e.id_personal
             ${where}`,
            parametros
        );

        const filas = await db.ejecutarConsulta(
            `${SELECT_CITA} ${where} ORDER BY c.fecha_hora ASC LIMIT ? OFFSET ?`,
            [...parametros, limit, (page - 1) * limit]
        );

        return {
            data: filas.map((fila) => this.#aObjetoAgenda(fila)),
            meta: { page, limit, total: Number(total) },
        };
    }

    /** Devuelve la cita como objeto Cita, o lanza 404 si no existe (HU-58). */
    async obtenerPorId(idCita) {
        const filas = await db.ejecutarConsulta('SELECT * FROM CITA WHERE id_cita = ?', [idCita]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'CITA_NO_EXISTE', `No existe la cita ${idCita}`);
        }
        return Cita.fromRow(filas[0]);
    }

    /** Detalle con nombres de paciente, especialista y servicio. */
    async obtenerDetalle(idCita) {
        const filas = await db.ejecutarConsulta(`${SELECT_CITA} WHERE c.id_cita = ?`, [idCita]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'CITA_NO_EXISTE', `No existe la cita ${idCita}`);
        }
        return this.#aObjetoAgenda(filas[0]);
    }

    // =====================================================================
    // Registro, edición, estado y eliminación
    // =====================================================================

    /**
     * Registra una cita (HU-56).
     * datos: { idPaciente, idEspecialista, idServicio, fechaHora: 'YYYY-MM-DD HH:MM', motivo }
     */
    async crear(datos) {
        this.#validarCampos(datos);
        const fecha = this.#leerFechaHora(datos.fechaHora);

        if (fecha.date <= new Date()) {
            throw new ErrorNegocio(422, 'FECHA_PASADA', 'La cita debe ser en una fecha y hora futura',
                { fechaHora: 'Debe ser posterior a la fecha actual' });
        }

        await this.#validarPaciente(datos.idPaciente);
        await this.#validarEspecialista(datos.idEspecialista);
        await this.#validarServicio(datos.idServicio);
        await this.#validarHorario(datos.idEspecialista, fecha);
        await this.#validarCruces(datos.idEspecialista, datos.idPaciente, fecha.sql);

        const resultado = await db.ejecutarConsulta(
            `INSERT INTO CITA (id_paciente, id_especialista, id_servicio, fecha_hora, motivo, estado_cita)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [datos.idPaciente, datos.idEspecialista, datos.idServicio, fecha.sql,
                datos.motivo.trim(), ESTADOS.PROGRAMADA]
        );

        return this.obtenerPorId(resultado.insertId);
    }

    /**
     * Edita una cita PROGRAMADA a más de 2 días (HU-60, RN-15).
     * Se pueden enviar solo los campos que cambian.
     */
    async actualizar(idCita, datos) {
        const actual = await this.obtenerPorId(idCita);

        if (actual.estadoCita !== ESTADOS.PROGRAMADA) {
            throw new ErrorNegocio(409, 'CITA_NO_EDITABLE',
                `No se puede editar una cita ${actual.estadoCita.toLowerCase()}`);
        }
        if (this.#horasHasta(actual.fechaHora) < HORAS_MINIMAS_PARA_EDITAR) {
            throw new ErrorNegocio(409, 'CITA_MUY_CERCANA',
                'Faltan menos de 2 días para la cita: no se puede editar, solo cancelar');
        }

        const nuevos = {
            idPaciente: actual.idPaciente, // el paciente de una cita no se cambia
            idEspecialista: datos.idEspecialista ?? actual.idEspecialista,
            idServicio: datos.idServicio ?? actual.idServicio,
            fechaHora: datos.fechaHora ?? this.#formatearFecha(actual.fechaHora),
            motivo: datos.motivo ?? actual.motivo,
        };
        this.#validarCampos(nuevos);
        const fecha = this.#leerFechaHora(nuevos.fechaHora);

        if (fecha.date <= new Date()) {
            throw new ErrorNegocio(422, 'FECHA_PASADA', 'La cita debe ser en una fecha y hora futura',
                { fechaHora: 'Debe ser posterior a la fecha actual' });
        }

        await this.#validarEspecialista(nuevos.idEspecialista);
        await this.#validarServicio(nuevos.idServicio);
        await this.#validarHorario(nuevos.idEspecialista, fecha);
        await this.#validarCruces(nuevos.idEspecialista, nuevos.idPaciente, fecha.sql, idCita);

        await db.ejecutarConsulta(
            `UPDATE CITA
                SET id_especialista = ?, id_servicio = ?, fecha_hora = ?, motivo = ?
              WHERE id_cita = ?`,
            [nuevos.idEspecialista, nuevos.idServicio, fecha.sql, String(nuevos.motivo).trim(), idCita]
        );

        return this.obtenerPorId(idCita);
    }

    /**
     * Cambia el estado de una cita PROGRAMADA a COMPLETADA o CANCELADA (HU-62).
     * Al cancelar se pide el motivo y se guarda en mensaje_alerta.
     */
    async cambiarEstado(idCita, nuevoEstado, motivoCancelacion = null) {
        const estado = String(nuevoEstado || '').toUpperCase();
        if (![ESTADOS.COMPLETADA, ESTADOS.CANCELADA].includes(estado)) {
            throw new ErrorNegocio(422, 'ESTADO_INVALIDO', 'El estado debe ser COMPLETADA o CANCELADA',
                { estado: 'Valores permitidos: COMPLETADA, CANCELADA' });
        }
        if (estado === ESTADOS.CANCELADA && !String(motivoCancelacion || '').trim()) {
            throw new ErrorNegocio(422, 'MOTIVO_REQUERIDO', 'Para cancelar la cita debe indicar el motivo',
                { motivoCancelacion: 'Obligatorio al cancelar' });
        }

        const actual = await this.obtenerPorId(idCita);
        if (actual.estadoCita !== ESTADOS.PROGRAMADA) {
            throw new ErrorNegocio(409, 'ESTADO_NO_MODIFICABLE',
                `La cita ya está ${actual.estadoCita.toLowerCase()} y no puede cambiar de estado`);
        }

        await db.ejecutarConsulta(
            'UPDATE CITA SET estado_cita = ?, mensaje_alerta = ? WHERE id_cita = ?',
            [estado, estado === ESTADOS.CANCELADA ? motivoCancelacion.trim() : actual.mensajeAlerta, idCita]
        );

        return this.obtenerPorId(idCita);
    }

    /** Elimina físicamente solo citas CANCELADAS registradas por error (HU-61). */
    async eliminar(idCita) {
        const actual = await this.obtenerPorId(idCita);

        if (actual.estadoCita === ESTADOS.PROGRAMADA) {
            throw new ErrorNegocio(409, 'CITA_PENDIENTE',
                'No se puede eliminar una cita programada; primero cancélela');
        }
        if (actual.estadoCita !== ESTADOS.CANCELADA) {
            throw new ErrorNegocio(409, 'CITA_NO_ELIMINABLE',
                `No se puede eliminar una cita ${actual.estadoCita.toLowerCase()}`);
        }

        const consultas = await db.ejecutarConsulta('SELECT 1 FROM CONSULTA WHERE id_cita = ? LIMIT 1', [idCita]);
        if (consultas.length > 0) {
            throw new ErrorNegocio(409, 'CITA_CON_CONSULTA', 'La cita tiene una consulta registrada y no se puede eliminar');
        }

        await db.ejecutarConsulta('DELETE FROM CITA WHERE id_cita = ?', [idCita]);
        return true;
    }

    // =====================================================================
    // Validaciones (métodos privados)
    // =====================================================================

    #validarCampos(datos) {
        const errores = {};
        const esId = (v) => Number.isInteger(Number(v)) && Number(v) > 0;

        if (!esId(datos.idPaciente)) errores.idPaciente = 'Obligatorio';
        if (!esId(datos.idEspecialista)) errores.idEspecialista = 'Obligatorio';
        if (!esId(datos.idServicio)) errores.idServicio = 'Seleccione un servicio';
        if (!datos.fechaHora) errores.fechaHora = 'Obligatoria';

        const motivo = String(datos.motivo ?? '').trim();
        if (!motivo) errores.motivo = 'Obligatorio';
        else if (motivo.length > 255) errores.motivo = 'Máximo 255 caracteres';

        if (Object.keys(errores).length > 0) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', errores);
        }
    }

    /** Convierte 'YYYY-MM-DD HH:MM' (o con T) en las partes que necesitan las validaciones. */
    #leerFechaHora(texto) {
        const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::\d{2})?$/.exec(String(texto).trim());
        if (!m) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Formato de fecha inválido',
                { fechaHora: 'Use el formato YYYY-MM-DD HH:MM' });
        }
        const [, a, mes, d, h, min] = m;
        const date = new Date(Number(a), Number(mes) - 1, Number(d), Number(h), Number(min));
        if (date.getMonth() !== Number(mes) - 1 || date.getDate() !== Number(d)) {
            throw new ErrorNegocio(422, 'VALIDACION', 'La fecha no existe', { fechaHora: 'Fecha inválida' });
        }
        return {
            date,
            sql: `${a}-${mes}-${d} ${h}:${min}:00`,
            hora: `${h}:${min}:00`,
            dia: DIAS[date.getDay()],
        };
    }

    async #validarPaciente(idPaciente) {
        const filas = await db.ejecutarConsulta(
            `SELECT p.id_paciente, u.estado
               FROM PACIENTE p
               LEFT JOIN USUARIO u ON u.id_usuario = p.id_usuario
              WHERE p.id_paciente = ?`,
            [idPaciente]
        );
        if (filas.length === 0) {
            throw new ErrorNegocio(422, 'PACIENTE_NO_EXISTE', 'El paciente no existe', { idPaciente: 'No existe' });
        }
        if (filas[0].estado && filas[0].estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'PACIENTE_INACTIVO', 'El paciente está inactivo');
        }
    }

    async #validarEspecialista(idEspecialista) {
        const filas = await db.ejecutarConsulta(
            `SELECT e.id_especialista, u.estado
               FROM ESPECIALISTA e
               JOIN PERSONAL p ON p.id_personal = e.id_personal
               JOIN USUARIO u  ON u.id_usuario = p.id_usuario
              WHERE e.id_especialista = ?`,
            [idEspecialista]
        );
        if (filas.length === 0) {
            throw new ErrorNegocio(422, 'ESPECIALISTA_NO_EXISTE', 'El especialista no existe',
                { idEspecialista: 'No existe' });
        }
        if (filas[0].estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'El especialista está inactivo');
        }
    }

    async #validarServicio(idServicio) {
        const filas = await db.ejecutarConsulta('SELECT estado FROM SERVICIO WHERE id_servicio = ?', [idServicio]);
        if (filas.length === 0) {
            throw new ErrorNegocio(422, 'SERVICIO_NO_EXISTE', 'El servicio no existe', { idServicio: 'No existe' });
        }
        if (filas[0].estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'SERVICIO_INACTIVO', 'El servicio está inactivo');
        }
    }

    /** La hora debe caer dentro de una franja del HORARIO del especialista ese día (RN-14). */
    async #validarHorario(idEspecialista, fecha) {
        const franjas = await db.ejecutarConsulta(
            'SELECT dia_semana, hora_inicio, hora_fin FROM HORARIO WHERE id_especialista = ?',
            [idEspecialista]
        );
        const delDia = franjas.filter((f) => this.#normalizar(f.dia_semana) === fecha.dia);
        const dentro = delDia.some((f) => fecha.hora >= f.hora_inicio && fecha.hora < f.hora_fin);

        if (!dentro) {
            const disponible = delDia.length
                ? delDia.map((f) => `${f.hora_inicio.slice(0, 5)}-${f.hora_fin.slice(0, 5)}`).join(', ')
                : 'el especialista no atiende ese día';
            throw new ErrorNegocio(409, 'FUERA_DE_HORARIO',
                `La hora está fuera del horario del especialista (${disponible})`,
                { horario: delDia });
        }
    }

    /** Ni el especialista ni el paciente pueden tener otra cita activa a la misma hora (RN-14). */
    async #validarCruces(idEspecialista, idPaciente, fechaSql, idCitaExcluir = 0) {
        const filas = await db.ejecutarConsulta(
            `SELECT id_cita, id_especialista, id_paciente
               FROM CITA
              WHERE fecha_hora = ?
                AND estado_cita <> ?
                AND id_cita <> ?
                AND (id_especialista = ? OR id_paciente = ?)`,
            [fechaSql, ESTADOS.CANCELADA, idCitaExcluir, idEspecialista, idPaciente]
        );
        if (filas.some((f) => f.id_especialista === Number(idEspecialista))) {
            throw new ErrorNegocio(409, 'CRUCE_ESPECIALISTA', 'El especialista ya tiene una cita a esa hora');
        }
        if (filas.some((f) => f.id_paciente === Number(idPaciente))) {
            throw new ErrorNegocio(409, 'CRUCE_PACIENTE', 'El paciente ya tiene una cita a esa hora');
        }
    }

    // =====================================================================
    // Utilidades
    // =====================================================================

    #horasHasta(fecha) {
        return (new Date(fecha).getTime() - Date.now()) / 3_600_000;
    }

    #formatearFecha(fecha) {
        const d = new Date(fecha);
        const dos = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}`;
    }

    #normalizar(texto) {
        return String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    }

    #aObjetoAgenda(fila) {
        return {
            ...Cita.fromRow(fila).toJSON(),
            nombrePaciente: fila.nombre_paciente,
            nombreEspecialista: fila.nombre_especialista,
            nombreServicio: fila.nombre_servicio,
        };
    }
}

module.exports = new CitaService();
module.exports.ESTADOS = ESTADOS;
