/**
 * Archivos clínicos, planes de tratamiento, consentimientos y PDF de la historia (sin MySQL).
 * Spec 009 · HU-74, HU-75 esc. 4, HU-76, HU-77 · FR-010, FR-011, FR-014..FR-017 · RNF-PRI-04.
 * Los archivos se escriben en un directorio temporal real (ARCHIVOS_CLINICOS_DIR).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIRECTORIO = fs.mkdtempSync(path.join(os.tmpdir(), 'dentalcare-hc-'));
process.env.ARCHIVOS_CLINICOS_DIR = DIRECTORIO;

jest.mock('../../src/models/archivo-clinico.model');
jest.mock('../../src/models/plan-tratamiento.model');
jest.mock('../../src/models/consentimiento.model');
jest.mock('../../src/models/evolucion.model');
jest.mock('../../src/services/historia-clinica.service', () => {
    const real = jest.requireActual('../../src/services/historia-clinica.service');
    return {
        ACCIONES: real.ACCIONES, publicoArchivo: real.publicoArchivo, conAvance: real.conAvance,
        acceder: jest.fn(), auditar: jest.fn(), completa: jest.fn(),
    };
});
jest.mock('../../src/services/tratamiento.service', () => ({
    usos: { registrar: jest.fn() }, exigirActivo: jest.fn(), obtenerPorId: jest.fn(), PRECIO_MINIMO: 1000,
}));
jest.mock('../../src/services/especialista.service', () => ({ usos: { registrar: jest.fn() } }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn((fn) => fn({ tx: true })) }));

const archivoModel = require('../../src/models/archivo-clinico.model');
const planModel = require('../../src/models/plan-tratamiento.model');
const consentimientoModel = require('../../src/models/consentimiento.model');
const evolucionModel = require('../../src/models/evolucion.model');
const historiaService = require('../../src/services/historia-clinica.service');
const tratamientoService = require('../../src/services/tratamiento.service');
const archivoService = require('../../src/services/archivo-clinico.service');
const planService = require('../../src/services/plan-tratamiento.service');
const consentimientoService = require('../../src/services/consentimiento.service');
const { generar, partir } = require('../../src/services/historia-clinica-pdf.service');

const usosDeTratamiento = tratamientoService.usos.registrar.mock.calls.map(([tipo]) => tipo);
const ROBERTO = { idUsuario: 3, nombreRol: 'ESPECIALISTA' };
const ADMIN = { idUsuario: 1, nombreRol: 'ADMINISTRADOR' };
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const PDF = Buffer.from('%PDF-1.4\n% documento firmado');
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detallesDe = (promesa) => promesa.catch((e) => e.detalles);

afterAll(() => fs.rmSync(DIRECTORIO, { recursive: true, force: true }));

beforeEach(() => {
    jest.clearAllMocks();
    historiaService.acceder.mockResolvedValue({ historia: { idHistoria: 1, idPaciente: 1 }, ctx: { tipo: 'especialista', idEspecialista: 1 } });
    archivoService.ahora = () => new Date('2026-11-29T10:00:00-05:00');
    archivoModel.crear.mockResolvedValue(4);
});

// ---------------------------------------------------------------- US4 · HU-74
describe('US4 · archivos clínicos (HU-74)', () => {
    test('HU-74 esc. 1 / FR-010 / FR-011: guarda fuera de la carpeta pública con nombre aleatorio y permisos 0600', async () => {
        archivoModel.buscarPorId.mockImplementation(async () => ({ idArchivo: 4, idHistoria: 1, ...archivoModel.crear.mock.calls[0][0] }));
        const r = await archivoService.subir(1, { contenido: JPG, mime: 'image/jpeg', tipo: 'panoramica', descripcion: 'Panorámica inicial', nombre: 'pano.jpg' }, ROBERTO);
        const datos = archivoModel.crear.mock.calls[0][0];
        expect(datos).toMatchObject({ idHistoria: 1, tipo: 'PANORAMICA', mime: 'image/jpeg', tamanoBytes: JPG.length, fecha: '2026-11-29', idSubidoPor: 3, nombreOriginal: 'pano.jpg' });
        expect(datos.rutaPrivada).toMatch(/^1\/[0-9a-f-]{36}\.jpg$/);
        const absoluta = path.join(DIRECTORIO, datos.rutaPrivada);
        expect(fs.readFileSync(absoluta).equals(JPG)).toBe(true);
        if (process.platform !== 'win32') {
            expect(fs.statSync(absoluta).mode & 0o777).toBe(0o600);
        }
        expect(r).not.toHaveProperty('rutaPrivada');
        expect(r.url).toBe('/api/v1/archivos-clinicos/4');
        expect(historiaService.auditar).toHaveBeenCalledWith(ROBERTO, 'ADJUNTAR_ARCHIVO_CLINICO', 1, 'archivo 4');
    });

    test('HU-74 esc. 2: formato no permitido, contenido que no coincide, vacío o mayor a 10 MB -> 422', async () => {
        const errores = async (datos) => (await detallesDe(archivoService.subir(1, { tipo: 'FOTO', ...datos }, ROBERTO))).archivo;
        expect(await errores({ contenido: JPG, mime: 'image/gif' })).toMatch(/Formato no permitido/);
        expect(await errores({ contenido: Buffer.from('MZ ejecutable'), mime: 'image/png' })).toMatch(/no corresponde/);
        expect(await errores({ contenido: undefined, mime: 'application/pdf' })).toMatch(/Adjunte/);
        expect(await errores({ contenido: Buffer.alloc(archivoService.MAX_BYTES + 1), mime: 'image/jpeg' })).toMatch(/10 MB/);
        expect(await detallesDe(archivoService.subir(1, { contenido: JPG, mime: 'image/jpeg', tipo: 'resonancia' }, ROBERTO))).toHaveProperty('tipo');
        expect(archivoModel.crear).not.toHaveBeenCalled();
    });

    test('Si falla el registro en la BD, el archivo escrito se borra', async () => {
        archivoModel.crear.mockRejectedValue(new Error('BD caída'));
        await expect(archivoService.subir(1, { contenido: PDF, mime: 'application/pdf', tipo: 'OTRO' }, ROBERTO)).rejects.toThrow('BD caída');
        expect(fs.readdirSync(path.join(DIRECTORIO, '1')).filter((f) => f.endsWith('.pdf'))).toHaveLength(0);
    });

    test('HU-74 esc. 3: la descarga exige acceso a la historia y queda en la bitácora; sin archivo en disco -> 404', async () => {
        fs.mkdirSync(path.join(DIRECTORIO, '1'), { recursive: true });
        fs.writeFileSync(path.join(DIRECTORIO, '1', 'prueba.pdf'), PDF);
        archivoModel.buscarPorId.mockResolvedValue({ idArchivo: 7, idHistoria: 1, mime: 'application/pdf', rutaPrivada: '1/prueba.pdf', nombreOriginal: null });
        const r = await archivoService.descargar(7, ROBERTO);
        expect(r).toMatchObject({ mime: 'application/pdf', nombre: 'archivo-clinico-7.pdf' });
        expect(r.contenido.equals(PDF)).toBe(true);
        expect(historiaService.acceder).toHaveBeenCalledWith(1, ROBERTO);
        historiaService.acceder.mockRejectedValue(Object.assign(new Error('x'), { status: 403, codigo: 'SIN_PERMISO' }));
        await rechaza(archivoService.descargar(7, ROBERTO), 403, 'SIN_PERMISO');
        historiaService.acceder.mockResolvedValue({});
        archivoModel.buscarPorId.mockResolvedValue({ idArchivo: 8, idHistoria: 1, mime: 'image/png', rutaPrivada: '1/no-existe.png' });
        await rechaza(archivoService.descargar(8, ROBERTO), 404, 'ARCHIVO_NO_DISPONIBLE');
        archivoModel.buscarPorId.mockResolvedValue({ idArchivo: 9, idHistoria: 1, mime: 'image/png', rutaPrivada: '../../etc/passwd' });
        await rechaza(archivoService.descargar(9, ROBERTO), 404, 'ARCHIVO_NO_DISPONIBLE');
        archivoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(archivoService.descargar(99, ROBERTO), 404, 'ARCHIVO_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US6 · HU-76
describe('US6 · planes de tratamiento (HU-76)', () => {
    const plan = (extra = {}) => ({ idPlan: 3, idHistoria: 1, estado: 'PROPUESTO', total: 1550000, ...extra });
    beforeEach(() => {
        tratamientoService.exigirActivo.mockImplementation(async (id) => ({ idTratamiento: id, precio: { 4: 350000, 5: 1500000 }[id] ?? 50000 }));
        planModel.crear.mockResolvedValue(3);
        planModel.buscarPorId.mockResolvedValue(plan());
        planModel.cambiarEstado.mockResolvedValue(1);
        planModel.detallesDe.mockResolvedValue(new Map([[3, [{ idDetalle: 10, realizado: false }, { idDetalle: 11, realizado: false }]]]));
    });

    test('Spec 007 · RN-13: registra los verificadores «planes_tratamiento» y «consentimientos»', () => {
        expect(usosDeTratamiento.sort()).toEqual(['consentimientos', 'planes_tratamiento']);
    });

    test('HU-76 esc. 1 / FR-015: plan PROPUESTO con el total calculado (precio del catálogo o el indicado)', async () => {
        const r = await planService.crear(1, { tratamientos: [{ idTratamiento: 4, pieza: 36 }, { idTratamiento: 5, precio: 1200000 }] }, ROBERTO);
        expect(planModel.crear).toHaveBeenCalledWith({ idHistoria: 1, idEspecialista: 1, fecha: expect.any(String), total: 1550000 }, { tx: true });
        expect(planModel.crearDetalles).toHaveBeenCalledWith(3, [
            { idTratamiento: 4, pieza: 36, precio: 350000 }, { idTratamiento: 5, pieza: null, precio: 1200000 },
        ], { tx: true });
        expect(r.avance).toEqual({ realizados: 0, total: 2, porcentaje: 0 });
        expect(historiaService.acceder).toHaveBeenCalledWith(1, ROBERTO, { soloEspecialista: true });
    });

    test('FR-015: sin tratamientos, pieza fuera de FDI o precio < $ 1.000 -> 422; tratamiento inactivo -> 409', async () => {
        expect(await detallesDe(planService.crear(1, {}, ROBERTO))).toHaveProperty('tratamientos');
        const d = await detallesDe(planService.crear(1, { tratamientos: [{ idTratamiento: 4, pieza: 19, precio: 500 }] }, ROBERTO));
        expect(Object.keys(d).sort()).toEqual(['tratamientos[0].pieza', 'tratamientos[0].precio']);
        tratamientoService.exigirActivo.mockRejectedValue(Object.assign(new Error('inactivo'), { status: 409, codigo: 'TRATAMIENTO_INACTIVO' }));
        await rechaza(planService.crear(1, { tratamientos: [{ idTratamiento: 6 }] }, ROBERTO), 409, 'TRATAMIENTO_INACTIVO');
    });

    test('HU-76 esc. 2 / FR-016: PROPUESTO -> ACEPTADO; no se salta ni retrocede', async () => {
        await planService.cambiarEstado(3, { estado: 'aceptado' }, ADMIN);
        expect(planModel.cambiarEstado).toHaveBeenCalledWith(3, 'ACEPTADO', 'PROPUESTO');
        await rechaza(planService.cambiarEstado(3, { estado: 'TERMINADO' }, ROBERTO), 409, 'TRANSICION_INVALIDA');
        planModel.buscarPorId.mockResolvedValue(plan({ estado: 'EN_CURSO' }));
        await rechaza(planService.cambiarEstado(3, { estado: 'ACEPTADO' }, ROBERTO), 409, 'TRANSICION_INVALIDA');
        await rechaza(planService.cambiarEstado(3, { estado: 'EN_CURSO' }, ROBERTO), 409, 'MISMO_ESTADO');
        planModel.buscarPorId.mockResolvedValue(null);
        await rechaza(planService.cambiarEstado(9, { estado: 'ACEPTADO' }, ROBERTO), 404, 'PLAN_NO_EXISTE');
    });

    test('HU-76 esc. 3: marcar un ítem realizado pasa el plan a EN_CURSO; el último, a TERMINADO', async () => {
        planModel.buscarPorId.mockResolvedValue(plan({ estado: 'ACEPTADO' }));
        planModel.detallesDe
            .mockResolvedValueOnce(new Map([[3, [{ idDetalle: 10, realizado: false }, { idDetalle: 11, realizado: false }]]]))
            .mockResolvedValueOnce(new Map([[3, [{ idDetalle: 10, realizado: true }, { idDetalle: 11, realizado: false }]]]));
        evolucionModel.buscarPorId.mockResolvedValue({ idEvolucion: 5, idHistoria: 1 });
        await planService.marcarDetalle(3, 10, { realizado: true, idEvolucion: 5 }, ROBERTO);
        expect(planModel.marcarDetalle).toHaveBeenCalledWith(10, true, 5, { tx: true });
        expect(planModel.cambiarEstado).toHaveBeenCalledWith(3, 'EN_CURSO', 'ACEPTADO', { tx: true });

        planModel.cambiarEstado.mockClear();
        planModel.buscarPorId.mockResolvedValue(plan({ estado: 'EN_CURSO' }));
        planModel.detallesDe
            .mockResolvedValueOnce(new Map([[3, [{ idDetalle: 10, realizado: true }, { idDetalle: 11, realizado: false }]]]))
            .mockResolvedValueOnce(new Map([[3, [{ idDetalle: 10, realizado: true }, { idDetalle: 11, realizado: true }]]]));
        await planService.marcarDetalle(3, 11, { realizado: true }, ROBERTO);
        expect(planModel.cambiarEstado).toHaveBeenCalledWith(3, 'TERMINADO', 'EN_CURSO', { tx: true });
    });

    test('HU-76 esc. 3: plan propuesto o terminado, ítem ajeno, evolución de otra historia o realizado no booleano -> error', async () => {
        await rechaza(planService.marcarDetalle(3, 10, { realizado: true }, ROBERTO), 409, 'PLAN_NO_EN_EJECUCION');
        planModel.buscarPorId.mockResolvedValue(plan({ estado: 'ACEPTADO' }));
        await rechaza(planService.marcarDetalle(3, 99, { realizado: true }, ROBERTO), 404, 'DETALLE_NO_EXISTE');
        evolucionModel.buscarPorId.mockResolvedValue({ idEvolucion: 5, idHistoria: 2 });
        await rechaza(planService.marcarDetalle(3, 10, { realizado: true, idEvolucion: 5 }, ROBERTO), 409, 'EVOLUCION_DE_OTRA_HISTORIA');
        await rechaza(planService.marcarDetalle(3, 10, { realizado: 'si' }, ROBERTO), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US7 · HU-77
describe('US7 · consentimientos (HU-77)', () => {
    beforeEach(() => {
        tratamientoService.obtenerPorId.mockResolvedValue({ idTratamiento: 4, nombre: 'Tratamiento de conducto' });
        consentimientoModel.crear.mockResolvedValue(2);
        consentimientoModel.buscarPorId.mockResolvedValue({ idConsentimiento: 2 });
    });

    test('HU-77 esc. 1 / FR-017: registra quién aceptó, la versión del texto y el documento firmado de la misma historia', async () => {
        archivoModel.buscarPorId.mockResolvedValue({ idArchivo: 4, idHistoria: 1 });
        await consentimientoService.registrar(1, { idTratamiento: 4, textoVersion: 'v2026.1', aceptadoPor: 'Andrés Galvis (paciente)', idArchivo: 4 }, ROBERTO);
        expect(consentimientoModel.crear).toHaveBeenCalledWith({
            idHistoria: 1, idTratamiento: 4, textoVersion: 'v2026.1', aceptadoPor: 'Andrés Galvis (paciente)', idArchivo: 4, idRegistradoPor: 3,
        });
        expect(historiaService.auditar).toHaveBeenCalledWith(ROBERTO, 'REGISTRAR_CONSENTIMIENTO', 1, expect.stringContaining('Tratamiento de conducto'));
    });

    test('Campos obligatorios (422); documento inexistente (404) o de otra historia (409)', async () => {
        const d = await detallesDe(consentimientoService.registrar(1, {}, ROBERTO));
        expect(Object.keys(d).sort()).toEqual(['aceptadoPor', 'idTratamiento', 'textoVersion']);
        archivoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(consentimientoService.registrar(1, { idTratamiento: 4, textoVersion: 'v1', aceptadoPor: 'Acudiente', idArchivo: 9 }, ROBERTO), 404, 'ARCHIVO_NO_EXISTE');
        archivoModel.buscarPorId.mockResolvedValue({ idArchivo: 9, idHistoria: 2 });
        await rechaza(consentimientoService.registrar(1, { idTratamiento: 4, textoVersion: 'v1', aceptadoPor: 'Acudiente', idArchivo: 9 }, ROBERTO), 409, 'ARCHIVO_DE_OTRA_HISTORIA');
    });
});

// ---------------------------------------------------------------- HU-75 esc. 4 · PDF
describe('HU-75 esc. 4 / FR-014: PDF de la historia', () => {
    const HISTORIA = {
        idHistoria: 1, fechaApertura: '2026-11-20', especialistaApertura: { nombre: 'Roberto', apellido: 'Martínez' },
        paciente: { nombre: 'Andrés', apellido: 'Galvis', tipoDocumento: 'CC', numeroDocumento: '1036000101' },
        alertas: [{ tipo: 'ALERGIA', descripcion: 'Penicilina' }],
        anamnesis: { antecedentesMedicos: 'Hipertensión', antecedentesOdontologicos: 'Ortodoncia', alergias: 'Penicilina', medicamentos: null, habitos: null },
        actualizacionesAnamnesis: [],
        evoluciones: Array.from({ length: 40 }, (_, i) => ({
            idEvolucion: i + 1, fechaHora: '2026-11-20T09:28:00.000-05:00', especialista: { nombre: 'Roberto', apellido: 'Martínez' }, idCita: 5,
            motivoConsulta: 'Control', diagnostico: 'Caries', codigoCie10: 'K02.1', procedimiento: 'Obturación', observaciones: null, aclaraciones: [],
        })),
        odontograma: [{ pieza: 36, superficie: 'OCLUSAL', hallazgo: 'OBTURADO', fecha: '2026-11-20T09:25:00.000-05:00' }],
        archivos: [], planesTratamiento: [{ idPlan: 1, fecha: '2026-11-21', estado: 'ACEPTADO', total: 1850000, avance: { realizados: 1, total: 2 }, detalles: [{ nombre: 'Tratamiento de conducto', pieza: 36, precio: 350000, realizado: true }] }],
        consentimientos: [],
    };

    test('Todas las secciones, varias páginas y la marca «DOCUMENTO RESERVADO» en cada una', () => {
        const texto = generar(HISTORIA).toString('latin1');
        expect(texto.startsWith('%PDF-1.4')).toBe(true);
        for (const seccion of ['ALERTAS MÉDICAS', 'ANAMNESIS', 'EVOLUCIONES', 'ODONTOGRAMA', 'PLANES DE TRATAMIENTO', 'CONSENTIMIENTOS INFORMADOS']) {
            expect(texto).toContain(Buffer.from(seccion, 'latin1').toString('latin1'));
        }
        const paginas = (texto.match(/\/Type \/Page /g) || []).length;
        expect(paginas).toBeGreaterThan(1);
        expect((texto.match(/\(DOCUMENTO RESERVADO\) Tj/g) || []).length).toBe(paginas);
        expect(texto).toContain('$ 1.850.000');
        expect(texto).toContain('CIE-10 K02.1');
    });

    test('partir() corta los textos largos al ancho útil', () => {
        const lineas = partir('palabra '.repeat(200), 9);
        expect(lineas.length).toBeGreaterThan(5);
    });
});
