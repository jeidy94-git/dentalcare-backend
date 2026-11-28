/**
 * Servicio de Usuarios (spec 002-gestion-usuarios · HU-11 a HU-20).
 *
 * En la base de datos, USUARIO es solo la CUENTA (correo, contraseña, rol, estado).
 * Los datos personales están en PERSONAL (empleados) o en PACIENTE.
 * Por eso: para crear empleados use services/personal.js o services/especialista.js,
 * y para pacientes services/paciente.js o services/acceso.js (registro).
 *
 * Reglas:
 *  RN-04 El correo es único y todo usuario tiene un rol.
 *  RN-05 Solo se elimina un usuario inactivo sin acciones pendientes; un usuario inactivo
 *        no puede editarse ni iniciar sesión.
 *  RN-06 Contraseña de 8 a 30 caracteres con al menos una mayúscula y un número.
 */

const bcrypt = require('bcryptjs');
const db = require('../config/database');
const Usuario = require('../models/Usuario');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar } = require('../utils/validacion');

const COSTO_BCRYPT = 10;
const ESTADOS = ['ACTIVO', 'INACTIVO'];

// Nombre de la persona dueña de la cuenta, venga de PERSONAL o de PACIENTE
const SELECT_USUARIO = `
    SELECT u.*, r.nombre_rol,
           COALESCE(pe.nombres, pa.nombres)                   AS nombres,
           COALESCE(pe.apellidos, pa.apellidos)               AS apellidos,
           COALESCE(pe.numero_documento, pa.numero_documento) AS numero_documento,
           COALESCE(pe.telefono, pa.telefono)                 AS telefono
      FROM USUARIO u
      JOIN ROL r             ON r.id_rol = u.id_rol
      LEFT JOIN PERSONAL pe  ON pe.id_usuario = u.id_usuario
      LEFT JOIN PACIENTE pa  ON pa.id_usuario = u.id_usuario`;

class UsuarioService {
    // ------------------------------------------------------------------ consultas

    /** Lista paginada; filtros: { q, estado, idRol, page, limit } (FR-003, FR-004). */
    async listar(filtros = {}) {
        const { page, limit, offset } = paginar(filtros);
        const condiciones = [];
        const parametros = [];

        if (filtros.q) {
            condiciones.push(`(u.email LIKE ? OR pe.nombres LIKE ? OR pe.apellidos LIKE ? OR pa.nombres LIKE ?
                               OR pa.apellidos LIKE ? OR pe.numero_documento LIKE ? OR pa.numero_documento LIKE ?
                               OR pe.telefono LIKE ? OR pa.telefono LIKE ?)`);
            parametros.push(...Array(9).fill(`%${filtros.q}%`));
        }
        if (filtros.estado) { condiciones.push('u.estado = ?'); parametros.push(String(filtros.estado).toUpperCase()); }
        if (filtros.idRol) { condiciones.push('u.id_rol = ?'); parametros.push(filtros.idRol); }
        const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

        const [{ total }] = await db.ejecutarConsulta(
            `SELECT COUNT(*) AS total FROM (${SELECT_USUARIO} ${where}) t`, parametros);
        const filas = await db.ejecutarConsulta(
            `${SELECT_USUARIO} ${where} ORDER BY u.email LIMIT ? OFFSET ?`, [...parametros, limit, offset]);

        return { data: filas.map((f) => this.#aObjeto(f)), meta: { page, limit, total: Number(total) } };
    }

    /** Devuelve el objeto Usuario (incluye el hash, SOLO para uso interno). */
    async obtenerPorId(idUsuario) {
        const filas = await db.ejecutarConsulta('SELECT * FROM USUARIO WHERE id_usuario = ?', [idUsuario]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'USUARIO_NO_EXISTE', `No existe el usuario ${idUsuario}`);
        }
        return Usuario.fromRow(filas[0]);
    }

    /** Detalle para mostrar (sin datos de autenticación, FR-005). */
    async obtenerDetalle(idUsuario) {
        const filas = await db.ejecutarConsulta(`${SELECT_USUARIO} WHERE u.id_usuario = ?`, [idUsuario]);
        if (filas.length === 0) {
            throw new ErrorNegocio(404, 'USUARIO_NO_EXISTE', `No existe el usuario ${idUsuario}`);
        }
        return this.#aObjeto(filas[0]);
    }

    async obtenerPorEmail(email) {
        const filas = await db.ejecutarConsulta('SELECT * FROM USUARIO WHERE email = ?', [String(email).trim().toLowerCase()]);
        return filas.length ? Usuario.fromRow(filas[0]) : null;
    }

    /** Reporte de usuarios por rol y estado con totales (FR-012). */
    async reportePorRolYEstado() {
        const filas = await db.ejecutarConsulta(
            `SELECT r.nombre_rol, u.estado, COUNT(*) AS total
               FROM USUARIO u JOIN ROL r ON r.id_rol = u.id_rol
              GROUP BY r.nombre_rol, u.estado
              ORDER BY r.nombre_rol, u.estado`
        );
        const detalle = filas.map((f) => ({ rol: f.nombre_rol, estado: f.estado, total: Number(f.total) }));
        return { detalle, total: detalle.reduce((s, f) => s + f.total, 0) };
    }

    // ------------------------------------------------------------------ escritura

    /**
     * Crea solo la cuenta. Recibe opcionalmente "tx" para usarse dentro de la transacción
     * de otro servicio (personal, especialista, paciente).
     * datos: { email, password, idRol }
     */
    async crear(datos, tx = db) {
        const email = this.validarEmail(datos.email);
        this.validarPassword(datos.password);
        new Validador().entero('idRol', datos.idRol).validar();

        await this.#validarRolActivo(datos.idRol, tx);
        await this.#validarEmailUnico(email, 0, tx);

        const hash = await bcrypt.hash(datos.password, COSTO_BCRYPT);
        const r = await tx.ejecutarConsulta(
            'INSERT INTO USUARIO (id_rol, email, password_hash, estado) VALUES (?, ?, ?, ?)',
            [datos.idRol, email, hash, 'ACTIVO']
        );
        return r.insertId;
    }

    /** Edita correo y/o rol de un usuario ACTIVO (FR-006, FR-007). */
    async actualizar(idUsuario, datos, tx = db) {
        const actual = await this.obtenerPorId(idUsuario);
        if (actual.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'USUARIO_INACTIVO', 'No se puede editar un usuario inactivo');
        }
        const email = datos.email !== undefined ? this.validarEmail(datos.email) : actual.email;
        const idRol = datos.idRol ?? actual.idRol;

        if (email !== actual.email) await this.#validarEmailUnico(email, idUsuario, tx);
        if (Number(idRol) !== actual.idRol) await this.#validarRolActivo(idRol, tx);

        await tx.ejecutarConsulta('UPDATE USUARIO SET email = ?, id_rol = ? WHERE id_usuario = ?', [email, idRol, idUsuario]);
        return tx === db ? this.obtenerDetalle(idUsuario) : null;
    }

    /** Activa o inactiva una cuenta (FR-008). */
    async cambiarEstado(idUsuario, estado, tx = db) {
        const nuevo = String(estado || '').toUpperCase();
        new Validador().enLista('estado', nuevo, ESTADOS).validar();
        const actual = await this.obtenerPorId(idUsuario);
        if (actual.estado === nuevo) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El usuario ya está ${nuevo.toLowerCase()}`);
        }
        if (nuevo === 'ACTIVO') {
            const [rol] = await tx.ejecutarConsulta('SELECT estado FROM ROL WHERE id_rol = ?', [actual.idRol]);
            if (rol.estado !== 'ACTIVO') {
                throw new ErrorNegocio(409, 'ROL_INACTIVO', 'No se puede activar un usuario cuyo rol está inactivo');
            }
        }
        await tx.ejecutarConsulta('UPDATE USUARIO SET estado = ? WHERE id_usuario = ?', [nuevo, idUsuario]);
        return tx === db ? this.obtenerDetalle(idUsuario) : null;
    }

    /** Cambia la contraseña verificando la actual (perfil propio). */
    async cambiarPassword(idUsuario, passwordActual, passwordNueva, confirmacion) {
        const usuario = await this.obtenerPorId(idUsuario);
        if (!(await bcrypt.compare(String(passwordActual ?? ''), usuario.passwordHash))) {
            throw new ErrorNegocio(422, 'PASSWORD_INCORRECTA', 'La contraseña actual no es correcta',
                { passwordActual: 'Incorrecta' });
        }
        await this.establecerPassword(idUsuario, passwordNueva, confirmacion);
    }

    /** Guarda una nueva contraseña ya autorizada (lo usa también la recuperación). */
    async establecerPassword(idUsuario, passwordNueva, confirmacion, tx = db) {
        this.validarPassword(passwordNueva);
        if (passwordNueva !== confirmacion) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Las contraseñas no coinciden', { confirmacion: 'No coincide' });
        }
        const hash = await bcrypt.hash(passwordNueva, COSTO_BCRYPT);
        await tx.ejecutarConsulta('UPDATE USUARIO SET password_hash = ? WHERE id_usuario = ?', [hash, idUsuario]);
    }

    /** Elimina un usuario inactivo sin citas ni cobros pendientes (RN-05, FR-010). */
    async eliminar(idUsuario) {
        const actual = await this.obtenerPorId(idUsuario);
        if (actual.estado !== 'INACTIVO') {
            throw new ErrorNegocio(409, 'USUARIO_ACTIVO', 'Solo se pueden eliminar usuarios inactivos; primero inactívelo');
        }

        const [pendientes] = await db.ejecutarConsulta(
            `SELECT
                (SELECT COUNT(*) FROM CITA c JOIN PACIENTE p ON p.id_paciente = c.id_paciente
                  WHERE p.id_usuario = ? AND c.estado_cita IN ('PROGRAMADA','PENDIENTE_CONFIRMACION')) AS citas_paciente,
                (SELECT COUNT(*) FROM VENTA v JOIN PACIENTE p ON p.id_paciente = v.id_paciente
                  WHERE p.id_usuario = ? AND v.saldo_pendiente > 0) AS cobros_pendientes,
                (SELECT COUNT(*) FROM CITA c JOIN ESPECIALISTA e ON e.id_especialista = c.id_especialista
                   JOIN PERSONAL pe ON pe.id_personal = e.id_personal
                  WHERE pe.id_usuario = ? AND c.estado_cita IN ('PROGRAMADA','PENDIENTE_CONFIRMACION')) AS citas_especialista`,
            [idUsuario, idUsuario, idUsuario]
        );
        const total = Number(pendientes.citas_paciente) + Number(pendientes.cobros_pendientes) + Number(pendientes.citas_especialista);
        if (total > 0) {
            throw new ErrorNegocio(409, 'USUARIO_CON_PENDIENTES',
                'El usuario tiene citas o cobros pendientes y no se puede eliminar', {
                    citasPaciente: Number(pendientes.citas_paciente),
                    cobrosPendientes: Number(pendientes.cobros_pendientes),
                    citasEspecialista: Number(pendientes.citas_especialista),
                });
        }

        // Si el usuario es un paciente, la ficha del paciente se conserva (id_usuario queda en NULL);
        // si es personal, la ficha de PERSONAL se borra en cascada.
        await db.ejecutarConsulta('DELETE FROM USUARIO WHERE id_usuario = ?', [idUsuario]);
        return true;
    }

    // ------------------------------------------------------------------ validaciones públicas

    validarEmail(email) {
        new Validador().email('email', email, { max: 40 }).validar();
        return String(email).trim().toLowerCase();
    }

    /** RN-06: 8 a 30 caracteres, al menos una mayúscula y un número. */
    validarPassword(password) {
        const v = new Validador().texto('password', password, { min: 8, max: 30 });
        if (!v.errores.password) {
            if (!/[A-Z]/.test(password)) v.agregar('password', 'Debe tener al menos una letra mayúscula');
            else if (!/\d/.test(password)) v.agregar('password', 'Debe tener al menos un número');
        }
        v.validar();
    }

    // ------------------------------------------------------------------ privados

    async #validarEmailUnico(email, idExcluir = 0, tx = db) {
        const filas = await tx.ejecutarConsulta(
            'SELECT id_usuario FROM USUARIO WHERE email = ? AND id_usuario <> ?', [email, idExcluir]);
        if (filas.length > 0) {
            throw new ErrorNegocio(409, 'EMAIL_DUPLICADO', 'Ya existe un usuario con ese correo', { email: 'Ya registrado' });
        }
    }

    async #validarRolActivo(idRol, tx = db) {
        const filas = await tx.ejecutarConsulta('SELECT estado FROM ROL WHERE id_rol = ?', [idRol]);
        if (filas.length === 0) {
            throw new ErrorNegocio(422, 'ROL_NO_EXISTE', 'El rol no existe', { idRol: 'No existe' });
        }
        if (filas[0].estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ROL_INACTIVO', 'El rol está inactivo');
        }
    }

    #aObjeto(fila) {
        return {
            ...Usuario.fromRow(fila).toJSON(), // toJSON nunca incluye el hash
            nombreRol: fila.nombre_rol,
            nombres: fila.nombres,
            apellidos: fila.apellidos,
            numeroDocumento: fila.numero_documento,
            telefono: fila.telefono,
        };
    }
}

module.exports = new UsuarioService();
