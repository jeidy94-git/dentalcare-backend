/**
 * API de la spec 009 contra MySQL real (dentalcare_test) · HU-71..HU-77 · RN-17, RN-18, RN-19.
 * Semilla: historias 1 (Andrés, sin alergias) y 2 (Carolina, penicilina y látex), abiertas por Roberto
 * (especialista 1, tratante de ambos); evolución 1 de la cita 5 con su aclaración 2; odontograma de Andrés.
 * Los archivos clínicos van a un directorio temporal (ARCHIVOS_CLINICOS_DIR).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIRECTORIO = fs.mkdtempSync(path.join(os.tmpdir(), 'dentalcare-hc-api-'));
process.env.ARCHIVOS_CLINICOS_DIR = DIRECTORIO;

const request = require('supertest');
const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { insertarUsuario } = require('../helpers/usuarios');
const { proximoDiaHabil } = require('../helpers/fechas');
const { ahoraBogota, sumarDias } = require('../../src/utils/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ROBERTO = bearer(USUARIOS.ESPECIALISTA);
const ANDRES = bearer(USUARIOS.PACIENTE);
const AYER = sumarDias(ahoraBogota().fecha, -1);

const api = {
    get: (url, auth = ROBERTO) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = ROBERTO) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    put: (url, body, auth = ROBERTO) => request(app).put(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ROBERTO) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ROBERTO) => request(app).delete(`/api/v1${url}`).set(...auth),
};
const binario = (url, auth = ROBERTO) =>
    request(app).get(`/api/v1${url}`).set(...auth).buffer(true).parse((res, cb) => {
        const partes = [];
        res.on('data', (c) => partes.push(c));
        res.on('end', () => cb(null, Buffer.concat(partes)));
    });
const subir = (idHistoria, contenido, tipoMime, query = 'tipo=PANORAMICA&descripcion=Panor%C3%A1mica%20inicial', auth = ROBERTO) =>
    request(app).post(`/api/v1/historias-clinicas/${idHistoria}/archivos?${query}`).set(...auth).set('Content-Type', tipoMime).send(contenido);
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2048, 7)]);
const ANAMNESIS = { antecedentesMedicos: 'Asma leve', antecedentesOdontologicos: 'Primera consulta', alergias: 'Ibuprofeno', medicamentos: 'Salbutamol', habitos: 'No fuma' };
const EVOLUCION = (idCita, extra = {}) => ({ idCita, motivoConsulta: 'Dolor en molar', diagnostico: 'Caries de dentina', codigoCie10: 'K02.1', procedimiento: 'Obturación en resina', ...extra });

/** Cita directamente en la BD (las pasadas no se pueden agendar por la API de la 008). */
async function cita({ idPaciente = 1, idEspecialista = 1, fecha = AYER, hora = '09:00', estado = 'PENDIENTE', tratamiento = 2 } = {}) {
    const { insertId } = await db.ejecutarConsulta(
        "INSERT INTO CITA (id_paciente, id_especialista, fecha, hora_inicio, hora_fin, estado, origen) VALUES (?, ?, ?, ?, ADDTIME(?, '00:30:00'), ?, 'RECEPCION')",
        [idPaciente, idEspecialista, fecha, hora, hora, estado]
    );
    await db.ejecutarConsulta('INSERT INTO CITA_TRATAMIENTO (id_cita, id_tratamiento, precio) VALUES (?, ?, 50000)', [insertId, tratamiento]);
    return insertId;
}

/** Paciente nuevo, sin historia, con una cita pasada con el especialista (que así es su tratante). */
async function pacienteNuevo(idEspecialista = 1) {
    const idUsuario = await insertarUsuario({ idRol: 4, nombre: 'Mateo', apellido: 'Restrepo' });
    const { insertId } = await db.ejecutarConsulta(
        "INSERT INTO PACIENTE (id_usuario, autoriza_datos_sensibles, fecha_autorizacion, estado) VALUES (?, 1, NOW(3), 'ACTIVO')", [idUsuario]
    );
    await cita({ idPaciente: insertId, idEspecialista, hora: '15:00' });
    return insertId;
}

/** Especialista nuevo por la API de la 004: no es tratante de nadie. { auth, idEspecialista } */
async function otroEspecialista() {
    const res = await api.post('/especialistas', {
        nombre: 'Lucía', apellido: 'Henao', fechaNacimiento: '1990-02-02', fechaContrato: '2025-01-10', tipoDocumento: 'CC',
        numeroDocumento: '1036555001', celular: '3105555001', correo: 'lucia.henao@dentalcare.com', direccion: 'Calle 1', ciudad: 'Rionegro',
        contrasena: 'Especialista2026*', tipo: 'ODONTOLOGO', especialidad: 'Periodoncia', registroProfesional: 'RP-05-555',
    }, ADMIN);
    return { auth: bearer(res.body.data.idUsuario), idEspecialista: res.body.data.idEspecialista };
}

const bitacora = async (accion, idHistoria) =>
    Number((await db.ejecutarConsulta('SELECT COUNT(*) AS n FROM LOG_AUDITORIA WHERE accion = ? AND id_entidad = ?', [accion, idHistoria]))[0].n);

afterAll(async () => {
    await db.cerrarConexion();
    fs.rmSync(DIRECTORIO, { recursive: true, force: true });
});

// ---------------------------------------------------------------- US5 · HU-75 · RN-17
describe('US5 · consultar la historia (HU-75) y acceso restringido (RN-17)', () => {
    let LUCIA;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        LUCIA = (await otroEspecialista()).auth;
    });

    test('HU-75 esc. 1 / FR-012: el tratante ve anamnesis, alertas, evoluciones con aclaraciones, odontograma y demás secciones', async () => {
        const res = await api.get('/pacientes/1/historia-clinica');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        const h = res.body.data;
        expect(h).toMatchObject({ idHistoria: 1, paciente: { idPaciente: 1, nombre: 'Andrés' }, alertas: [], documento: 'RESERVADO' });
        expect(h.evoluciones).toHaveLength(1);
        expect(h.evoluciones[0]).toMatchObject({ idEvolucion: 1, idCita: 5, codigoCie10: 'K02.1', aclaraciones: [expect.objectContaining({ idEvolucion: 2 })] });
        expect(h.odontograma).toHaveLength(4); // 5 registros, 4 vigentes (la caries de la 36 quedó en el historial)
        expect(h).toEqual(expect.objectContaining({ archivos: [], planesTratamiento: [], consentimientos: [], actualizacionesAnamnesis: expect.any(Array) }));
    });

    test('HU-71 esc. 2 / RNF-SAF-01: las alergias salen en la cabecera de la historia y en el detalle de la cita', async () => {
        const historia = await api.get('/historias-clinicas/2', ADMIN);
        expect(historia.body.data.alertas).toEqual([{ tipo: 'ALERGIA', descripcion: 'Penicilina' }, { tipo: 'ALERGIA', descripcion: 'látex' }]);
        const detalleCita = await api.get('/citas/2', RECEPCION); // cita de Carolina
        expect(detalleCita.body.data.alertas).toEqual(historia.body.data.alertas);
    });

    test('HU-75 esc. 2 / RNF-PRI-02: la Recepcionista y el paciente -> 403', async () => {
        esperarError(await api.get('/pacientes/1/historia-clinica', RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await api.get('/historias-clinicas/1', ANDRES), 403, 'SIN_PERMISO');
    });

    test('RN-17: un especialista que no es tratante -> 403 y el intento queda en la bitácora', async () => {
        esperarError(await api.get('/historias-clinicas/1', LUCIA), 403, 'SIN_PERMISO');
        expect(await bitacora('ACCESO_DENEGADO_HISTORIA', 1)).toBe(1);
    });

    test('HU-75 esc. 3 / RNF-SEG-07 / SC-002: cada acceso queda en la bitácora con usuario', async () => {
        const antes = await bitacora('VER_HISTORIA_CLINICA', 1);
        await api.get('/historias-clinicas/1');
        await api.get('/historias-clinicas/1', ADMIN);
        expect(await bitacora('VER_HISTORIA_CLINICA', 1)).toBe(antes + 2);
        const [ultimo] = await db.ejecutarConsulta("SELECT id_usuario, entidad FROM LOG_AUDITORIA WHERE accion = 'VER_HISTORIA_CLINICA' ORDER BY id_log DESC LIMIT 1");
        expect(ultimo).toEqual({ id_usuario: USUARIOS.ADMINISTRADOR, entidad: 'HISTORIA_CLINICA' });
    });

    test('HU-75 esc. 4 / FR-014: PDF con todas las secciones y la marca «Documento reservado»', async () => {
        const res = await binario('/historias-clinicas/1/pdf');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toBe('application/pdf');
        expect(res.headers['cache-control']).toBe('no-store');
        const texto = res.body.toString('latin1');
        expect(texto.startsWith('%PDF-1.4')).toBe(true);
        expect(texto).toContain('(DOCUMENTO RESERVADO) Tj');
        expect(texto).toContain('EVOLUCIONES');
        expect(await bitacora('IMPRIMIR_HISTORIA_CLINICA', 1)).toBe(1);
        esperarError(await api.get('/historias-clinicas/1/pdf', RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await api.get('/historias-clinicas/999'), 404, 'HISTORIA_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US1 · HU-71
describe('US1 · abrir la historia con la anamnesis (HU-71)', () => {
    let idPaciente;
    let historia;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        idPaciente = await pacienteNuevo();
    });

    test('Sin historia: GET -> 404 con sugerencia de abrirla', async () => {
        const res = await api.get(`/pacientes/${idPaciente}/historia-clinica`);
        esperarError(res, 404, 'HISTORIA_NO_EXISTE');
        expect(res.body.error.details).toEqual({ sugerencia: 'abrir' });
    });

    test('La apertura la firma el especialista: el Administrador -> 403', async () => {
        esperarError(await api.post(`/pacientes/${idPaciente}/historia-clinica`, ANAMNESIS, ADMIN), 403, 'SIN_PERMISO');
    });

    test('HU-71 esc. 1 / FR-001: abre la historia con fecha y especialista, y la alerta de alergia aparece', async () => {
        const res = await api.post(`/pacientes/${idPaciente}/historia-clinica`, ANAMNESIS);
        expect(res.status).toBe(201);
        historia = res.body.data;
        expect(historia).toMatchObject({
            idPaciente, fechaApertura: ahoraBogota().fecha, especialistaApertura: { idEspecialista: 1, nombre: 'Roberto' },
            anamnesis: { alergias: 'Ibuprofeno', medicamentos: 'Salbutamol' }, alertas: [{ tipo: 'ALERGIA', descripcion: 'Ibuprofeno' }],
        });
        expect(historia.actualizacionesAnamnesis).toHaveLength(1);
        expect(await bitacora('ABRIR_HISTORIA_CLINICA', historia.idHistoria)).toBe(1);
    });

    test('HU-71 esc. 3 / FR-001: una segunda apertura -> 409 con el id de la existente', async () => {
        const res = await api.post(`/pacientes/${idPaciente}/historia-clinica`, ANAMNESIS);
        esperarError(res, 409, 'HISTORIA_YA_EXISTE');
        expect(res.body.error.details).toEqual({ idHistoria: historia.idHistoria });
    });

    test('FR-003: actualizar la anamnesis guarda la versión con su autor; versión vieja -> 409; vacíos -> 422', async () => {
        const res = await api.patch(`/historias-clinicas/${historia.idHistoria}/anamnesis`, { ...ANAMNESIS, alergias: 'Ibuprofeno; penicilina', updatedAt: historia.updatedAt });
        expect(res.status).toBe(200);
        expect(res.body.data.alertas).toHaveLength(2);
        expect(res.body.data.actualizacionesAnamnesis).toHaveLength(2);
        esperarError(await api.patch(`/historias-clinicas/${historia.idHistoria}/anamnesis`, { ...ANAMNESIS, updatedAt: historia.updatedAt }), 409, 'DATOS_DESACTUALIZADOS');
        esperarError(await api.patch(`/historias-clinicas/${historia.idHistoria}/anamnesis`, { updatedAt: historia.updatedAt }), 422, 'VALIDACION');
    });

    test('Paciente inexistente -> 404', async () => {
        esperarError(await api.post('/pacientes/999/historia-clinica', ANAMNESIS), 404, 'PACIENTE_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US2 · HU-72 · US7 · HU-77
describe('US2 · evoluciones (HU-72) y consentimientos (HU-77)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-72 esc. 1 / FR-004 / FR-006: guarda la evolución con hora del servidor y la cita pasa a REALIZADA', async () => {
        const idCita = await cita();
        const res = await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(idCita));
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({ idCita, especialista: { idEspecialista: 1 }, codigoCie10: 'K02.1', citaRealizada: true });
        expect(res.body.data.fechaHora).toMatch(/-05:00$/); // hora del servidor en Bogotá
        const [fila] = await db.ejecutarConsulta('SELECT estado FROM CITA WHERE id_cita = ?', [idCita]);
        expect(fila.estado).toBe('REALIZADA');
        esperarError(await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(idCita)), 409, 'EVOLUCION_YA_REGISTRADA');
    });

    test('HU-72: cita futura, de otro paciente o cancelada -> 409; campos vacíos -> 422', async () => {
        esperarError(await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(await cita({ fecha: proximoDiaHabil(3) }))), 409, 'CITA_FUTURA');
        esperarError(await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(await cita({ idPaciente: 2, hora: '11:00' }))), 409, 'CITA_DE_OTRO_PACIENTE');
        esperarError(await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(6)), 409, 'CITA_DE_OTRO_PACIENTE'); // la 6 es de Carolina
        esperarError(await api.post('/historias-clinicas/1/evoluciones', { idCita: 5 }), 422, 'VALIDACION');
    });

    test('HU-72 esc. 3: la Recepcionista no registra (403) y el Administrador no firma evoluciones (403)', async () => {
        esperarError(await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(null), RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(null), ADMIN), 403, 'SIN_PERMISO');
    });

    test('HU-72 esc. 2 / RN-18: modificar o eliminar una evolución -> 409; se agrega una aclaración vinculada', async () => {
        const modificar = await api.put('/evoluciones/1', { diagnostico: 'Otro' });
        esperarError(modificar, 409, 'EVOLUCION_INMUTABLE');
        expect(modificar.body.error.details).toEqual({ sugerencia: 'aclaracion', ruta: '/api/v1/evoluciones/1/aclaraciones' });
        esperarError(await api.delete('/evoluciones/1'), 409, 'EVOLUCION_INMUTABLE');
        const aclaracion = await api.post('/evoluciones/2/aclaraciones', { texto: 'Se confirma la superficie oclusal tras la radiografía' });
        expect(aclaracion.status).toBe(201);
        expect(aclaracion.body.data.esAclaracionDe).toBe(1);
        const lista = await api.get('/historias-clinicas/1/evoluciones');
        expect(lista.body.data.find((e) => e.idEvolucion === 1).aclaraciones).toHaveLength(2);
        const [{ diagnostico }] = await db.ejecutarConsulta('SELECT diagnostico FROM EVOLUCION WHERE id_evolucion = 1');
        expect(diagnostico).toBe('Caries de dentina en la pieza 36');
    });

    test('HU-77 esc. 2 / RN-19: endodoncia sin consentimiento -> 409; con el consentimiento registrado, se guarda', async () => {
        const idCita = await cita({ hora: '14:00', tratamiento: 4 });
        const sin = await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(idCita, { procedimiento: 'Endodoncia de la 36' }));
        esperarError(sin, 409, 'CONSENTIMIENTO_REQUERIDO');
        expect(sin.body.error.details.tratamientos).toEqual([{ idTratamiento: 4, nombre: 'Tratamiento de conducto' }]);

        const consentimiento = await api.post('/historias-clinicas/1/consentimientos', { idTratamiento: 4, textoVersion: 'v2026.1', aceptadoPor: 'Andrés Galvis (paciente)' });
        expect(consentimiento.status).toBe(201);
        expect(consentimiento.body.data).toMatchObject({ tratamiento: { idTratamiento: 4 }, aceptadoPor: 'Andrés Galvis (paciente)', archivoUrl: null });
        expect((await api.post('/historias-clinicas/1/evoluciones', EVOLUCION(idCita, { procedimiento: 'Endodoncia de la 36' }))).status).toBe(201);
    });

    test('HU-77 esc. 1: el consentimiento con el documento firmado escaneado; uno de otra historia -> 409', async () => {
        const archivo = (await subir(1, Buffer.from('%PDF-1.4 firmado'), 'application/pdf', 'tipo=OTRO&descripcion=Consentimiento%20firmado')).body.data;
        const res = await api.post('/historias-clinicas/1/consentimientos', { idTratamiento: 5, textoVersion: 'v2026.1', aceptadoPor: 'Andrés Galvis', idArchivo: archivo.idArchivo });
        expect(res.status).toBe(201);
        expect(res.body.data.archivoUrl).toBe(`/api/v1/archivos-clinicos/${archivo.idArchivo}`);
        const otra = await api.post('/historias-clinicas/2/consentimientos', { idTratamiento: 5, textoVersion: 'v1', aceptadoPor: 'Carolina Villa', idArchivo: archivo.idArchivo });
        esperarError(otra, 409, 'ARCHIVO_DE_OTRA_HISTORIA');
        expect((await api.get('/historias-clinicas/1/consentimientos')).body.data).toHaveLength(2);
    });
});

// ---------------------------------------------------------------- US3 · HU-73
describe('US3 · odontograma (HU-73)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-73 esc. 1 / FR-007: piezas FDI con su estado vigente, color, símbolo y etiqueta', async () => {
        const res = await api.get('/historias-clinicas/1/odontograma');
        expect(res.status).toBe(200);
        const { piezas, leyenda } = res.body.data;
        expect(piezas.filter((p) => p.tipo === 'PERMANENTE').map((p) => p.pieza)).toEqual(expect.arrayContaining([11, 18, 21, 28, 31, 38, 41, 48]));
        expect(piezas.find((p) => p.pieza === 36).registros).toEqual([expect.objectContaining({ superficie: 'OCLUSAL', hallazgo: 'OBTURADO', simbolo: '■', etiqueta: 'Obturado' })]);
        expect(Object.keys(leyenda)).toHaveLength(9);
    });

    test('HU-73 esc. 2, 3 / FR-008 / RN-18: el nuevo registro reemplaza al vigente y el anterior queda en el historial', async () => {
        const res = await api.post('/historias-clinicas/1/odontograma', { pieza: 36, superficie: 'oclusal', hallazgo: 'corona' });
        expect(res.status).toBe(201);
        expect(res.body.data[0]).toMatchObject({ pieza: 36, hallazgo: 'CORONA', vigente: true, especialista: { idEspecialista: 1 } });
        const historial = (await api.get('/historias-clinicas/1/odontograma/piezas/36')).body.data.historial;
        expect(historial.map((r) => [r.hallazgo, r.vigente])).toEqual([['CORONA', true], ['OBTURADO', false], ['CARIES', false]]);
    });

    test('HU-73 esc. 4: también piezas temporales (la ficha mínima aún no tiene fecha de nacimiento, research R-05)', async () => {
        const res = await api.post('/historias-clinicas/2/odontograma', { registros: [{ pieza: 55, superficie: 'OCLUSAL', hallazgo: 'CARIES' }, { pieza: 85, superficie: 'COMPLETA', hallazgo: 'AUSENTE' }] });
        expect(res.status).toBe(201);
        expect(res.body.data).toHaveLength(2);
    });

    test('FR-009: pieza o superficie fuera de la numeración FDI -> 422; el Administrador no registra -> 403', async () => {
        esperarError(await api.post('/historias-clinicas/1/odontograma', { pieza: 19, superficie: 'OCLUSAL', hallazgo: 'CARIES' }), 422, 'VALIDACION');
        esperarError(await api.post('/historias-clinicas/1/odontograma', { pieza: 36, superficie: 'PALATINA', hallazgo: 'CARIES' }), 422, 'VALIDACION');
        esperarError(await api.get('/historias-clinicas/1/odontograma/piezas/90'), 422, 'VALIDACION');
        esperarError(await api.post('/historias-clinicas/1/odontograma', { pieza: 36, superficie: 'OCLUSAL', hallazgo: 'SANO' }, ADMIN), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US4 · HU-74
describe('US4 · radiografías e imágenes (HU-74)', () => {
    let archivo;
    beforeAll(recrearBaseDePruebas);

    test('HU-74 esc. 1 / FR-010 / FR-011: adjunta una panorámica JPG; queda listada y fuera de la carpeta pública', async () => {
        const res = await subir(1, JPG, 'image/jpeg');
        expect(res.status).toBe(201);
        archivo = res.body.data;
        expect(archivo).toMatchObject({ tipo: 'PANORAMICA', descripcion: 'Panorámica inicial', mime: 'image/jpeg', tamanoBytes: JPG.length, url: `/api/v1/archivos-clinicos/${archivo.idArchivo}` });
        expect(archivo).not.toHaveProperty('rutaPrivada');
        const [{ ruta_privada: ruta }] = await db.ejecutarConsulta('SELECT ruta_privada FROM ARCHIVO_CLINICO WHERE id_archivo = ?', [archivo.idArchivo]);
        expect(fs.readFileSync(path.join(DIRECTORIO, ruta)).equals(JPG)).toBe(true);
        expect((await api.get('/historias-clinicas/1/archivos')).body.data).toHaveLength(1);
    });

    test('HU-74 esc. 3 / RNF-PRI-04: el tratante descarga el archivo; la Recepcionista -> 403', async () => {
        const res = await binario(`/archivos-clinicos/${archivo.idArchivo}`);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toBe('image/jpeg');
        expect(res.body.equals(JPG)).toBe(true);
        esperarError(await api.get(`/archivos-clinicos/${archivo.idArchivo}`, RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await api.get('/archivos-clinicos/999'), 404, 'ARCHIVO_NO_EXISTE');
    });

    test('HU-74 esc. 2: más de 10 MB, formato no permitido o contenido falso -> 422', async () => {
        const grande = Buffer.concat([JPG, Buffer.alloc(10 * 1024 * 1024)]);
        const res = await subir(1, grande, 'image/jpeg');
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details.archivo).toMatch(/10 MB/);
        esperarError(await subir(1, Buffer.from('GIF89a'), 'image/gif'), 422, 'VALIDACION');
        esperarError(await subir(1, Buffer.from('no es un png'), 'image/png'), 422, 'VALIDACION');
        esperarError(await subir(1, JPG, 'image/jpeg', 'tipo=RESONANCIA'), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US6 · HU-76
describe('US6 · plan de tratamiento (HU-76)', () => {
    let plan;
    beforeAll(recrearBaseDePruebas);

    test('HU-76 esc. 1 / FR-015: endodoncia y corona de la 36 con sus precios; el plan queda propuesto con el total', async () => {
        const corona = (await api.post('/tratamientos', { nombre: 'Corona en porcelana', precio: 800000, duracionMin: 60 }, ADMIN)).body.data;
        const res = await api.post('/historias-clinicas/1/planes-tratamiento', {
            tratamientos: [{ idTratamiento: 4, pieza: 36 }, { idTratamiento: corona.idTratamiento, pieza: 36, precio: 750000 }],
        });
        expect(res.status).toBe(201);
        plan = res.body.data;
        expect(plan).toMatchObject({ estado: 'PROPUESTO', total: 1100000, avance: { realizados: 0, total: 2, porcentaje: 0 } });
        expect(plan.detalles.map((d) => [d.nombre, d.pieza, d.precio])).toEqual([['Tratamiento de conducto', 36, 350000], ['Corona en porcelana', 36, 750000]]);
        const borrar = await api.delete(`/tratamientos/${corona.idTratamiento}`, ADMIN); // spec 007 · RN-13
        esperarError(borrar, 409, 'TRATAMIENTO_EN_USO');
        expect(borrar.body.error.details.usos).toEqual([expect.objectContaining({ tipo: 'planes_tratamiento' })]);
    });

    test('HU-76 esc. 3: un plan propuesto no avanza -> 409; tratamiento inactivo en el plan -> 409', async () => {
        esperarError(await api.patch(`/planes-tratamiento/${plan.idPlan}/detalles/${plan.detalles[0].idDetalle}`, { realizado: true }), 409, 'PLAN_NO_EN_EJECUCION');
        esperarError(await api.post('/historias-clinicas/1/planes-tratamiento', { tratamientos: [{ idTratamiento: 6 }] }), 409, 'TRATAMIENTO_INACTIVO');
    });

    test('HU-76 esc. 2 / FR-016: el paciente lo acepta; no se salta a terminado ni retrocede', async () => {
        const res = await api.patch(`/planes-tratamiento/${plan.idPlan}/estado`, { estado: 'ACEPTADO' });
        expect(res.status).toBe(200);
        expect(res.body.data.estado).toBe('ACEPTADO');
        esperarError(await api.patch(`/planes-tratamiento/${plan.idPlan}/estado`, { estado: 'PROPUESTO' }), 409, 'TRANSICION_INVALIDA');
    });

    test('HU-76 esc. 3 / FR-016: marcar los tratamientos realizados muestra el avance y termina el plan', async () => {
        const uno = await api.patch(`/planes-tratamiento/${plan.idPlan}/detalles/${plan.detalles[0].idDetalle}`, { realizado: true, idEvolucion: 1 });
        expect(uno.status).toBe(200);
        expect(uno.body.data).toMatchObject({ estado: 'EN_CURSO', avance: { realizados: 1, total: 2, porcentaje: 50 } });
        const dos = await api.patch(`/planes-tratamiento/${plan.idPlan}/detalles/${plan.detalles[1].idDetalle}`, { realizado: true });
        expect(dos.body.data).toMatchObject({ estado: 'TERMINADO', avance: { porcentaje: 100 } });
        esperarError(await api.patch(`/planes-tratamiento/${plan.idPlan}/detalles/${plan.detalles[1].idDetalle}`, { realizado: false }), 409, 'PLAN_NO_EN_EJECUCION');
    });

    test('La Recepcionista no ve ni registra planes -> 403', async () => {
        esperarError(await api.get('/historias-clinicas/1/planes-tratamiento', RECEPCION), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- Spec 004 · HU-30
describe('Spec 004 · HU-30: un especialista con historias clínicas no se elimina', () => {
    beforeAll(recrearBaseDePruebas);

    test('El verificador «historias_clinicas» bloquea la eliminación (409 ESPECIALISTA_EN_USO)', async () => {
        const lucia = await otroEspecialista();
        const idPaciente = await pacienteNuevo(lucia.idEspecialista);
        expect((await api.post(`/pacientes/${idPaciente}/historia-clinica`, ANAMNESIS, lucia.auth)).status).toBe(201);
        await db.ejecutarConsulta('DELETE FROM CITA WHERE id_especialista = ?', [lucia.idEspecialista]);
        expect((await api.patch(`/especialistas/${lucia.idEspecialista}/estado`, { estado: 'INACTIVO' }, ADMIN)).status).toBe(200);
        const res = await api.delete(`/especialistas/${lucia.idEspecialista}`, ADMIN);
        esperarError(res, 409, 'ESPECIALISTA_EN_USO');
        expect(res.body.error.details.usos).toEqual([expect.objectContaining({ tipo: 'historias_clinicas', cantidad: 1 })]);
    });
});
