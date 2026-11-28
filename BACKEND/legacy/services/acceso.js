/**
 * Servicio de Acceso (spec 003-gestion-acceso · HU-21 a HU-23).
 *  - Inicio de sesión con JWT (FR-001 a FR-003).
 *  - Registro de pacientes con su cuenta (FR-004 a FR-006).
 *  - Cierre de sesión invalidando el token (FR-007).
 *  - Recuperación de contraseña con enlace de un solo uso válido 1 hora (RN-06, FR-008, FR-009).
 *
 * Variables de entorno: JWT_SECRET (obligatoria) y JWT_EXPIRES_IN (por defecto 8h).
 * El envío de correos queda para el controlador (o un servicio de correo con nodemailer):
 * este servicio devuelve el token de recuperación para armar el enlace.
 */

require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const ErrorNegocio = require('../utils/ErrorNegocio');
const usuarioService = require('./usuario');
const permisoService = require('./permiso.service');
const rolService = require('./rol.service');
const pacienteService = require('./paciente');
const logAuditoria = require('./logAuditoria');

const MAX_INTENTOS = 5;
const VENTANA_INTENTOS_MS = 15 * 60 * 1000; // 15 minutos
const VIGENCIA_RECUPERACION_MIN = 60;      // 1 hora

class AccesoService {
    #intentosFallidos = new Map(); // email -> [timestamps]
    #tokensRevocados = new Map();  // jti -> fecha de expiración (ms)

    #secreto() {
        if (!process.env.JWT_SECRET) {
            throw new ErrorNegocio(500, 'CONFIGURACION', 'Falta JWT_SECRET en el archivo .env');
        }
        return process.env.JWT_SECRET;
    }

    // ------------------------------------------------------------------ sesión

    /** Devuelve { token, usuario } si las credenciales son válidas (HU-21). */
    async iniciarSesion(email, password) {
        const correo = String(email ?? '').trim().toLowerCase();
        if (!correo || !password) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Ingrese correo y contraseña',
                { email: correo ? undefined : 'Obligatorio', password: password ? undefined : 'Obligatoria' });
        }
        this.#verificarBloqueo(correo);

        const usuario = await usuarioService.obtenerPorEmail(correo);
        const valida = usuario && (await bcrypt.compare(String(password), usuario.passwordHash));

        if (!valida) {
            this.#registrarFallo(correo);
            await logAuditoria.registrar(usuario?.idUsuario ?? null, 'LOGIN_FALLIDO', 'USUARIO', `Intento fallido para ${correo}`);
            // Mismo mensaje si el correo no existe o la contraseña está mal (no revelar cuál).
            throw new ErrorNegocio(401, 'CREDENCIALES_INVALIDAS', 'El correo o la contraseña no coinciden');
        }
        if (usuario.estado !== 'ACTIVO') {
            throw new ErrorNegocio(403, 'CUENTA_INACTIVA', 'La cuenta está desactivada; comuníquese con el consultorio');
        }

        const [rol] = await db.ejecutarConsulta('SELECT nombre_rol, estado FROM ROL WHERE id_rol = ?', [usuario.idRol]);
        if (rol.estado !== 'ACTIVO') {
            throw new ErrorNegocio(403, 'ROL_INACTIVO', 'El rol de la cuenta está inactivo');
        }

        this.#intentosFallidos.delete(correo);
        const permisos = await permisoService.nombresPorRol(usuario.idRol);
        const token = jwt.sign(
            { sub: usuario.idUsuario, rol: rol.nombre_rol, permisos },
            this.#secreto(),
            { expiresIn: process.env.JWT_EXPIRES_IN || '8h', jwtid: crypto.randomUUID() }
        );

        await logAuditoria.registrar(usuario.idUsuario, 'LOGIN_EXITOSO', 'USUARIO', 'Inicio de sesión');
        return {
            token,
            usuario: { idUsuario: usuario.idUsuario, email: usuario.email, rol: rol.nombre_rol, permisos },
        };
    }

    /**
     * Verifica el token (lo usará el middleware de autenticación).
     * Devuelve el contenido: { sub, rol, permisos, jti, exp }.
     */
    verificarToken(token) {
        let datos;
        try {
            datos = jwt.verify(token, this.#secreto());
        } catch {
            throw new ErrorNegocio(401, 'TOKEN_INVALIDO', 'La sesión no es válida o expiró; inicie sesión de nuevo');
        }
        if (this.#tokensRevocados.has(datos.jti)) {
            throw new ErrorNegocio(401, 'SESION_CERRADA', 'La sesión fue cerrada; inicie sesión de nuevo');
        }
        return datos;
    }

    /** Cierra la sesión invalidando el token hasta que expire (HU-23). */
    async cerrarSesion(token) {
        const datos = this.verificarToken(token);
        this.#tokensRevocados.set(datos.jti, datos.exp * 1000);
        this.#limpiarRevocados();
        await logAuditoria.registrar(datos.sub, 'LOGOUT', 'USUARIO', 'Cierre de sesión');
        return true;
    }

    // ------------------------------------------------------------------ registro de pacientes

    /**
     * Crea la cuenta (rol PACIENTE) y la ficha del paciente en una transacción (HU-22).
     * Si ya existe una ficha con ese documento sin cuenta, la vincula (FR-006).
     * datos: { email, password, confirmacion, autorizaDatos, ...datos del paciente }
     */
    async registrarPaciente(datos) {
        if (datos.autorizaDatos !== true) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Debe aceptar la autorización de tratamiento de datos (Ley 1581 de 2012)',
                { autorizaDatos: 'Obligatoria' });
        }
        if (datos.password !== datos.confirmacion) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Las contraseñas no coinciden', { confirmacion: 'No coincide' });
        }
        const idRolPaciente = await rolService.idPorNombre('PACIENTE');

        const existente = await pacienteService.buscarPorDocumento(datos.numeroDocumento);
        if (existente && existente.idUsuario) {
            throw new ErrorNegocio(409, 'PACIENTE_CON_CUENTA', 'Ya existe una cuenta para ese documento',
                { numeroDocumento: 'Ya tiene cuenta' });
        }

        const idPaciente = await db.transaccion(async (tx) => {
            const idUsuario = await usuarioService.crear(
                { email: datos.email, password: datos.password, idRol: idRolPaciente }, tx);

            if (existente) {
                await tx.ejecutarConsulta('UPDATE PACIENTE SET id_usuario = ? WHERE id_paciente = ?',
                    [idUsuario, existente.idPaciente]);
                return existente.idPaciente;
            }
            return pacienteService.crear({ ...datos, email: datos.email }, tx, idUsuario);
        });

        await logAuditoria.registrar(null, 'INSERT', 'PACIENTE', `Registro en línea del paciente ${idPaciente}`);
        return pacienteService.obtenerPorId(idPaciente);
    }

    // ------------------------------------------------------------------ recuperación de contraseña

    /**
     * Genera un token de recuperación de un solo uso válido por 1 hora (FR-008).
     * Devuelve { token, email, expiraEn } para que el controlador envíe el enlace por correo,
     * o null si el correo no pertenece a una cuenta activa (el controlador debe responder
     * el mismo mensaje en ambos casos para no revelar qué correos existen).
     */
    async solicitarRecuperacion(email) {
        const usuario = await usuarioService.obtenerPorEmail(String(email ?? ''));
        if (!usuario || usuario.estado !== 'ACTIVO') return null;

        const token = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

        await db.ejecutarConsulta(
            `INSERT INTO PASSWORD_RESET (id_usuario, token_hash, expira_en)
             VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`,
            [usuario.idUsuario, tokenHash, VIGENCIA_RECUPERACION_MIN]
        );
        await logAuditoria.registrar(usuario.idUsuario, 'SOLICITUD_RECUPERACION', 'PASSWORD_RESET', 'Solicitud de recuperación');

        const expiraEn = new Date(Date.now() + VIGENCIA_RECUPERACION_MIN * 60 * 1000);
        return { token, email: usuario.email, expiraEn };
    }

    /** Cambia la contraseña con el token recibido por correo (FR-009). */
    async restablecerPassword(token, passwordNueva, confirmacion) {
        const tokenHash = crypto.createHash('sha256').update(String(token ?? '')).digest('hex');
        const filas = await db.ejecutarConsulta(
            `SELECT r.id_reset, r.id_usuario, u.estado
               FROM PASSWORD_RESET r JOIN USUARIO u ON u.id_usuario = r.id_usuario
              WHERE r.token_hash = ? AND r.usado_en IS NULL AND r.expira_en > NOW()`,
            [tokenHash]
        );
        if (filas.length === 0 || filas[0].estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ENLACE_INVALIDO', 'El enlace de recuperación no es válido, ya se usó o expiró');
        }
        const { id_reset: idReset, id_usuario: idUsuario } = filas[0];

        await db.transaccion(async (tx) => {
            await usuarioService.establecerPassword(idUsuario, passwordNueva, confirmacion, tx);
            await tx.ejecutarConsulta('UPDATE PASSWORD_RESET SET usado_en = NOW() WHERE id_reset = ?', [idReset]);
        });
        await logAuditoria.registrar(idUsuario, 'CAMBIO_PASSWORD', 'USUARIO', 'Contraseña restablecida por recuperación');
        return true;
    }

    // ------------------------------------------------------------------ privados

    #verificarBloqueo(correo) {
        const ahora = Date.now();
        const recientes = (this.#intentosFallidos.get(correo) || []).filter((t) => ahora - t < VENTANA_INTENTOS_MS);
        this.#intentosFallidos.set(correo, recientes);
        if (recientes.length >= MAX_INTENTOS) {
            const minutos = Math.ceil((VENTANA_INTENTOS_MS - (ahora - recientes[0])) / 60000);
            throw new ErrorNegocio(429, 'CUENTA_BLOQUEADA',
                `Demasiados intentos fallidos. Intente de nuevo en ${minutos} minuto(s)`);
        }
    }

    #registrarFallo(correo) {
        const lista = this.#intentosFallidos.get(correo) || [];
        lista.push(Date.now());
        this.#intentosFallidos.set(correo, lista);
    }

    #limpiarRevocados() {
        const ahora = Date.now();
        for (const [jti, exp] of this.#tokensRevocados) {
            if (exp < ahora) this.#tokensRevocados.delete(jti);
        }
    }
}

module.exports = new AccesoService();
