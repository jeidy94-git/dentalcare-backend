/**
 * Reglas de auth.service con modelos, bitácora y correo simulados (sin MySQL).
 * Spec 003 · HU-20..HU-23 · RN-06 · RNF-SEG-02/03/05.
 */
jest.mock('../../src/models/usuario.model');
jest.mock('../../src/models/rol.model');
jest.mock('../../src/models/permiso.model');
jest.mock('../../src/models/paciente.model');
jest.mock('../../src/models/token-recuperacion.model');
jest.mock('../../src/services/auditoria.service', () => ({
    ACCIONES: jest.requireActual('../../src/services/auditoria.service').ACCIONES,
    registrar: jest.fn(),
    estadoBloqueo: jest.fn(),
}));
jest.mock('../../src/services/correo.service', () => ({ enviar: jest.fn() }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const usuarioModel = require('../../src/models/usuario.model');
const rolModel = require('../../src/models/rol.model');
const permisoModel = require('../../src/models/permiso.model');
const pacienteModel = require('../../src/models/paciente.model');
const tokenModel = require('../../src/models/token-recuperacion.model');
const auditoria = require('../../src/services/auditoria.service');
const correo = require('../../src/services/correo.service');
const db = require('../../src/config/database');
const authService = require('../../src/services/auth.service');

const TX = { ejecutarConsulta: jest.fn() };
const CLAVE = 'Correcta2026';
const HASH = bcrypt.hashSync(CLAVE, 4);
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');

const credenciales = (extra = {}) => ({
    idUsuario: 1, correo: 'admin@dentalcare.com', contrasenaHash: HASH, estado: 'ACTIVO', versionSesion: 3, idRol: 1, estadoRol: 'ACTIVO', ...extra,
});
const USUARIO = {
    idUsuario: 1, nombre: 'Laura', apellido: 'Gómez', correo: 'admin@dentalcare.com', idRol: 1, nombreRol: 'ADMINISTRADOR',
    estado: 'ACTIVO', tipoDocumento: 'CC', numeroDocumento: '1', celular: '3000000000', direccion: 'x', ciudad: 'y',
};
const REGISTRO = {
    nombre: 'Mariana', apellido: 'Zapata', correo: 'Mariana.Zapata@Outlook.com', tipoDocumento: 'CC', numeroDocumento: '1036000108',
    celular: '3001110008', direccion: 'Calle 30 # 40-50', ciudad: 'Rionegro', contrasena: 'Paciente2026*', confirmacion: 'Paciente2026*',
    autorizaDatosSensibles: true,
};
const CONTEXTO = { ip: '127.0.0.1' };

const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const accionesAuditadas = () => auditoria.registrar.mock.calls.map(([e]) => e.accion);

beforeEach(() => {
    jest.resetAllMocks();
    process.env.FRONTEND_URL = 'http://localhost:5500';
    db.transaccion.mockImplementation(async (cb) => cb(TX));
    auditoria.estadoBloqueo.mockResolvedValue({ bloqueado: false });
    usuarioModel.buscarCredenciales.mockResolvedValue(credenciales());
    usuarioModel.buscarPorId.mockResolvedValue(USUARIO);
    usuarioModel.buscarDuplicados.mockResolvedValue({ correo: false, numeroDocumento: false, celular: false });
    usuarioModel.crear.mockResolvedValue(30);
    permisoModel.nombresPorRol.mockResolvedValue(['roles.ver', 'usuarios.ver']);
    rolModel.idPorNombre.mockResolvedValue(4);
    pacienteModel.crearFichaMinima.mockResolvedValue(9);
    pacienteModel.buscarPorUsuario.mockResolvedValue({ idPaciente: 9, idUsuario: 30, autorizaDatosSensibles: true, estado: 'ACTIVO' });
    correo.enviar.mockResolvedValue({ modo: 'consola' });
});

// ---------------------------------------------------------------- US1 · HU-20
describe('US1 · iniciarSesion (HU-20)', () => {
    test('HU-20 esc.1 / FR-001: credenciales válidas -> JWT con sub y ver, usuario con permisos y LOGIN_OK', async () => {
        const r = await authService.iniciarSesion({ correo: ' ADMIN@dentalcare.com ', contrasena: CLAVE }, CONTEXTO);
        const carga = jwt.verify(r.token, process.env.JWT_SECRET);
        expect(carga).toMatchObject({ sub: 1, ver: 3 });
        expect(carga.jti).toEqual(expect.any(String));
        expect(carga.exp - carga.iat).toBe(3600); // JWT_EXPIRES_IN=1h en pruebas (8 h en producción, RNF-SEG-03)
        expect(r.expiraEn).toMatch(/-05:00$/);
        expect(r.usuario).toMatchObject({ idUsuario: 1, nombreRol: 'ADMINISTRADOR', permisos: ['roles.ver', 'usuarios.ver'] });
        expect(usuarioModel.buscarCredenciales).toHaveBeenCalledWith('admin@dentalcare.com');
        expect(accionesAuditadas()).toEqual(['LOGIN_OK']);
        expect(JSON.stringify(r)).not.toMatch(/contrasena|\$2[aby]\$/i); // RNF-SEG-02
    });

    test('HU-20 esc.2 / FR-002: contraseña incorrecta -> 401 CREDENCIALES_INVALIDAS y LOGIN_FALLIDO', async () => {
        const error = await authService.iniciarSesion({ correo: 'admin@dentalcare.com', contrasena: 'Otra2026' }, CONTEXTO).catch((e) => e);
        expect(error).toMatchObject({ status: 401, codigo: 'CREDENCIALES_INVALIDAS', message: 'Correo o contraseña incorrectos' });
        expect(auditoria.registrar).toHaveBeenCalledWith(
            expect.objectContaining({ accion: 'LOGIN_FALLIDO', correo: 'admin@dentalcare.com', idUsuario: 1, ip: '127.0.0.1' })
        );
    });

    test('HU-20 esc.2: correo inexistente -> el mismo 401 y mensaje (no revela qué correos existen)', async () => {
        usuarioModel.buscarCredenciales.mockResolvedValue(null);
        const error = await authService.iniciarSesion({ correo: 'nadie@x.co', contrasena: CLAVE }, CONTEXTO).catch((e) => e);
        expect(error).toMatchObject({ status: 401, codigo: 'CREDENCIALES_INVALIDAS', message: 'Correo o contraseña incorrectos' });
        expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'LOGIN_FALLIDO', idUsuario: null, correo: 'nadie@x.co' }));
    });

    test('HU-20 esc.3 / FR-002: cuenta o rol inactivos con la contraseña correcta -> 403 CUENTA_INACTIVA', async () => {
        usuarioModel.buscarCredenciales.mockResolvedValue(credenciales({ estado: 'INACTIVO' }));
        const error = await authService.iniciarSesion({ correo: 'admin@dentalcare.com', contrasena: CLAVE }, CONTEXTO).catch((e) => e);
        expect(error).toMatchObject({ status: 403, codigo: 'CUENTA_INACTIVA', message: 'Su cuenta está inactiva. Comuníquese con el consultorio' });
        usuarioModel.buscarCredenciales.mockResolvedValue(credenciales({ estadoRol: 'INACTIVO' }));
        await rechaza(authService.iniciarSesion({ correo: 'admin@dentalcare.com', contrasena: CLAVE }, CONTEXTO), 403, 'CUENTA_INACTIVA');
    });

    test('HU-20 esc.4 / FR-003 / RNF-SEG-05: correo bloqueado -> 429 con Retry-After, sin comparar la contraseña', async () => {
        auditoria.estadoBloqueo.mockResolvedValue({ bloqueado: true, segundosRestantes: 600 });
        const error = await authService.iniciarSesion({ correo: 'admin@dentalcare.com', contrasena: CLAVE }, CONTEXTO).catch((e) => e);
        expect(error).toMatchObject({ status: 429, codigo: 'CUENTA_BLOQUEADA', detalles: { minutos: 10 }, cabeceras: { 'Retry-After': '600' } });
        expect(usuarioModel.buscarCredenciales).not.toHaveBeenCalled();
        expect(auditoria.registrar).not.toHaveBeenCalled(); // el intento bloqueado no alarga el bloqueo
    });

    test('FR-001: sin correo o contraseña -> 422', async () => {
        const error = await authService.iniciarSesion({}, CONTEXTO).catch((e) => e);
        expect(error).toMatchObject({ status: 422 });
        expect(Object.keys(error.detalles).sort()).toEqual(['contrasena', 'correo']);
    });
});

// ---------------------------------------------------------------- US2 · HU-21
describe('US2 · registrarPaciente (HU-21)', () => {
    test('HU-21 esc.1 / FR-004 / FR-006: crea USUARIO PACIENTE y su ficha en una transacción', async () => {
        const r = await authService.registrarPaciente({ ...REGISTRO, idRol: 1 }, CONTEXTO);
        const guardado = usuarioModel.crear.mock.calls[0][0];
        expect(guardado).toMatchObject({ idRol: 4, correo: 'mariana.zapata@outlook.com', nombre: 'Mariana' });
        expect(await bcrypt.compare('Paciente2026*', guardado.contrasenaHash)).toBe(true);
        expect(usuarioModel.crear.mock.calls[0][1]).toBe(TX);
        expect(pacienteModel.crearFichaMinima).toHaveBeenCalledWith(30, TX);
        expect(accionesAuditadas()).toEqual(['REGISTRO_PACIENTE']);
        expect(r).toEqual({ usuario: USUARIO, paciente: expect.objectContaining({ idPaciente: 9, autorizaDatosSensibles: true }) });
    });

    test('HU-21 esc.2 / RN-06 / FR-005: contraseña corta o sin mayúscula -> 422 indicando la regla', async () => {
        for (const contrasena of ['Corta1', 'sinmayuscula2026']) {
            const error = await authService.registrarPaciente({ ...REGISTRO, contrasena, confirmacion: contrasena }, CONTEXTO).catch((e) => e);
            expect(error).toMatchObject({ status: 422 });
            expect(error.detalles.contrasena).toEqual(expect.any(String));
        }
    });

    test('FR-005: la confirmación debe coincidir -> 422 confirmacion', async () => {
        const error = await authService.registrarPaciente({ ...REGISTRO, confirmacion: 'Otra2026*' }, CONTEXTO).catch((e) => e);
        expect(error.detalles).toHaveProperty('confirmacion');
    });

    test('FR-004 (Ley 1581): sin autorización de datos sensibles, o distinta de true -> 422', async () => {
        for (const autorizaDatosSensibles of [undefined, false, 'true']) {
            const error = await authService.registrarPaciente({ ...REGISTRO, autorizaDatosSensibles }, CONTEXTO).catch((e) => e);
            expect(error).toMatchObject({ status: 422 });
            expect(error.detalles).toHaveProperty('autorizaDatosSensibles');
        }
        expect(usuarioModel.crear).not.toHaveBeenCalled();
    });

    test('HU-21 esc.3 / FR-005: correo o documento ya registrado -> 409 DUPLICADO', async () => {
        usuarioModel.buscarDuplicados.mockResolvedValue({ correo: true, numeroDocumento: true, celular: false });
        await rechaza(authService.registrarPaciente(REGISTRO, CONTEXTO), 409, 'DUPLICADO');
        expect(db.transaccion).not.toHaveBeenCalled();
    });
});

// ---------------------------------------------------------------- US3 · HU-22
describe('US3 · cerrarSesion (HU-22)', () => {
    test('HU-22 esc.1 / FR-007: incrementa la versión de sesión y registra LOGOUT', async () => {
        expect(await authService.cerrarSesion({ idUsuario: 16, correo: 'andres.galvis@gmail.com' }, CONTEXTO)).toEqual({ sesionCerrada: true });
        expect(usuarioModel.incrementarVersionSesion).toHaveBeenCalledWith(16);
        expect(accionesAuditadas()).toEqual(['LOGOUT']);
    });
});

// ---------------------------------------------------------------- US4 · HU-23
describe('US4 · recuperación de contraseña (HU-23)', () => {
    const MENSAJE = 'Si el correo corresponde a una cuenta activa, recibirá un enlace para restablecer la contraseña';

    test('HU-23 esc.1 / FR-008 / RN-06: cuenta activa -> token hasheado (1 h), pendientes anulados y enlace por correo', async () => {
        const r = await authService.solicitarRecuperacion({ correo: 'ADMIN@dentalcare.com' }, CONTEXTO);
        expect(r).toEqual({ mensaje: MENSAJE });
        expect(tokenModel.anularPendientes).toHaveBeenCalledWith(1, TX);
        const { tokenHash, vigenciaMinutos, idUsuario } = tokenModel.crear.mock.calls[0][0];
        expect({ idUsuario, vigenciaMinutos }).toEqual({ idUsuario: 1, vigenciaMinutos: 60 });
        const { para, texto } = correo.enviar.mock.calls[0][0];
        expect(para).toBe('admin@dentalcare.com');
        const token = texto.match(/restablecer\.html\?token=([A-Za-z0-9_-]+)/)[1];
        expect(texto).toContain('http://localhost:5500/restablecer.html?token=');
        expect(sha256(token)).toBe(tokenHash); // solo se guarda el hash
        expect(JSON.stringify(r)).not.toContain(token); // el token no viaja en la respuesta
        expect(accionesAuditadas()).toEqual(['SOLICITUD_RECUPERACION']);
    });

    test('Caso límite: cuenta inactiva o inexistente -> el mismo mensaje, sin enlace ni correo', async () => {
        for (const valor of [credenciales({ estado: 'INACTIVO' }), null]) {
            usuarioModel.buscarCredenciales.mockResolvedValue(valor);
            expect(await authService.solicitarRecuperacion({ correo: 'x@x.co' }, CONTEXTO)).toEqual({ mensaje: MENSAJE });
        }
        expect(tokenModel.crear).not.toHaveBeenCalled();
        expect(correo.enviar).not.toHaveBeenCalled();
    });

    test('FR-008: si el envío falla, la respuesta sigue siendo la genérica', async () => {
        correo.enviar.mockRejectedValue(new Error('SMTP caído'));
        expect(await authService.solicitarRecuperacion({ correo: 'admin@dentalcare.com' }, CONTEXTO)).toEqual({ mensaje: MENSAJE });
    });

    test('FR-008: correo vacío -> 422', async () => {
        await rechaza(authService.solicitarRecuperacion({}, CONTEXTO), 422, 'VALIDACION');
    });

    const TOKEN = 'token-de-prueba_123';
    const vigente = (extra = {}) => ({ idToken: 5, idUsuario: 1, usado: false, vencido: false, estadoUsuario: 'ACTIVO', ...extra });

    test('HU-23 esc.2 / FR-009 / FR-010: enlace vigente -> nueva contraseña, enlace usado, sesiones cerradas y correo de confirmación', async () => {
        tokenModel.buscarPorHash.mockResolvedValue(vigente());
        const r = await authService.restablecerContrasena({ token: TOKEN, contrasena: 'Nueva2026', confirmacion: 'Nueva2026' }, CONTEXTO);
        expect(r).toEqual({ contrasenaActualizada: true });
        expect(tokenModel.buscarPorHash).toHaveBeenCalledWith(sha256(TOKEN), TX, { bloquear: true });
        const [id, hash, ejecutor] = usuarioModel.actualizarContrasena.mock.calls[0];
        expect([id, ejecutor]).toEqual([1, TX]);
        expect(await bcrypt.compare('Nueva2026', hash)).toBe(true);
        expect(tokenModel.marcarUsado).toHaveBeenCalledWith(5, TX);
        expect(correo.enviar).toHaveBeenCalledWith(expect.objectContaining({ para: 'admin@dentalcare.com' }));
        expect(accionesAuditadas()).toEqual(['CAMBIO_CONTRASENA']);
    });

    test('HU-23 esc.3 / FR-009: la confirmación no coincide o no cumple la política -> 422 (sin buscar el enlace)', async () => {
        await rechaza(authService.restablecerContrasena({ token: TOKEN, contrasena: 'Nueva2026', confirmacion: 'Otra2026' }, CONTEXTO), 422, 'VALIDACION');
        await rechaza(authService.restablecerContrasena({ token: TOKEN, contrasena: 'corta', confirmacion: 'corta' }, CONTEXTO), 422, 'VALIDACION');
        expect(tokenModel.buscarPorHash).not.toHaveBeenCalled();
    });

    test('HU-23 esc.3 / RN-06: enlace inexistente, usado, vencido o de cuenta inactiva -> 409 con el motivo', async () => {
        const datos = { token: TOKEN, contrasena: 'Nueva2026', confirmacion: 'Nueva2026' };
        const casos = [
            [null, 'ENLACE_INVALIDO'],
            [vigente({ estadoUsuario: 'INACTIVO' }), 'ENLACE_INVALIDO'],
            [vigente({ usado: true }), 'ENLACE_USADO'],
            [vigente({ vencido: true }), 'ENLACE_VENCIDO'],
        ];
        for (const [valor, codigo] of casos) {
            tokenModel.buscarPorHash.mockResolvedValue(valor);
            await rechaza(authService.restablecerContrasena(datos, CONTEXTO), 409, codigo);
        }
        expect(usuarioModel.actualizarContrasena).not.toHaveBeenCalled();
    });
});
