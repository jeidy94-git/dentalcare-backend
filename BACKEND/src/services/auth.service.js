/**
 * Servicio de Acceso (spec 003-gestion-acceso · HU-20 a HU-23).
 * Reglas:
 *  RN-06       Contraseña: misma política de la spec 002 (8–30, mayúscula y número); enlace de 1 hora y un solo uso.
 *  RNF-SEG-02  bcrypt costo 10; ni contraseñas ni tokens salen en respuestas, bitácora o logs.
 *  RNF-SEG-03  JWT de JWT_EXPIRES_IN (8 h) con { sub, ver } (versión de sesión, research R-01).
 *  RNF-SEG-05  5 intentos fallidos en 15 min bloquean el correo 15 min (429, research R-02).
 * El SQL está en los modelos; la bitácora en auditoria.service; el envío en correo.service.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../config/database');
const usuarioModel = require('../models/usuario.model');
const rolModel = require('../models/rol.model');
const permisoModel = require('../models/permiso.model');
const pacienteModel = require('../models/paciente.model');
const tokenModel = require('../models/token-recuperacion.model');
const usuarioService = require('./usuario.service');
const auditoria = require('./auditoria.service');
const correo = require('./correo.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { isoBogota } = require('../utils/fechas');

const COSTO_BCRYPT = 10;
const VIGENCIA_RECUPERACION_MIN = 60;
const ROL_PACIENTE = 'PACIENTE';
const MENSAJE_RECUPERACION = 'Si el correo corresponde a una cuenta activa, recibirá un enlace para restablecer la contraseña';
const { ACCIONES } = auditoria;

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const normalizarCorreo = (v) => texto(v).toLowerCase();
const sha256 = (valor) => crypto.createHash('sha256').update(valor).digest('hex');

// Hash de una contraseña aleatoria: se compara cuando el correo no existe para que la respuesta tarde
// lo mismo y no revele qué correos están registrados.
let hashSenuelo = null;
const obtenerHashSenuelo = () => {
    if (!hashSenuelo) hashSenuelo = bcrypt.hashSync(crypto.randomBytes(16).toString('hex'), COSTO_BCRYPT);
    return hashSenuelo;
};

function secreto() {
    if (!process.env.JWT_SECRET) {
        throw new ErrorNegocio(500, 'CONFIGURACION', 'Falta JWT_SECRET en el archivo .env');
    }
    return process.env.JWT_SECRET;
}

/** Valida contraseña nueva + confirmación (RN-06, FR-005, FR-009). */
function validarContrasenaNueva(validador, datos) {
    validador.contrasena('contrasena', datos.contrasena);
    if (texto(datos.contrasena) !== '' && datos.confirmacion !== datos.contrasena) {
        validador.agregar('confirmacion', 'No coincide con la contraseña');
    }
    return validador;
}

class AuthService {
    // ------------------------------------------------------------------ HU-20 · iniciar sesión

    async iniciarSesion(datos = {}, { ip = null } = {}) {
        new Validador().email('correo', datos.correo, { max: 100 }).texto('contrasena', datos.contrasena, { max: 100 }).validar();
        const correoIntento = normalizarCorreo(datos.correo);

        // RNF-SEG-05: se verifica ANTES de comparar la contraseña; el intento bloqueado no se registra.
        const bloqueo = await auditoria.estadoBloqueo(correoIntento);
        if (bloqueo.bloqueado) {
            const minutos = Math.ceil(bloqueo.segundosRestantes / 60);
            throw new ErrorNegocio(
                429,
                'CUENTA_BLOQUEADA',
                `Demasiados intentos fallidos. Intente de nuevo en ${minutos} minuto(s)`,
                { minutos },
                { 'Retry-After': String(bloqueo.segundosRestantes) }
            );
        }

        const cuenta = await usuarioModel.buscarCredenciales(correoIntento);
        const valida = await bcrypt.compare(String(datos.contrasena), cuenta ? cuenta.contrasenaHash : obtenerHashSenuelo());
        if (!cuenta || !valida) {
            await auditoria.registrar({ accion: ACCIONES.LOGIN_FALLIDO, idUsuario: cuenta ? cuenta.idUsuario : null, correo: correoIntento, ip });
            throw new ErrorNegocio(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos');
        }
        if (cuenta.estado !== 'ACTIVO' || cuenta.estadoRol !== 'ACTIVO') {
            throw new ErrorNegocio(403, 'CUENTA_INACTIVA', 'Su cuenta está inactiva. Comuníquese con el consultorio');
        }

        const token = jwt.sign({ sub: cuenta.idUsuario, ver: cuenta.versionSesion }, secreto(), {
            algorithm: 'HS256',
            expiresIn: process.env.JWT_EXPIRES_IN || '8h',
            jwtid: crypto.randomUUID(),
        });
        const [usuario, permisos] = await Promise.all([
            usuarioModel.buscarPorId(cuenta.idUsuario),
            permisoModel.nombresPorRol(cuenta.idRol),
        ]);
        await auditoria.registrar({ accion: ACCIONES.LOGIN_OK, idUsuario: cuenta.idUsuario, correo: correoIntento, ip });

        return {
            token,
            expiraEn: isoBogota(new Date(jwt.decode(token).exp * 1000)),
            usuario: {
                idUsuario: usuario.idUsuario,
                nombre: usuario.nombre,
                apellido: usuario.apellido,
                correo: usuario.correo,
                idRol: usuario.idRol,
                nombreRol: usuario.nombreRol,
                permisos,
            },
        };
    }

    // ------------------------------------------------------------------ HU-21 · registro de paciente

    async registrarPaciente(datos = {}, { ip = null } = {}) {
        const validador = validarContrasenaNueva(usuarioService.validarDatosPersonales(new Validador(), datos), datos);
        if (datos.autorizaDatosSensibles !== true) {
            validador.agregar('autorizaDatosSensibles', 'Debe autorizar el tratamiento de sus datos sensibles (Ley 1581 de 2012)');
        }
        validador.validar();

        const limpios = usuarioService.normalizar(datos);
        await usuarioService.verificarDuplicados(limpios);
        const idRol = await rolModel.idPorNombre(ROL_PACIENTE); // el rol nunca viene del cliente
        const contrasenaHash = await bcrypt.hash(String(datos.contrasena), COSTO_BCRYPT);

        const { idUsuario, idPaciente } = await db.transaccion(async (tx) => {
            const id = await usuarioModel.crear({ ...limpios, idRol, contrasenaHash }, tx);
            const ficha = await pacienteModel.crearFichaMinima(id, tx);
            return { idUsuario: id, idPaciente: ficha };
        });
        await auditoria.registrar({
            accion: ACCIONES.REGISTRO_PACIENTE, idUsuario, correo: limpios.correo, entidad: 'PACIENTE', idEntidad: idPaciente, ip,
        });

        const [usuario, paciente] = await Promise.all([usuarioModel.buscarPorId(idUsuario), pacienteModel.buscarPorUsuario(idUsuario)]);
        return { usuario, paciente };
    }

    // ------------------------------------------------------------------ HU-22 · cerrar sesión

    async cerrarSesion(actor, { ip = null } = {}) {
        await usuarioModel.incrementarVersionSesion(actor.idUsuario);
        await auditoria.registrar({ accion: ACCIONES.LOGOUT, idUsuario: actor.idUsuario, correo: actor.correo, ip });
        return { sesionCerrada: true };
    }

    // ------------------------------------------------------------------ HU-23 · recuperar contraseña

    /** Siempre responde lo mismo; solo envía el enlace si la cuenta existe y está activa (caso límite). */
    async solicitarRecuperacion(datos = {}, { ip = null } = {}) {
        new Validador().email('correo', datos.correo, { max: 100 }).validar();
        const correoSolicitud = normalizarCorreo(datos.correo);
        const respuesta = { mensaje: MENSAJE_RECUPERACION };

        const cuenta = await usuarioModel.buscarCredenciales(correoSolicitud);
        if (!cuenta || cuenta.estado !== 'ACTIVO' || cuenta.estadoRol !== 'ACTIVO') return respuesta;

        const token = crypto.randomBytes(32).toString('base64url');
        await db.transaccion(async (tx) => {
            await tokenModel.anularPendientes(cuenta.idUsuario, tx);
            await tokenModel.crear({ idUsuario: cuenta.idUsuario, tokenHash: sha256(token), vigenciaMinutos: VIGENCIA_RECUPERACION_MIN }, tx);
        });

        const base = (process.env.FRONTEND_URL || 'http://localhost:5500').replace(/\/+$/, '');
        await this.#enviarSinFallar({
            para: cuenta.correo,
            asunto: 'DentalCare · Restablecer tu contraseña',
            texto:
                'Recibimos una solicitud para restablecer la contraseña de tu cuenta.\n\n' +
                `Abre este enlace (vale 1 hora y un solo uso):\n${base}/restablecer.html?token=${token}\n\n` +
                'Si no la pediste, ignora este mensaje: tu contraseña no cambiará.',
        });
        await auditoria.registrar({ accion: ACCIONES.SOLICITUD_RECUPERACION, idUsuario: cuenta.idUsuario, correo: correoSolicitud, ip });
        return respuesta;
    }

    /** Cambia la contraseña con el enlace (FR-009), cierra todas las sesiones y confirma por correo (FR-010). */
    async restablecerContrasena(datos = {}, { ip = null } = {}) {
        validarContrasenaNueva(new Validador().texto('token', datos.token, { max: 200 }), datos).validar();
        const contrasenaHash = await bcrypt.hash(String(datos.contrasena), COSTO_BCRYPT);

        const idUsuario = await db.transaccion(async (tx) => {
            const enlace = await tokenModel.buscarPorHash(sha256(String(datos.token)), tx, { bloquear: true });
            if (!enlace || enlace.estadoUsuario !== 'ACTIVO') {
                throw new ErrorNegocio(409, 'ENLACE_INVALIDO', 'El enlace de recuperación no es válido; solicite uno nuevo');
            }
            if (enlace.usado) {
                throw new ErrorNegocio(409, 'ENLACE_USADO', 'El enlace de recuperación ya se usó; solicite uno nuevo');
            }
            if (enlace.vencido) {
                throw new ErrorNegocio(409, 'ENLACE_VENCIDO', 'El enlace de recuperación venció (vale 1 hora); solicite uno nuevo');
            }
            await usuarioModel.actualizarContrasena(enlace.idUsuario, contrasenaHash, tx); // también cierra las sesiones
            await tokenModel.marcarUsado(enlace.idToken, tx);
            return enlace.idUsuario;
        });

        const usuario = await usuarioModel.buscarPorId(idUsuario);
        await this.#enviarSinFallar({
            para: usuario.correo,
            asunto: 'DentalCare · Tu contraseña fue cambiada',
            texto:
                'La contraseña de tu cuenta se cambió correctamente y se cerraron tus sesiones abiertas.\n\n' +
                'Si no fuiste tú, comunícate de inmediato con el consultorio.',
        });
        await auditoria.registrar({ accion: ACCIONES.CAMBIO_CONTRASENA, idUsuario, correo: usuario.correo, ip });
        return { contrasenaActualizada: true };
    }

    // ------------------------------------------------------------------ privados

    /** Un fallo de envío no revierte la operación (R-06); se informa en la consola de errores. */
    async #enviarSinFallar(mensaje) {
        try {
            await correo.enviar(mensaje);
        } catch (error) {
            if (process.env.NODE_ENV !== 'test') console.error(`[correo] No se pudo enviar "${mensaje.asunto}": ${error.message}`);
        }
    }
}

module.exports = new AuthService();
module.exports.MENSAJE_RECUPERACION = MENSAJE_RECUPERACION;
