/**
 * API /api/v1/auth contra MySQL real (dentalcare_test) · spec 003 · HU-20..HU-23.
 * El correo corre en modo consola: los mensajes (y el token de recuperación) se leen de la bandeja en memoria.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const correo = require('../../src/services/correo.service');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { CONTRASENAS, iniciarSesion } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ADMIN = 'admin@dentalcare.com';
const ANDRES = 'andres.galvis@gmail.com';
const CAROLINA = 'carolina.villa@hotmail.com';
const SOFIA = 'dra.sofia@dentalcare.com'; // especialista INACTIVA de la semilla
const MENSAJE_GENERICO = 'Si el correo corresponde a una cuenta activa, recibirá un enlace para restablecer la contraseña';

const post = (ruta, cuerpo, token) => {
    const r = request(app).post(`/api/v1/auth${ruta}`);
    if (token) r.set('Authorization', `Bearer ${token}`);
    return r.send(cuerpo);
};
const yo = (token) => request(app).get('/api/v1/usuarios/me').set('Authorization', `Bearer ${token}`);
const login = (correoUsuario, contrasena) => iniciarSesion(app, correoUsuario, contrasena);
const acciones = async (correoUsuario) =>
    (await db.ejecutarConsulta('SELECT accion FROM LOG_AUDITORIA WHERE correo = ? ORDER BY id_log', [correoUsuario])).map((f) => f.accion);
const tokenDelCorreo = (mensaje) => mensaje.texto.match(/restablecer\.html\?token=([A-Za-z0-9_-]+)/)[1];

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 · HU-20
describe('US1 · POST /auth/login (HU-20)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-20 esc.1 / FR-001: credenciales válidas -> token que funciona y usuario con permisos', async () => {
        const res = await login(ADMIN, CONTRASENAS.ADMINISTRADOR);
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(res.body.data.usuario).toMatchObject({ idUsuario: 1, nombreRol: 'ADMINISTRADOR' });
        expect(res.body.data.usuario.permisos).toContain('roles.ver');
        expect(JSON.stringify(res.body)).not.toMatch(/contrasena|\$2[aby]\$/i);
        expect((await yo(res.body.data.token)).status).toBe(200);
        expect(await acciones(ADMIN)).toContain('LOGIN_OK');
    });

    test('FR-001: el correo no distingue mayúsculas', async () => {
        expect((await login('ADMIN@DentalCare.com', CONTRASENAS.ADMINISTRADOR)).status).toBe(200);
    });

    test('HU-20 esc.2 / FR-002: contraseña incorrecta o correo inexistente -> el mismo 401', async () => {
        for (const [c, clave] of [[ADMIN, 'Equivocada2026'], ['nadie@dentalcare.com', 'Equivocada2026']]) {
            const res = await login(c, clave);
            esperarError(res, 401, 'CREDENCIALES_INVALIDAS');
            expect(res.body.error.message).toBe('Correo o contraseña incorrectos');
        }
    });

    test('HU-20 esc.3 / FR-002: cuenta desactivada -> 403 con el mensaje de la spec', async () => {
        const res = await login(SOFIA, CONTRASENAS.ESPECIALISTA);
        esperarError(res, 403, 'CUENTA_INACTIVA');
        expect(res.body.error.message).toBe('Su cuenta está inactiva. Comuníquese con el consultorio');
    });

    test('HU-20 esc.4 / FR-003 / RNF-SEG-05: 5 fallos en 15 min bloquean el correo 15 min (429 + Retry-After)', async () => {
        for (let i = 0; i < 5; i += 1) esperarError(await login(CAROLINA, 'Equivocada2026'), 401, 'CREDENCIALES_INVALIDAS');

        const bloqueado = await login(CAROLINA, CONTRASENAS.PACIENTE); // aun con la contraseña correcta
        esperarError(bloqueado, 429, 'CUENTA_BLOQUEADA');
        const segundos = Number(bloqueado.headers['retry-after']);
        expect(segundos).toBeGreaterThan(14 * 60);
        expect(segundos).toBeLessThanOrEqual(15 * 60);
        expect(bloqueado.body.error.details.minutos).toBe(15);

        // Pasados los 15 minutos (se envejecen los fallos en la bitácora) vuelve a entrar.
        await db.ejecutarConsulta(
            "UPDATE LOG_AUDITORIA SET created_at = created_at - INTERVAL 16 MINUTE WHERE correo = ? AND accion = 'LOGIN_FALLIDO'",
            [CAROLINA]
        );
        expect((await login(CAROLINA, CONTRASENAS.PACIENTE)).status).toBe(200);
    });

    test('RNF-SEG-05: un ingreso exitoso reinicia el conteo de fallos', async () => {
        for (let i = 0; i < 4; i += 1) await login(ANDRES, 'Equivocada2026');
        expect((await login(ANDRES, CONTRASENAS.PACIENTE)).status).toBe(200);
        for (let i = 0; i < 4; i += 1) esperarError(await login(ANDRES, 'Equivocada2026'), 401, 'CREDENCIALES_INVALIDAS');
    });

    test('FR-001: sin datos -> 422', async () => {
        esperarError(await post('/login', {}), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US2 · HU-21
describe('US2 · POST /auth/registro (HU-21)', () => {
    beforeAll(recrearBaseDePruebas);

    const NUEVO = {
        nombre: 'Mariana', apellido: 'Zapata', correo: 'Mariana.Zapata@outlook.com', tipoDocumento: 'CC', numeroDocumento: '1036000108',
        celular: '3001110008', direccion: 'Calle 30 # 40-50', ciudad: 'Rionegro', contrasena: 'Paciente2026*', confirmacion: 'Paciente2026*',
        autorizaDatosSensibles: true,
    };

    test('HU-21 esc.1 / FR-004 / FR-006: crea el usuario PACIENTE y su ficha; luego puede iniciar sesión', async () => {
        const res = await post('/registro', { ...NUEVO, idRol: 1 }); // el rol enviado se ignora
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data.usuario).toMatchObject({ correo: 'mariana.zapata@outlook.com', nombreRol: 'PACIENTE', estado: 'ACTIVO' });
        expect(res.body.data.paciente).toMatchObject({ autorizaDatosSensibles: true, estado: 'ACTIVO' });
        expect(res.body.data.paciente.fechaAutorizacion).toMatch(/-05:00$/);
        expect(JSON.stringify(res.body)).not.toMatch(/contrasena|\$2[aby]\$|token/i);

        const [ficha] = await db.ejecutarConsulta('SELECT autoriza_datos_sensibles FROM PACIENTE WHERE id_usuario = ?', [
            res.body.data.usuario.idUsuario,
        ]);
        expect(ficha.autoriza_datos_sensibles).toBe(1);
        expect(await acciones('mariana.zapata@outlook.com')).toEqual(['REGISTRO_PACIENTE']);
        expect((await login('mariana.zapata@outlook.com', 'Paciente2026*')).status).toBe(200);
    });

    test('HU-21 esc.2 / RN-06 / FR-005: contraseña corta o sin mayúscula -> 422 indicando la regla', async () => {
        for (const contrasena of ['Corta1', 'sinmayuscula2026']) {
            const res = await post('/registro', { ...NUEVO, correo: 'otra@x.co', numeroDocumento: '55555', celular: '3109990000', contrasena, confirmacion: contrasena });
            esperarError(res, 422, 'VALIDACION');
            expect(res.body.error.details.contrasena).toEqual(expect.any(String));
        }
    });

    test('HU-21 esc.3 / FR-005: correo o documento ya registrado -> 409 indicando cuál', async () => {
        const correoRepetido = await post('/registro', { ...NUEVO, correo: ANDRES, numeroDocumento: '55556', celular: '3109990001' });
        esperarError(correoRepetido, 409, 'DUPLICADO');
        expect(Object.keys(correoRepetido.body.error.details)).toEqual(['correo']);
        const documento = await post('/registro', { ...NUEVO, correo: 'otro@x.co', numeroDocumento: '1036000101', celular: '3109990002' });
        expect(Object.keys(documento.body.error.details)).toEqual(['numeroDocumento']);
    });

    test('FR-004 (Ley 1581) / FR-005: sin autorización o con la confirmación distinta -> 422', async () => {
        const sinAutorizacion = await post('/registro', { ...NUEVO, correo: 'x1@x.co', autorizaDatosSensibles: false });
        expect(sinAutorizacion.body.error.details).toHaveProperty('autorizaDatosSensibles');
        const confirmacion = await post('/registro', { ...NUEVO, correo: 'x2@x.co', confirmacion: 'Distinta2026*' });
        expect(confirmacion.body.error.details).toHaveProperty('confirmacion');
    });
});

// ---------------------------------------------------------------- US3 · HU-22
describe('US3 · POST /auth/logout (HU-22)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-22 esc.1-2 / FR-007: cierra la sesión y el mismo token ya no sirve (401); un login nuevo sí', async () => {
        const { token } = (await login(ANDRES, CONTRASENAS.PACIENTE)).body.data;
        expect((await yo(token)).status).toBe(200);

        const res = await post('/logout', {}, token);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ok: true, data: { sesionCerrada: true }, meta: null, error: null });
        esperarError(await yo(token), 401, 'SESION_CERRADA');
        expect(await acciones(ANDRES)).toContain('LOGOUT');

        const nuevo = (await login(ANDRES, CONTRASENAS.PACIENTE)).body.data.token;
        expect((await yo(nuevo)).status).toBe(200);
    });

    test('RNF-SEG-03: logout sin token -> 401', async () => {
        esperarError(await post('/logout', {}), 401, 'TOKEN_REQUERIDO');
    });
});

// ---------------------------------------------------------------- US4 · HU-23
describe('US4 · POST /auth/recuperar y /auth/restablecer (HU-23)', () => {
    beforeAll(recrearBaseDePruebas);
    beforeEach(() => correo.vaciarBandeja());

    const pedirEnlace = async (c) => {
        const res = await post('/recuperar', { correo: c });
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({ mensaje: MENSAJE_GENERICO });
        return res;
    };

    test('HU-23 esc.1 / FR-008: cuenta activa -> enlace por correo (no en la respuesta)', async () => {
        const res = await pedirEnlace(ANDRES);
        const [mensaje] = correo.bandeja();
        expect(mensaje.para).toBe(ANDRES);
        expect(mensaje.texto).toContain('http://localhost:5500/restablecer.html?token=');
        expect(JSON.stringify(res.body)).not.toContain(tokenDelCorreo(mensaje));
        expect(await acciones(ANDRES)).toContain('SOLICITUD_RECUPERACION');
    });

    test('HU-23 esc.2 / FR-009 / FR-010: nueva contraseña, sesiones anteriores cerradas y correo de confirmación', async () => {
        const viejo = (await login(ANDRES, CONTRASENAS.PACIENTE)).body.data.token;
        await pedirEnlace(ANDRES);
        const token = tokenDelCorreo(correo.bandeja()[0]);

        const res = await post('/restablecer', { token, contrasena: 'NuevaClave2026', confirmacion: 'NuevaClave2026' });
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual({ contrasenaActualizada: true });

        expect(correo.bandeja()[1]).toMatchObject({ para: ANDRES, asunto: expect.stringMatching(/contraseña/i) });
        esperarError(await yo(viejo), 401, 'SESION_CERRADA');
        esperarError(await login(ANDRES, CONTRASENAS.PACIENTE), 401, 'CREDENCIALES_INVALIDAS');
        expect((await login(ANDRES, 'NuevaClave2026')).status).toBe(200);
        expect(await acciones(ANDRES)).toContain('CAMBIO_CONTRASENA');

        // HU-23 esc.3 / RN-06: un solo uso
        esperarError(await post('/restablecer', { token, contrasena: 'OtraClave2026', confirmacion: 'OtraClave2026' }), 409, 'ENLACE_USADO');
    });

    test('HU-23 esc.3 / FR-009: la confirmación no coincide -> 422; enlace inexistente -> 409 ENLACE_INVALIDO', async () => {
        await pedirEnlace(CAROLINA);
        const token = tokenDelCorreo(correo.bandeja()[0]);
        esperarError(await post('/restablecer', { token, contrasena: 'Nueva2026', confirmacion: 'Otra2026' }), 422, 'VALIDACION');
        esperarError(await post('/restablecer', { token: 'no-existe', contrasena: 'Nueva2026', confirmacion: 'Nueva2026' }), 409, 'ENLACE_INVALIDO');
    });

    test('HU-23 esc.3 / RN-06: enlace vencido (más de 1 hora) -> 409 ENLACE_VENCIDO', async () => {
        await pedirEnlace(CAROLINA);
        const token = tokenDelCorreo(correo.bandeja()[0]);
        await db.ejecutarConsulta(
            'UPDATE TOKEN_RECUPERACION SET expira_en = CURRENT_TIMESTAMP(3) - INTERVAL 1 MINUTE WHERE id_usuario = 17 AND usado_en IS NULL'
        );
        esperarError(await post('/restablecer', { token, contrasena: 'Nueva2026', confirmacion: 'Nueva2026' }), 409, 'ENLACE_VENCIDO');
    });

    test('Caso límite: un enlace nuevo anula el anterior', async () => {
        await pedirEnlace(CAROLINA);
        await pedirEnlace(CAROLINA);
        const [primero, segundo] = correo.bandeja().map(tokenDelCorreo);
        esperarError(await post('/restablecer', { token: primero, contrasena: 'Nueva2026', confirmacion: 'Nueva2026' }), 409, 'ENLACE_USADO');
        expect((await post('/restablecer', { token: segundo, contrasena: 'Nueva2026', confirmacion: 'Nueva2026' })).status).toBe(200);
    });

    test('Caso límite: correo inexistente o cuenta inactiva -> el mismo mensaje y ningún correo enviado', async () => {
        await pedirEnlace('nadie@dentalcare.com');
        await pedirEnlace(SOFIA);
        expect(correo.bandeja()).toEqual([]);
    });
});
