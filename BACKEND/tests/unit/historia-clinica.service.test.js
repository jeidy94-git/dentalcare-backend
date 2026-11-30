/**
 * Reglas del núcleo de la historia clínica con modelos y puertos simulados (sin MySQL).
 * Spec 009 · HU-71, HU-72, HU-73, HU-75 · RN-17, RN-18, RN-19 · RNF-SAF-01, RNF-SEG-07.
 */
jest.mock('../../src/models/historia-clinica.model');
jest.mock('../../src/models/evolucion.model');
jest.mock('../../src/models/odontograma.model');
jest.mock('../../src/models/archivo-clinico.model');
jest.mock('../../src/models/plan-tratamiento.model');
jest.mock('../../src/models/consentimiento.model');
jest.mock('../../src/models/cita.model');
jest.mock('../../src/services/auditoria.service', () => ({ registrar: jest.fn() }));
jest.mock('../../src/services/especialista.service', () => ({ usos: { registrar: jest.fn() } }));
jest.mock('../../src/services/cita.service', () => ({ obtenerCita: jest.fn() }));
jest.mock('../../src/services/tratamiento.service', () => ({ usos: { registrar: jest.fn() } }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn((fn) => fn({ tx: true })) }));

const historiaModel = require('../../src/models/historia-clinica.model');
const evolucionModel = require('../../src/models/evolucion.model');
const odontogramaModel = require('../../src/models/odontograma.model');
const archivoModel = require('../../src/models/archivo-clinico.model');
const planModel = require('../../src/models/plan-tratamiento.model');
const consentimientoModel = require('../../src/models/consentimiento.model');
const citaModel = require('../../src/models/cita.model');
const auditoria = require('../../src/services/auditoria.service');
const especialistaService = require('../../src/services/especialista.service');
const citaService = require('../../src/services/cita.service');
const { puertos, configurar, restaurar } = require('../../src/integraciones');
const historiaService = require('../../src/services/historia-clinica.service');
const evolucionService = require('../../src/services/evolucion.service');
const odontogramaService = require('../../src/services/odontograma.service');

const usosRegistrados = [...especialistaService.usos.registrar.mock.calls];
const ADMIN = { idUsuario: 1, nombreRol: 'ADMINISTRADOR', correo: 'admin@dentalcare.com', ip: '::1' };
const ROBERTO = { idUsuario: 3, nombreRol: 'ESPECIALISTA', correo: 'dr.roberto@dentalcare.com', ip: '::1' };
const OTRO = { idUsuario: 9, nombreRol: 'ESPECIALISTA', correo: 'otro@dentalcare.com' };
const AUXILIAR = { idUsuario: 20, nombreRol: 'AUXILIAR' };
const HOY = new Date('2026-11-29T10:00:00-05:00');
const VERSION = '2026-11-28T10:00:00.000-05:00';

const historia = (extra = {}) => ({
    idHistoria: 1, idPaciente: 1, fechaApertura: '2026-11-20', especialistaApertura: { idEspecialista: 1 },
    anamnesis: { antecedentesMedicos: 'HTA', antecedentesOdontologicos: 'Ortodoncia', alergias: null, medicamentos: null, habitos: null },
    createdAt: VERSION, updatedAt: VERSION, ...extra,
});
const ANAMNESIS = { antecedentesMedicos: 'Hipertensión', antecedentesOdontologicos: 'Ninguno', alergias: 'Penicilina', medicamentos: 'Losartán', habitos: '' };
const cita = (extra = {}) => ({ idCita: 7, idPaciente: 1, idEspecialista: 1, fecha: '2026-11-29', estado: 'PENDIENTE', ...extra });
const EVOLUCION = { idCita: 7, motivoConsulta: 'Dolor en molar', diagnostico: 'Caries de dentina', codigoCie10: 'k02.1', procedimiento: 'Obturación en resina' };

const especialistas = { obtener: jest.fn(), idPorUsuario: jest.fn(), listarActivos: jest.fn() };
const pacientes = { obtener: jest.fn(), idPorUsuario: jest.fn(), obtenerVarios: jest.fn() };
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detallesDe = (promesa) => promesa.catch((e) => e.detalles);
const accionesAuditadas = () => auditoria.registrar.mock.calls.map(([e]) => e.accion);

beforeAll(() => {
    configurar('especialistas', especialistas);
    configurar('pacientes', pacientes);
});
afterAll(() => restaurar());

beforeEach(() => {
    jest.clearAllMocks();
    historiaService.ahora = () => HOY;
    evolucionService.ahora = () => HOY;
    odontogramaService.ahora = () => HOY;
    especialistas.idPorUsuario.mockImplementation(async (id) => ({ 3: 1, 9: 2 }[id] ?? null));
    pacientes.obtener.mockResolvedValue({ idPaciente: 1, nombre: 'Andrés', apellido: 'Galvis', tipoDocumento: 'CC', numeroDocumento: '1036000101' });
    historiaModel.buscarPorId.mockResolvedValue(historia());
    historiaModel.buscarPorPaciente.mockResolvedValue(null);
    historiaModel.esTratante.mockImplementation(async (idEspecialista) => idEspecialista === 1);
    historiaModel.crear.mockResolvedValue(1);
    historiaModel.actualizarAnamnesis.mockResolvedValue(1);
    historiaModel.registrosAnamnesis.mockResolvedValue([]);
    historiaModel.requierenConsentimiento.mockResolvedValue([]);
    evolucionModel.deHistoria.mockResolvedValue([]);
    evolucionModel.buscarPorId.mockResolvedValue({ idEvolucion: 5, idHistoria: 1, esAclaracionDe: null });
    evolucionModel.crear.mockResolvedValue(5);
    evolucionModel.principalDeCita.mockResolvedValue(null);
    evolucionModel.tratamientosDeCita.mockResolvedValue([2]);
    odontogramaModel.vigentes.mockResolvedValue([]);
    odontogramaModel.crear.mockResolvedValueOnce(10).mockResolvedValueOnce(11);
    odontogramaModel.buscarPorIds.mockResolvedValue([{ idRegistro: 10, pieza: 36, superficie: 'OCLUSAL', hallazgo: 'OBTURADO', vigente: true }]);
    archivoModel.deHistoria.mockResolvedValue([]);
    planModel.deHistoria.mockResolvedValue([]);
    planModel.detallesDe.mockResolvedValue(new Map());
    consentimientoModel.deHistoria.mockResolvedValue([]);
    consentimientoModel.tratamientosConConsentimiento.mockResolvedValue(new Set());
    citaService.obtenerCita.mockResolvedValue(cita());
    citaModel.cambiarEstado.mockResolvedValue(1);
});

// ---------------------------------------------------------------- integración
describe('Integración: puertos y verificadores', () => {
    test('RNF-SAF-01: el puerto «alertas» entrega las alergias de la historia como ALERGIA', async () => {
        historiaModel.alergiasDePaciente.mockResolvedValue('Penicilina; látex');
        expect(await puertos.alertas.dePaciente(2)).toEqual([{ tipo: 'ALERGIA', descripcion: 'Penicilina' }, { tipo: 'ALERGIA', descripcion: 'látex' }]);
        historiaModel.alergiasDePaciente.mockResolvedValue(null);
        expect(await puertos.alertas.dePaciente(1)).toEqual([]);
    });

    test('Spec 004 · HU-30: registra el verificador «historias_clinicas»', async () => {
        expect(usosRegistrados).toEqual([['historias_clinicas', expect.any(Function)]]);
        historiaModel.deEspecialista.mockResolvedValue([{ idHistoria: 1, idPaciente: 1 }]);
        expect(await usosRegistrados[0][1](1)).toHaveLength(1);
    });
});

// ---------------------------------------------------------------- RN-17 · acceso
describe('RN-17 / RNF-PRI-02: acceso a la historia', () => {
    test('El especialista tratante y el Administrador acceden; cada acceso queda en la bitácora', async () => {
        await historiaService.completa(1, ROBERTO);
        await historiaService.completa(1, ADMIN);
        expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({
            accion: 'VER_HISTORIA_CLINICA', idUsuario: 3, entidad: 'HISTORIA_CLINICA', idEntidad: 1, ip: '::1',
        }));
        expect(accionesAuditadas()).toEqual(['VER_HISTORIA_CLINICA', 'VER_HISTORIA_CLINICA']);
    });

    test('Un especialista que no es tratante, u otro rol con permiso -> 403 y el intento queda en la bitácora', async () => {
        await rechaza(historiaService.completa(1, OTRO), 403, 'SIN_PERMISO');
        await rechaza(historiaService.completa(1, AUXILIAR), 403, 'SIN_PERMISO');
        expect(accionesAuditadas()).toEqual(['ACCESO_DENEGADO_HISTORIA', 'ACCESO_DENEGADO_HISTORIA']);
    });

    test('Historia inexistente -> 404', async () => {
        historiaModel.buscarPorId.mockResolvedValue(null);
        await rechaza(historiaService.completa(9, ADMIN), 404, 'HISTORIA_NO_EXISTE');
    });

    test('HU-75 esc. 1 / FR-012: vista completa con alertas, evoluciones agrupadas, archivos sin ruta y planes con avance', async () => {
        historiaModel.buscarPorId.mockResolvedValue(historia({ anamnesis: { ...historia().anamnesis, alergias: 'Penicilina' } }));
        evolucionModel.deHistoria.mockResolvedValue([
            { idEvolucion: 1, esAclaracionDe: null }, { idEvolucion: 2, esAclaracionDe: 1 }, { idEvolucion: 3, esAclaracionDe: null },
        ]);
        archivoModel.deHistoria.mockResolvedValue([{ idArchivo: 4, rutaPrivada: '1/x.jpg', tipo: 'PANORAMICA' }]);
        planModel.deHistoria.mockResolvedValue([{ idPlan: 8 }]);
        planModel.detallesDe.mockResolvedValue(new Map([[8, [{ realizado: true }, { realizado: false }]]]));
        const h = await historiaService.completa(1, ROBERTO);
        expect(h.alertas).toEqual([{ tipo: 'ALERGIA', descripcion: 'Penicilina' }]);
        expect(h.evoluciones.map((e) => [e.idEvolucion, e.aclaraciones.map((a) => a.idEvolucion)])).toEqual([[1, [2]], [3, []]]);
        expect(h.archivos[0]).toEqual({ idArchivo: 4, tipo: 'PANORAMICA', url: '/api/v1/archivos-clinicos/4' });
        expect(h.planesTratamiento[0].avance).toEqual({ realizados: 1, total: 2, porcentaje: 50 });
        expect(h.documento).toBe('RESERVADO');
    });
});

// ---------------------------------------------------------------- US1 · HU-71
describe('US1 · abrir y actualizar la anamnesis (HU-71)', () => {
    test('HU-71 esc. 1 / FR-001: abre la historia con fecha del servidor y el especialista, y registra la anamnesis', async () => {
        const h = await historiaService.abrir(1, ANAMNESIS, ROBERTO);
        expect(historiaModel.crear).toHaveBeenCalledWith(expect.objectContaining({
            idPaciente: 1, fechaApertura: '2026-11-29', idEspecialista: 1, alergias: 'Penicilina', habitos: null,
        }), { tx: true });
        expect(historiaModel.registrarAnamnesis).toHaveBeenCalledWith(1, expect.objectContaining({ alergias: 'Penicilina' }), 1, { tx: true });
        expect(accionesAuditadas()).toEqual(['ABRIR_HISTORIA_CLINICA']);
        expect(h.paciente).toMatchObject({ idPaciente: 1, nombre: 'Andrés' });
    });

    test('HU-71 esc. 3 / FR-001: el paciente ya tiene historia -> 409 con su id (también ante la carrera del UNIQUE)', async () => {
        historiaModel.buscarPorPaciente.mockResolvedValue(historia({ idHistoria: 4 }));
        const error = await historiaService.abrir(1, ANAMNESIS, ROBERTO).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'HISTORIA_YA_EXISTE', detalles: { idHistoria: 4 } });
        historiaModel.buscarPorPaciente.mockResolvedValueOnce(null).mockResolvedValueOnce(historia({ idHistoria: 6 }));
        historiaModel.crear.mockRejectedValue(Object.assign(new Error('dup'), { code: 'ER_DUP_ENTRY' }));
        await expect(historiaService.abrir(1, ANAMNESIS, ROBERTO)).rejects.toMatchObject({ codigo: 'HISTORIA_YA_EXISTE', detalles: { idHistoria: 6 } });
    });

    test('La apertura la firma un especialista tratante: el Administrador y un no tratante -> 403; paciente inexistente -> 404', async () => {
        await rechaza(historiaService.abrir(1, ANAMNESIS, ADMIN), 403, 'SIN_PERMISO');
        await rechaza(historiaService.abrir(1, ANAMNESIS, OTRO), 403, 'SIN_PERMISO');
        pacientes.obtener.mockResolvedValue(null);
        await rechaza(historiaService.abrir(99, ANAMNESIS, ROBERTO), 404, 'PACIENTE_NO_EXISTE');
    });

    test('Antecedentes obligatorios y textos acotados -> 422', async () => {
        const d = await detallesDe(historiaService.abrir(1, { alergias: 'x'.repeat(301) }, ROBERTO));
        expect(Object.keys(d).sort()).toEqual(['alergias', 'antecedentesMedicos', 'antecedentesOdontologicos']);
    });

    test('FR-003: actualizar la anamnesis registra la versión con su autor; versión vieja -> 409', async () => {
        await historiaService.actualizarAnamnesis(1, { ...ANAMNESIS, updatedAt: VERSION }, ROBERTO);
        expect(historiaModel.actualizarAnamnesis).toHaveBeenCalledWith(1, expect.objectContaining({ medicamentos: 'Losartán' }), new Date(VERSION), { tx: true });
        expect(historiaModel.registrarAnamnesis).toHaveBeenCalledWith(1, expect.any(Object), 1, { tx: true });
        historiaModel.actualizarAnamnesis.mockResolvedValue(0);
        await rechaza(historiaService.actualizarAnamnesis(1, { ...ANAMNESIS, updatedAt: VERSION }, ROBERTO), 409, 'DATOS_DESACTUALIZADOS');
        await rechaza(historiaService.actualizarAnamnesis(1, ANAMNESIS, ROBERTO), 422, 'VALIDACION');
    });

    test('GET por paciente: sin historia -> 404 con sugerencia de abrirla (tras autorizar)', async () => {
        const error = await historiaService.dePaciente(1, ROBERTO).catch((e) => e);
        expect(error).toMatchObject({ status: 404, codigo: 'HISTORIA_NO_EXISTE', detalles: { sugerencia: 'abrir' } });
        await rechaza(historiaService.dePaciente(1, OTRO), 403, 'SIN_PERMISO');
        historiaModel.buscarPorPaciente.mockResolvedValue(historia());
        expect((await historiaService.dePaciente(1, ADMIN)).idHistoria).toBe(1);
    });
});

// ---------------------------------------------------------------- US2 · HU-72 · US7 · HU-77
describe('US2 · evoluciones (HU-72) y RN-19 (HU-77 esc. 2)', () => {
    test('HU-72 esc. 1 / FR-004 / FR-006: guarda la evolución y la cita PENDIENTE pasa a REALIZADA en la misma transacción', async () => {
        const r = await evolucionService.registrar(1, EVOLUCION, ROBERTO);
        expect(evolucionModel.crear).toHaveBeenCalledWith(expect.objectContaining({
            idHistoria: 1, idCita: 7, idEspecialista: 1, codigoCie10: 'K02.1', esAclaracionDe: null,
        }), { tx: true });
        expect(citaModel.cambiarEstado).toHaveBeenCalledWith(7, 'REALIZADA', null, { tx: true });
        expect(r.citaRealizada).toBe(true);
        expect(accionesAuditadas()).toContain('REGISTRAR_EVOLUCION');
    });

    test('Cita ya REALIZADA: se registra sin volver a cambiar su estado; sin cita también se permite', async () => {
        citaService.obtenerCita.mockResolvedValue(cita({ estado: 'REALIZADA' }));
        await evolucionService.registrar(1, EVOLUCION, ROBERTO);
        await evolucionService.registrar(1, { ...EVOLUCION, idCita: undefined }, ROBERTO);
        expect(citaModel.cambiarEstado).not.toHaveBeenCalled();
    });

    test('HU-72 esc. 3: cita de otra agenda -> 403; de otro paciente, cancelada, futura o con evolución -> 409', async () => {
        citaService.obtenerCita.mockResolvedValue(cita({ idEspecialista: 2 }));
        await rechaza(evolucionService.registrar(1, EVOLUCION, ROBERTO), 403, 'SIN_PERMISO');
        citaService.obtenerCita.mockResolvedValue(cita({ idPaciente: 2 }));
        await rechaza(evolucionService.registrar(1, EVOLUCION, ROBERTO), 409, 'CITA_DE_OTRO_PACIENTE');
        citaService.obtenerCita.mockResolvedValue(cita({ estado: 'CANCELADA' }));
        await rechaza(evolucionService.registrar(1, EVOLUCION, ROBERTO), 409, 'CITA_CANCELADA');
        citaService.obtenerCita.mockResolvedValue(cita({ fecha: '2026-11-30' }));
        await rechaza(evolucionService.registrar(1, EVOLUCION, ROBERTO), 409, 'CITA_FUTURA');
        citaService.obtenerCita.mockResolvedValue(cita());
        evolucionModel.principalDeCita.mockResolvedValue({ idEvolucion: 3 });
        await rechaza(evolucionService.registrar(1, EVOLUCION, ROBERTO), 409, 'EVOLUCION_YA_REGISTRADA');
        expect(evolucionModel.crear).not.toHaveBeenCalled();
    });

    test('HU-72 esc. 3 / RN-17: un especialista que no es tratante -> 403; el Administrador no firma evoluciones -> 403', async () => {
        await rechaza(evolucionService.registrar(1, EVOLUCION, OTRO), 403, 'SIN_PERMISO');
        await rechaza(evolucionService.registrar(1, EVOLUCION, ADMIN), 403, 'SIN_PERMISO');
    });

    test('FR-004: campos obligatorios, CIE-10 inválido y tratamientos mal formados -> 422', async () => {
        const d = await detallesDe(evolucionService.registrar(1, { codigoCie10: 'X1', tratamientos: ['a'] }, ROBERTO));
        expect(Object.keys(d).sort()).toEqual(['codigoCie10', 'diagnostico', 'motivoConsulta', 'procedimiento', 'tratamientos']);
    });

    test('HU-77 esc. 2 / RN-19 / FR-018: tratamiento que requiere consentimiento sin uno aceptado -> 409; con él, se registra', async () => {
        evolucionModel.tratamientosDeCita.mockResolvedValue([4]);
        historiaModel.requierenConsentimiento.mockResolvedValue([{ idTratamiento: 4, nombre: 'Tratamiento de conducto' }]);
        const error = await evolucionService.registrar(1, EVOLUCION, ROBERTO).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'CONSENTIMIENTO_REQUERIDO', detalles: { tratamientos: [{ idTratamiento: 4, nombre: 'Tratamiento de conducto' }] } });
        expect(historiaModel.requierenConsentimiento).toHaveBeenCalledWith([4]);
        consentimientoModel.tratamientosConConsentimiento.mockResolvedValue(new Set([4]));
        await expect(evolucionService.registrar(1, EVOLUCION, ROBERTO)).resolves.toBeDefined();
    });

    test('RN-19: también revisa los tratamientos enviados sin cita', async () => {
        await evolucionService.registrar(1, { ...EVOLUCION, idCita: null, tratamientos: [5] }, ROBERTO);
        expect(historiaModel.requierenConsentimiento).toHaveBeenCalledWith([5]);
    });

    test('HU-72 esc. 2 / RN-18: una evolución no se modifica (409 con la ruta de aclaraciones); la aclaración se vincula a la principal', async () => {
        const error = await evolucionService.rechazarModificacion(5).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'EVOLUCION_INMUTABLE', detalles: { sugerencia: 'aclaracion', ruta: '/api/v1/evoluciones/5/aclaraciones' } });
        evolucionModel.buscarPorId.mockResolvedValue({ idEvolucion: 6, idHistoria: 1, esAclaracionDe: 5 });
        await evolucionService.aclarar(6, { texto: 'Corrijo: la pieza es la 37' }, ROBERTO);
        expect(evolucionModel.crear).toHaveBeenCalledWith(expect.objectContaining({ esAclaracionDe: 5, idCita: null, observaciones: 'Corrijo: la pieza es la 37' }));
        expect(accionesAuditadas()).toContain('REGISTRAR_ACLARACION');
        await rechaza(evolucionService.aclarar(6, { texto: 'x' }, ROBERTO), 422, 'VALIDACION');
        evolucionModel.buscarPorId.mockResolvedValue(null);
        await rechaza(evolucionService.aclarar(99, { texto: 'Aclaración válida' }, ROBERTO), 404, 'EVOLUCION_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US3 · HU-73
describe('US3 · odontograma (HU-73)', () => {
    test('HU-73 esc. 1 / FR-007: piezas 11–48 (y temporales si se admiten) con leyenda de color, símbolo y etiqueta', async () => {
        odontogramaModel.vigentes.mockResolvedValue([{ pieza: 36, superficie: 'OCLUSAL', hallazgo: 'CARIES' }]);
        const o = await odontogramaService.obtener(1, ROBERTO);
        expect(o.piezas.filter((p) => p.tipo === 'PERMANENTE')).toHaveLength(32);
        expect(o.piezas.find((p) => p.pieza === 36).registros[0]).toMatchObject({ hallazgo: 'CARIES', color: '#DC2626', simbolo: '●', etiqueta: 'Caries' });
        expect(o.piezas.map((p) => p.pieza)).not.toContain(19);
        expect(accionesAuditadas()).toEqual(['VER_ODONTOGRAMA']);
    });

    test('HU-73 esc. 4: con fecha de nacimiento, un adulto no tiene temporales y un menor de 12 sí', async () => {
        pacientes.obtener.mockResolvedValue({ idPaciente: 1, fechaNacimiento: '1990-01-01' });
        expect((await odontogramaService.obtener(1, ROBERTO)).piezas).toHaveLength(32);
        await rechaza(odontogramaService.registrar(1, { pieza: 55, superficie: 'oclusal', hallazgo: 'caries' }, ROBERTO), 422, 'VALIDACION');
        pacientes.obtener.mockResolvedValue({ idPaciente: 1, fechaNacimiento: '2018-05-05' });
        expect((await odontogramaService.obtener(1, ROBERTO)).piezas).toHaveLength(52);
    });

    test('HU-73 esc. 2, 3 / FR-008 / RN-18: el registro nuevo retira el vigente de esa pieza y superficie', async () => {
        await odontogramaService.registrar(1, { pieza: '36', superficie: 'oclusal', hallazgo: 'obturado' }, ROBERTO);
        expect(historiaModel.bloquear).toHaveBeenCalledWith(1, { tx: true });
        expect(odontogramaModel.retirarVigente).toHaveBeenCalledWith(1, 36, 'OCLUSAL', { tx: true });
        expect(odontogramaModel.crear).toHaveBeenCalledWith({ pieza: 36, superficie: 'OCLUSAL', hallazgo: 'OBTURADO', idHistoria: 1, idEspecialista: 1 }, { tx: true });
        const orden = [odontogramaModel.retirarVigente.mock.invocationCallOrder[0], odontogramaModel.crear.mock.invocationCallOrder[0]];
        expect(orden[0]).toBeLessThan(orden[1]);
    });

    test('Varios registros a la vez; pieza y superficie repetidas -> 422', async () => {
        await odontogramaService.registrar(1, { registros: [{ pieza: 11, superficie: 'vestibular', hallazgo: 'fractura' }, { pieza: 18, superficie: 'completa', hallazgo: 'ausente' }] }, ROBERTO);
        expect(odontogramaModel.crear).toHaveBeenCalledTimes(2);
        await rechaza(odontogramaService.registrar(1, { registros: [{ pieza: 11, superficie: 'MESIAL', hallazgo: 'SANO' }, { pieza: 11, superficie: 'MESIAL', hallazgo: 'CARIES' }] }, ROBERTO), 422, 'VALIDACION');
    });

    test('FR-009: piezas fuera de la numeración FDI, superficie o hallazgo inexistentes -> 422', async () => {
        for (const pieza of [19, 49, 56, 10, 9, 'abc']) {
            expect(await detallesDe(odontogramaService.registrar(1, { pieza, superficie: 'OCLUSAL', hallazgo: 'CARIES' }, ROBERTO))).toHaveProperty('pieza');
        }
        const d = await detallesDe(odontogramaService.registrar(1, { pieza: 36, superficie: 'palatina', hallazgo: 'gris' }, ROBERTO));
        expect(Object.keys(d).sort()).toEqual(['hallazgo', 'superficie']);
        await rechaza(odontogramaService.historialDePieza(1, '60', ROBERTO), 422, 'VALIDACION');
    });

    test('HU-73 esc. 3: historial de la pieza; el Administrador consulta pero no registra', async () => {
        odontogramaModel.historialDePieza.mockResolvedValue([{ pieza: 36, hallazgo: 'OBTURADO', vigente: true }, { pieza: 36, hallazgo: 'CARIES', vigente: false }]);
        const r = await odontogramaService.historialDePieza(1, '36', ADMIN);
        expect(r.historial.map((h) => [h.hallazgo, h.vigente])).toEqual([['OBTURADO', true], ['CARIES', false]]);
        await rechaza(odontogramaService.registrar(1, { pieza: 36, superficie: 'OCLUSAL', hallazgo: 'SANO' }, ADMIN), 403, 'SIN_PERMISO');
    });
});
