/**
 * Servicio de Métodos de pago (catálogo usado por los cobros, spec 010-cobros-pagos).
 * Nombre único; no se elimina un método que ya tiene pagos registrados.
 */

const db = require('../config/database');
const MetodoPago = require('../models/MetodoPago');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, limpio } = require('../utils/validacion');

class MetodoPagoService {
    async listar() {
        const filas = await db.ejecutarConsulta('SELECT * FROM METODO_PAGO ORDER BY nombre_metodo');
        return filas.map((f) => MetodoPago.fromRow(f));
    }

    async obtenerPorId(idMetodo) {
        const filas = await db.ejecutarConsulta('SELECT * FROM METODO_PAGO WHERE id_metodo = ?', [idMetodo]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'METODO_NO_EXISTE', `No existe el método de pago ${idMetodo}`);
        }
        return MetodoPago.fromRow(filas[0]);
    }

    /** datos: { nombreMetodo, descripcion } */
    async crear(datos) {
        const nombre = this.#validar(datos);
        await this.#validarNombreUnico(nombre);
        const r = await db.ejecutarConsulta('INSERT INTO METODO_PAGO (nombre_metodo, descripcion) VALUES (?, ?)',
            [nombre, limpio(datos.descripcion)]);
        return this.obtenerPorId(r.insertId);
    }

    async actualizar(idMetodo, datos) {
        const actual = await this.obtenerPorId(idMetodo);
        const nuevos = {
            nombreMetodo: datos.nombreMetodo ?? actual.nombreMetodo,
            descripcion: datos.descripcion !== undefined ? datos.descripcion : actual.descripcion,
        };
        const nombre = this.#validar(nuevos);
        await this.#validarNombreUnico(nombre, idMetodo);
        await db.ejecutarConsulta('UPDATE METODO_PAGO SET nombre_metodo = ?, descripcion = ? WHERE id_metodo = ?',
            [nombre, limpio(nuevos.descripcion), idMetodo]);
        return this.obtenerPorId(idMetodo);
    }

    async eliminar(idMetodo) {
        await this.obtenerPorId(idMetodo);
        const [{ total }] = await db.ejecutarConsulta('SELECT COUNT(*) AS total FROM PAGO_VENTA WHERE id_metodo = ?', [idMetodo]);
        if (Number(total) > 0) {
            throw new ErrorNegocio(409, 'METODO_EN_USO', 'El método de pago tiene pagos registrados y no se puede eliminar');
        }
        await db.ejecutarConsulta('DELETE FROM METODO_PAGO WHERE id_metodo = ?', [idMetodo]);
        return true;
    }

    #validar(datos) {
        new Validador()
            .texto('nombreMetodo', datos.nombreMetodo, { min: 3, max: 50 })
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 255 })
            .validar();
        return String(datos.nombreMetodo).trim().toUpperCase().replace(/\s+/g, '_');
    }

    async #validarNombreUnico(nombre, idExcluir = 0) {
        const filas = await db.ejecutarConsulta('SELECT 1 FROM METODO_PAGO WHERE nombre_metodo = ? AND id_metodo <> ?', [nombre, idExcluir]);
        if (filas.length) {
            throw new ErrorNegocio(409, 'METODO_DUPLICADO', 'Ya existe un método de pago con ese nombre', { nombreMetodo: 'Ya existe' });
        }
    }
}

module.exports = new MetodoPagoService();
