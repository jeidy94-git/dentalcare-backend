/**
 * Servicio de Novedades operativas (spec 005-horarios-novedades · HU-36 a HU-41).
 *
 * OJO: la tabla NOVEDAD_OPERATIVA actual solo tiene id_personal, tipo_novedad, descripcion
 * y fecha_registro. La spec pide fecha, hora de entrada/salida, estado y jornada mínima de 3 h
 * (RN-09); esas reglas no se pueden aplicar hasta que la tabla tenga esas columnas.
 */

const db = require('../config/database');
const NovedadOperativa = require('../models/NovedadOperativa');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar } = require('../utils/validacion');

const SELECT_NOVEDAD = `
    SELECT n.*, CONCAT(p.nombres, ' ', p.apellidos) AS nombre_personal, p.cargo
      FROM NOVEDAD_OPERATIVA n
      JOIN PERSONAL p ON p.id_personal = n.id_personal`;

class NovedadOperativaService {
    /** Lista paginada; filtros: { idPersonal, tipo, desde, hasta, q, page, limit } (FR-008, FR-011). */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.idPersonal) { condiciones.push('n.id_personal = ?'); parametros.push(filtros.idPersonal); }
        if (filtros.tipo) { condiciones.push('n.tipo_novedad = ?'); parametros.push(String(filtros.tipo).toUpperCase()); }
        if (filtros.desde) { condiciones.push('n.fecha_registro >= ?'); parametros.push(filtros.desde); }
        if (filtros.hasta) { condiciones.push('n.fecha_registro < DATE_ADD(?, INTERVAL 1 DAY)'); parametros.push(filtros.hasta); }
        if (filtros.q) {
            condiciones.push('(n.descripcion LIKE ? OR p.nombres LIKE ? OR p.apellidos LIKE ?)');
            parametros.push(...Array(3).fill(`%${filtros.q}%`));
        }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS total FROM NOVEDAD_OPERATIVA n JOIN PERSONAL p ON p.id_personal = n.id_personal ${where}`, parametros);
        const filas = await db.ejecutarConsulta(
            `${SELECT_NOVEDAD} ${where} ORDER BY n.fecha_registro DESC LIMIT ? OFFSET ?`, [...parametros, limit, offset]);

        return { data: filas.map((f) => this.#aObjeto(f)), meta: { page, limit, total: Number(total) } };
    }

    async obtenerPorId(idNovedad) {
        const filas = await db.ejecutarConsulta(`${SELECT_NOVEDAD} WHERE n.id_novedad = ?`, [idNovedad]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'NOVEDAD_NO_EXISTE', `No existe la novedad ${idNovedad}`);
        }
        return this.#aObjeto(filas[0]);
    }

    /** Registra una novedad (HU-36). datos: { idPersonal, tipoNovedad, descripcion } */
    async crear(datos) {
        this.#validar(datos);
        await this.#validarPersonal(datos.idPersonal);
        const r = await db.ejecutarConsulta(
            'INSERT INTO NOVEDAD_OPERATIVA (id_personal, tipo_novedad, descripcion) VALUES (?, ?, ?)',
            [datos.idPersonal, String(datos.tipoNovedad).trim().toUpperCase(), datos.descripcion.trim()]
        );
        return this.obtenerPorId(r.insertId);
    }

    /** Edita tipo y descripción (HU-39). */
    async actualizar(idNovedad, datos) {
        const actual = await this.obtenerPorId(idNovedad);
        const nuevos = {
            idPersonal: actual.idPersonal,
            tipoNovedad: datos.tipoNovedad ?? actual.tipoNovedad,
            descripcion: datos.descripcion ?? actual.descripcion,
        };
        this.#validar(nuevos);
        await db.ejecutarConsulta('UPDATE NOVEDAD_OPERATIVA SET tipo_novedad = ?, descripcion = ? WHERE id_novedad = ?',
            [String(nuevos.tipoNovedad).trim().toUpperCase(), nuevos.descripcion.trim(), idNovedad]);
        return this.obtenerPorId(idNovedad);
    }

    /** Elimina una novedad (HU-40). */
    async eliminar(idNovedad) {
        await this.obtenerPorId(idNovedad);
        await db.ejecutarConsulta('DELETE FROM NOVEDAD_OPERATIVA WHERE id_novedad = ?', [idNovedad]);
        return true;
    }

    // ------------------------------------------------------------------ privados

    #validar(datos) {
        new Validador()
            .entero('idPersonal', datos.idPersonal)
            .texto('tipoNovedad', datos.tipoNovedad, { max: 50 })
            .texto('descripcion', datos.descripcion, { max: 1000 })
            .validar();
    }

    async #validarPersonal(idPersonal) {
        const filas = await db.ejecutarConsulta(
            'SELECT u.estado FROM PERSONAL p JOIN USUARIO u ON u.id_usuario = p.id_usuario WHERE p.id_personal = ?', [idPersonal]);
        if (filas.length === 0) {
            throw new ErrorNegocio(422, 'PERSONAL_NO_EXISTE', 'El empleado no existe', { idPersonal: 'No existe' });
        }
        if (filas[0].estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'PERSONAL_INACTIVO', 'El empleado está inactivo');
        }
    }

    #aObjeto(fila) {
        return { ...NovedadOperativa.fromRow(fila).toJSON(), nombrePersonal: fila.nombre_personal, cargo: fila.cargo };
    }
}

module.exports = new NovedadOperativaService();
