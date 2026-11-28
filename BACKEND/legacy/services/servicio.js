/**
 * Servicio de Servicios / Tratamientos (spec 007-tratamientos · HU-50 a HU-55).
 *
 * Reglas:
 *  RN-12 Precio mínimo $ 1.000; nombre único; solo los activos se agendan o cobran.
 *  RN-13 Un tratamiento usado en citas, consultas o cobros no se elimina: se inactiva.
 *
 * OJO: la tabla SERVICIO no tiene "duracion_min" (HU-50 pide 15–240 minutos).
 */

const db = require('../config/database');
const Servicio = require('../models/Servicio');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');

const PRECIO_MINIMO = 1000;
const ESTADOS = ['ACTIVO', 'INACTIVO'];

class ServicioService {
    /** Lista paginada; filtros: { q, estado, precioMin, precioMax, page, limit } (FR-006, FR-007). */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.q) {
            condiciones.push('(nombre_servicio LIKE ? OR codigo_servicio LIKE ?)');
            parametros.push(`%${filtros.q}%`, `%${filtros.q}%`);
        }
        if (filtros.estado) { condiciones.push('estado = ?'); parametros.push(String(filtros.estado).toUpperCase()); }
        if (filtros.precioMin) { condiciones.push('precio_base >= ?'); parametros.push(Number(filtros.precioMin)); }
        if (filtros.precioMax) { condiciones.push('precio_base <= ?'); parametros.push(Number(filtros.precioMax)); }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(`SELECT COUNT(*) AS total FROM SERVICIO ${where}`, parametros);
        const filas = await db.ejecutarConsulta(
            `SELECT * FROM SERVICIO ${where} ORDER BY nombre_servicio LIMIT ? OFFSET ?`, [...parametros, limit, offset]);

        return { data: filas.map((f) => Servicio.fromRow(f)), meta: { page, limit, total: Number(total) } };
    }

    async obtenerPorId(idServicio) {
        const filas = await db.ejecutarConsulta('SELECT * FROM SERVICIO WHERE id_servicio = ?', [idServicio]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'SERVICIO_NO_EXISTE', `No existe el servicio ${idServicio}`);
        }
        return Servicio.fromRow(filas[0]);
    }

    /** Crea un tratamiento (HU-50). datos: { codigoServicio, nombreServicio, descripcion, precioBase } */
    async crear(datos) {
        this.#validar(datos);
        await this.#validarUnicos(datos);
        const r = await db.ejecutarConsulta(
            'INSERT INTO SERVICIO (codigo_servicio, nombre_servicio, descripcion, precio_base, estado) VALUES (?, ?, ?, ?, ?)',
            [String(datos.codigoServicio).trim().toUpperCase(), datos.nombreServicio.trim(), limpio(datos.descripcion),
                Number(datos.precioBase), 'ACTIVO']
        );
        return this.obtenerPorId(r.insertId);
    }

    /** Edita un tratamiento (HU-51). */
    async actualizar(idServicio, datos) {
        const actual = await this.obtenerPorId(idServicio);
        const nuevos = {
            codigoServicio: datos.codigoServicio ?? actual.codigoServicio,
            nombreServicio: datos.nombreServicio ?? actual.nombreServicio,
            descripcion: datos.descripcion !== undefined ? datos.descripcion : actual.descripcion,
            precioBase: datos.precioBase ?? actual.precioBase,
        };
        this.#validar(nuevos);
        await this.#validarUnicos(nuevos, idServicio);
        await db.ejecutarConsulta(
            'UPDATE SERVICIO SET codigo_servicio = ?, nombre_servicio = ?, descripcion = ?, precio_base = ? WHERE id_servicio = ?',
            [String(nuevos.codigoServicio).trim().toUpperCase(), nuevos.nombreServicio.trim(), limpio(nuevos.descripcion),
                Number(nuevos.precioBase), idServicio]
        );
        return this.obtenerPorId(idServicio);
    }

    /** Activa o inactiva (HU-52). */
    async cambiarEstado(idServicio, estado) {
        const nuevo = String(estado || '').toUpperCase();
        new Validador().enLista('estado', nuevo, ESTADOS).validar();
        const actual = await this.obtenerPorId(idServicio);
        if (actual.estado === nuevo) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El servicio ya está ${nuevo.toLowerCase()}`);
        }
        await db.ejecutarConsulta('UPDATE SERVICIO SET estado = ? WHERE id_servicio = ?', [nuevo, idServicio]);
        return this.obtenerPorId(idServicio);
    }

    /** Elimina solo tratamientos sin uso (HU-53, RN-13). */
    async eliminar(idServicio) {
        await this.obtenerPorId(idServicio);
        const [uso] = await db.ejecutarConsulta(
            `SELECT (SELECT COUNT(*) FROM CITA WHERE id_servicio = ?)              AS citas,
                    (SELECT COUNT(*) FROM VENTA WHERE id_servicio = ?)             AS ventas,
                    (SELECT COUNT(*) FROM CONSULTA_SERVICIO WHERE id_servicio = ?) AS consultas`,
            [idServicio, idServicio, idServicio]
        );
        if (Number(uso.citas) + Number(uso.ventas) + Number(uso.consultas) > 0) {
            throw new ErrorNegocio(409, 'SERVICIO_EN_USO',
                'El tratamiento ya se usó en citas, consultas o cobros; puede inactivarlo en lugar de eliminarlo');
        }
        await db.ejecutarConsulta('DELETE FROM SERVICIO WHERE id_servicio = ?', [idServicio]);
        return true;
    }

    /** Lo usan citas, consultas y cobros: devuelve el servicio o lanza error si no existe o está inactivo. */
    async validarActivo(idServicio) {
        const servicio = await this.obtenerPorId(idServicio);
        if (servicio.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'SERVICIO_INACTIVO', `El tratamiento "${servicio.nombreServicio}" está inactivo`);
        }
        return servicio;
    }

    // ------------------------------------------------------------------ privados

    #validar(datos) {
        new Validador()
            .texto('codigoServicio', datos.codigoServicio, { max: 20 })
            .texto('nombreServicio', datos.nombreServicio, { min: 3, max: 40 })
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 120 })
            .numero('precioBase', datos.precioBase, { min: PRECIO_MINIMO, max: 9999999999.99 })
            .validar();
    }

    async #validarUnicos(datos, idExcluir = 0) {
        const nombre = await db.ejecutarConsulta(
            'SELECT 1 FROM SERVICIO WHERE nombre_servicio = ? AND id_servicio <> ?', [datos.nombreServicio.trim(), idExcluir]);
        if (nombre.length) {
            throw new ErrorNegocio(409, 'NOMBRE_DUPLICADO', 'Ya existe un tratamiento con ese nombre', { nombreServicio: 'Ya existe' });
        }
        const codigo = await db.ejecutarConsulta(
            'SELECT 1 FROM SERVICIO WHERE codigo_servicio = ? AND id_servicio <> ?',
            [String(datos.codigoServicio).trim().toUpperCase(), idExcluir]);
        if (codigo.length) {
            throw new ErrorNegocio(409, 'CODIGO_DUPLICADO', 'Ya existe un tratamiento con ese código', { codigoServicio: 'Ya existe' });
        }
    }
}

module.exports = new ServicioService();
