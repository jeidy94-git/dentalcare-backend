/**
 * Servicio de Personal (empleados: administradores, recepcionistas y especialistas).
 * Cada persona del PERSONAL tiene su cuenta en USUARIO; su estado (activo/inactivo)
 * es el estado de esa cuenta.
 *
 * Reglas (spec 002 / 004): documento, celular y correo únicos; todo empleado tiene un rol.
 * Para registrar especialistas use services/especialista.js (crea también la fila ESPECIALISTA).
 */

const db = require('../config/database');
const Personal = require('../models/Personal');
const ErrorNegocio = require('../utils/ErrorNegocio');
const usuarioService = require('./usuario');
const { Validador, paginar, limpio } = require('../utils/validacion');

const TIPOS_DOCUMENTO = ['CC', 'CE'];

const SELECT_PERSONAL = `
    SELECT p.*, u.email, u.estado, u.id_rol, r.nombre_rol
      FROM PERSONAL p
      JOIN USUARIO u ON u.id_usuario = p.id_usuario
      JOIN ROL r     ON r.id_rol = u.id_rol`;

class PersonalService {
    /** Lista paginada; filtros: { q, estado, idRol, page, limit }. */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.q) {
            condiciones.push('(p.nombres LIKE ? OR p.apellidos LIKE ? OR p.numero_documento LIKE ? OR u.email LIKE ?)');
            parametros.push(...Array(4).fill(`%${filtros.q}%`));
        }
        if (filtros.estado) { condiciones.push('u.estado = ?'); parametros.push(String(filtros.estado).toUpperCase()); }
        if (filtros.idRol) { condiciones.push('u.id_rol = ?'); parametros.push(filtros.idRol); }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS total FROM PERSONAL p JOIN USUARIO u ON u.id_usuario = p.id_usuario ${where}`, parametros);
        const filas = await db.ejecutarConsulta(
            `${SELECT_PERSONAL} ${where} ORDER BY p.apellidos, p.nombres LIMIT ? OFFSET ?`, [...parametros, limit, offset]);

        return { data: filas.map((f) => this.aObjeto(f)), meta: { page, limit, total: Number(total) } };
    }

    async obtenerPorId(idPersonal) {
        const filas = await db.ejecutarConsulta(`${SELECT_PERSONAL} WHERE p.id_personal = ?`, [idPersonal]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'PERSONAL_NO_EXISTE', `No existe el empleado ${idPersonal}`);
        }
        return this.aObjeto(filas[0]);
    }

    async obtenerPorUsuario(idUsuario) {
        const filas = await db.ejecutarConsulta(`${SELECT_PERSONAL} WHERE p.id_usuario = ?`, [idUsuario]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'PERSONAL_NO_EXISTE', 'El usuario no corresponde a un empleado');
        }
        return this.aObjeto(filas[0]);
    }

    /**
     * Crea la cuenta y la ficha del empleado.
     * datos: { email, password, idRol, tipoDocumento, numeroDocumento, nombres, apellidos, cargo, telefono }
     * Si recibe "tx" se ejecuta dentro de esa transacción y devuelve el id; si no, abre una propia.
     */
    async crear(datos, tx = null) {
        this.validarDatos(datos);
        if (!tx) {
            const id = await db.transaccion((t) => this.crear(datos, t));
            return this.obtenerPorId(id);
        }

        await this.#validarUnicos(datos, 0, tx);
        const idUsuario = await usuarioService.crear(
            { email: datos.email, password: datos.password, idRol: datos.idRol }, tx);

        const r = await tx.ejecutarConsulta(
            `INSERT INTO PERSONAL (id_usuario, tipo_documento, numero_documento, nombres, apellidos, cargo, telefono)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [idUsuario, String(datos.tipoDocumento).toUpperCase(), String(datos.numeroDocumento).trim(),
                datos.nombres.trim(), datos.apellidos.trim(), datos.cargo.trim(), limpio(datos.telefono)]
        );
        return r.insertId;
    }

    /** Edita datos personales y/o correo (solo empleados activos). */
    async actualizar(idPersonal, datos, tx = null) {
        const actual = await this.obtenerPorId(idPersonal);
        if (actual.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'PERSONAL_INACTIVO', 'No se puede editar un empleado inactivo');
        }
        const nuevos = {
            tipoDocumento: datos.tipoDocumento ?? actual.tipoDocumento,
            numeroDocumento: datos.numeroDocumento ?? actual.numeroDocumento,
            nombres: datos.nombres ?? actual.nombres,
            apellidos: datos.apellidos ?? actual.apellidos,
            cargo: datos.cargo ?? actual.cargo,
            telefono: datos.telefono !== undefined ? datos.telefono : actual.telefono,
            email: datos.email ?? actual.email,
        };
        this.validarDatos(nuevos, { conCuenta: false });

        const ejecutar = async (t) => {
            await this.#validarUnicos(nuevos, idPersonal, t);
            await usuarioService.actualizar(actual.idUsuario, { email: nuevos.email, idRol: datos.idRol }, t);
            await t.ejecutarConsulta(
                `UPDATE PERSONAL SET tipo_documento = ?, numero_documento = ?, nombres = ?, apellidos = ?, cargo = ?, telefono = ?
                  WHERE id_personal = ?`,
                [String(nuevos.tipoDocumento).toUpperCase(), String(nuevos.numeroDocumento).trim(), nuevos.nombres.trim(),
                    nuevos.apellidos.trim(), nuevos.cargo.trim(), limpio(nuevos.telefono), idPersonal]
            );
        };
        if (tx) return ejecutar(tx);
        await db.transaccion(ejecutar);
        return this.obtenerPorId(idPersonal);
    }

    /** Activa o inactiva al empleado (cambia el estado de su cuenta). */
    async cambiarEstado(idPersonal, estado) {
        const actual = await this.obtenerPorId(idPersonal);
        await usuarioService.cambiarEstado(actual.idUsuario, estado);
        return this.obtenerPorId(idPersonal);
    }

    // ------------------------------------------------------------------ validaciones

    validarDatos(datos, { conCuenta = true } = {}) {
        const v = new Validador()
            .enLista('tipoDocumento', datos.tipoDocumento, TIPOS_DOCUMENTO)
            .digitos('numeroDocumento', datos.numeroDocumento, { min: 5, max: 14 })
            .texto('nombres', datos.nombres, { max: 50 })
            .texto('apellidos', datos.apellidos, { max: 50 })
            .texto('cargo', datos.cargo, { max: 50 })
            .digitos('telefono', datos.telefono, { obligatorio: false, min: 10, max: 14 })
            .email('email', datos.email, { max: 40 });
        if (conCuenta) v.entero('idRol', datos.idRol);
        v.validar();
        if (conCuenta) usuarioService.validarPassword(datos.password);
    }

    async #validarUnicos(datos, idExcluir, tx) {
        const doc = await tx.ejecutarConsulta(
            'SELECT 1 FROM PERSONAL WHERE numero_documento = ? AND id_personal <> ?', [String(datos.numeroDocumento).trim(), idExcluir]);
        if (doc.length) {
            throw new ErrorNegocio(409, 'DOCUMENTO_DUPLICADO', 'Ya existe un empleado con ese documento', { numeroDocumento: 'Ya registrado' });
        }
        if (limpio(datos.telefono)) {
            const tel = await tx.ejecutarConsulta(
                'SELECT 1 FROM PERSONAL WHERE telefono = ? AND id_personal <> ?', [String(datos.telefono).trim(), idExcluir]);
            if (tel.length) {
                throw new ErrorNegocio(409, 'TELEFONO_DUPLICADO', 'Ya existe un empleado con ese celular', { telefono: 'Ya registrado' });
            }
        }
    }

    aObjeto(fila) {
        return {
            ...Personal.fromRow(fila).toJSON(),
            email: fila.email,
            estado: fila.estado,
            idRol: fila.id_rol,
            nombreRol: fila.nombre_rol,
        };
    }
}

module.exports = new PersonalService();
