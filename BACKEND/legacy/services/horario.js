/**
 * Servicio de Horarios (spec 005-horarios-novedades · HU-32 a HU-35).
 *
 * Reglas:
 *  RN-08 Las franjas de un mismo especialista y día no se superponen; una franja con citas
 *        futuras no se reduce ni se elimina si esas citas quedarían por fuera.
 *  HU-32 Hora de fin posterior a la de inicio, dentro de 06:00–21:00; especialista activo.
 */

const db = require('../config/database');
const Horario = require('../models/Horario');
const ErrorNegocio = require('../utils/ErrorNegocio');
const especialistaService = require('./especialista');
const { Validador, normalizar } = require('../utils/validacion');

// El índice coincide con el número de día que acepta la spec (1 = Lunes ... 7 = Domingo)
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const HORA_APERTURA = '06:00:00';
const HORA_CIERRE = '21:00:00';

class HorarioService {
    /** Lista las franjas; filtros: { idEspecialista, dia }. */
    async listar(filtros = {}) {
        const condiciones = [];
        const parametros = [];
        if (filtros.idEspecialista) { condiciones.push('h.id_especialista = ?'); parametros.push(filtros.idEspecialista); }
        if (filtros.dia) { condiciones.push('h.dia_semana = ?'); parametros.push(this.#leerDia(filtros.dia)); }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const filas = await db.ejecutarConsulta(
            `SELECT h.*, CONCAT(p.nombres, ' ', p.apellidos) AS nombre_especialista
               FROM HORARIO h
               JOIN ESPECIALISTA e ON e.id_especialista = h.id_especialista
               JOIN PERSONAL p     ON p.id_personal = e.id_personal
             ${where}
              ORDER BY nombre_especialista,
                       FIELD(h.dia_semana,'Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo'),
                       h.hora_inicio`,
            parametros
        );
        return filas.map((f) => ({ ...Horario.fromRow(f).toJSON(), nombreEspecialista: f.nombre_especialista }));
    }

    async obtenerPorId(idHorario) {
        const filas = await db.ejecutarConsulta('SELECT * FROM HORARIO WHERE id_horario = ?', [idHorario]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'HORARIO_NO_EXISTE', `No existe la franja ${idHorario}`);
        }
        return Horario.fromRow(filas[0]);
    }

    /** Registra una franja (HU-32). datos: { idEspecialista, diaSemana (1-7 o nombre), horaInicio, horaFin } */
    async crear(datos) {
        const franja = this.#validar(datos);
        await especialistaService.validarActivo(franja.idEspecialista);
        await this.#validarSuperposicion(franja);

        const r = await db.ejecutarConsulta(
            'INSERT INTO HORARIO (id_especialista, dia_semana, hora_inicio, hora_fin) VALUES (?, ?, ?, ?)',
            [franja.idEspecialista, franja.diaSemana, franja.horaInicio, franja.horaFin]
        );
        return this.obtenerPorId(r.insertId);
    }

    /** Edita una franja sin dejar citas futuras por fuera (HU-34, RN-08). */
    async actualizar(idHorario, datos) {
        const actual = await this.obtenerPorId(idHorario);
        const franja = this.#validar({
            idEspecialista: actual.idEspecialista, // la franja no cambia de especialista
            diaSemana: datos.diaSemana ?? actual.diaSemana,
            horaInicio: datos.horaInicio ?? actual.horaInicio,
            horaFin: datos.horaFin ?? actual.horaFin,
        });
        await this.#validarSuperposicion(franja, idHorario);
        await this.#validarCitasAfectadas(actual, franja);

        await db.ejecutarConsulta(
            'UPDATE HORARIO SET dia_semana = ?, hora_inicio = ?, hora_fin = ? WHERE id_horario = ?',
            [franja.diaSemana, franja.horaInicio, franja.horaFin, idHorario]
        );
        return this.obtenerPorId(idHorario);
    }

    /** Elimina una franja que no tenga citas futuras (FR-004). */
    async eliminar(idHorario) {
        const actual = await this.obtenerPorId(idHorario);
        await this.#validarCitasAfectadas(actual, null);
        await db.ejecutarConsulta('DELETE FROM HORARIO WHERE id_horario = ?', [idHorario]);
        return true;
    }

    // ------------------------------------------------------------------ privados

    #validar(datos) {
        const v = new Validador()
            .entero('idEspecialista', datos.idEspecialista)
            .hora('horaInicio', datos.horaInicio)
            .hora('horaFin', datos.horaFin);

        let diaSemana = null;
        try { diaSemana = this.#leerDia(datos.diaSemana); } catch { v.agregar('diaSemana', 'Use 1-7 o el nombre del día (Lunes...Domingo)'); }
        v.validar();

        const horaInicio = this.#hhmmss(datos.horaInicio);
        const horaFin = this.#hhmmss(datos.horaFin);
        if (horaFin <= horaInicio) v.agregar('horaFin', 'Debe ser posterior a la hora de inicio');
        if (horaInicio < HORA_APERTURA || horaFin > HORA_CIERRE) v.agregar('horaInicio', 'La franja debe estar entre 06:00 y 21:00');
        v.validar();

        return { idEspecialista: Number(datos.idEspecialista), diaSemana, horaInicio, horaFin };
    }

    /** Acepta 1-7 o el nombre (con o sin tilde) y devuelve el nombre como lo guarda la BD. */
    #leerDia(valor) {
        const n = Number(valor);
        if (Number.isInteger(n) && n >= 1 && n <= 7) return DIAS[n - 1];
        const encontrado = DIAS.find((d) => normalizar(d) === normalizar(valor));
        if (!encontrado) throw new Error('día inválido');
        return encontrado;
    }

    #hhmmss(hora) {
        const texto = String(hora).trim();
        return texto.length === 5 ? `${texto}:00` : texto;
    }

    async #validarSuperposicion(franja, idExcluir = 0) {
        const filas = await db.ejecutarConsulta(
            `SELECT hora_inicio, hora_fin FROM HORARIO
              WHERE id_especialista = ? AND dia_semana = ? AND id_horario <> ?
                AND hora_inicio < ? AND hora_fin > ?`,
            [franja.idEspecialista, franja.diaSemana, idExcluir, franja.horaFin, franja.horaInicio]
        );
        if (filas.length) {
            const otra = `${filas[0].hora_inicio.slice(0, 5)}-${filas[0].hora_fin.slice(0, 5)}`;
            throw new ErrorNegocio(409, 'FRANJA_SUPERPUESTA', `Se cruza con otra franja del mismo día (${otra})`);
        }
    }

    /**
     * Busca citas futuras PROGRAMADAS que hoy caen en la franja actual y que quedarían fuera
     * con la franja nueva (o con ninguna, si se elimina). Si hay, lanza 409 con la lista (RN-08).
     */
    async #validarCitasAfectadas(actual, nueva) {
        const citas = await db.ejecutarConsulta(
            `SELECT id_cita, fecha_hora, TIME(fecha_hora) AS hora FROM CITA
              WHERE id_especialista = ? AND estado_cita IN ('PROGRAMADA','PENDIENTE_CONFIRMACION') AND fecha_hora >= NOW()`,
            [actual.idEspecialista]
        );
        const diaActual = normalizar(actual.diaSemana);
        const nombresDia = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

        const afectadas = citas.filter((c) => {
            const dia = nombresDia[new Date(c.fecha_hora).getDay()];
            const enActual = dia === diaActual && c.hora >= actual.horaInicio && c.hora < actual.horaFin;
            if (!enActual) return false;
            if (!nueva) return true;
            const enNueva = dia === normalizar(nueva.diaSemana) && c.hora >= nueva.horaInicio && c.hora < nueva.horaFin;
            return !enNueva;
        });

        if (afectadas.length) {
            throw new ErrorNegocio(409, 'FRANJA_CON_CITAS',
                `Hay ${afectadas.length} cita(s) futura(s) en esta franja; reasígnelas antes de modificarla`,
                { citas: afectadas.map((c) => ({ idCita: c.id_cita, fechaHora: c.fecha_hora })) });
        }
    }
}

module.exports = new HorarioService();
