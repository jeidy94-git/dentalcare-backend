/**
 * insumo.service con el modelo, la base y la spec 008 simulados (sin MySQL). Spec 011 · research R-02..R-06.
 */
jest.mock('../../src/models/insumo.model');
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));
jest.mock('../../src/services/cita.service', () => ({ obtenerCita: jest.fn() }));

const insumoModel = require('../../src/models/insumo.model');
const db = require('../../src/config/database');
const citaService = require('../../src/services/cita.service');
const ErrorNegocio = require('../../src/utils/ErrorNegocio');
const { configurar, restaurar } = require('../../src/integraciones');
const insumoService = require('../../src/services/insumo.service');

const TX = { ejecutarConsulta: jest.fn() };
const ADMIN = { idUsuario: 1, permisos: new Set(['insumos.ver', 'insumos.crear', 'insumos.editar', 'insumos.cambiar_estado']) };
const ROBERTO = { idUsuario: 3, permisos: new Set(['citas.ver']) }; // especialista 1, sin insumos.*
const RECEPCION = { idUsuario: 2, permisos: new Set(['citas.ver']) };
const especialistas = { obtener: jest.fn(), idPorUsuario: jest.fn(), listarActivos: jest.fn() };
const ANESTESIA = { idInsumo: 7, nombre: 'Anestesia lidocaína', unidad: 'unidad', existencia: 10, stockMinimo: 5, bajoMinimo: false, estado: 'ACTIVO' };
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detalles = async (promesa) => {
    try {
        await promesa;
    } catch (e) {
        return { status: e.status, codigo: e.codigo, detalles: e.detalles };
    }
    throw new Error('Se esperaba un error');
};

beforeAll(() => configurar('especialistas', especialistas));
afterAll(() => restaurar('especialistas'));

beforeEach(() => {
    jest.resetAllMocks();
    db.transaccion.mockImplementation(async (cb) => cb(TX));
    especialistas.idPorUsuario.mockImplementation(async (id) => (id === 3 ? 1 : null));
    insumoModel.buscarPorId.mockResolvedValue(ANESTESIA);
    insumoModel.bloquear.mockResolvedValue(ANESTESIA);
    insumoModel.registrarMovimiento.mockResolvedValue(99);
    insumoModel.buscarMovimiento.mockResolvedValue({ idMovimiento: 99 });
    insumoModel.nombreEnUso.mockResolvedValue(false);
    insumoModel.crear.mockResolvedValue(7);
    citaService.obtenerCita.mockResolvedValue({ idCita: 5, idEspecialista: 1, estado: 'REALIZADA' });
});

describe('HU-89 · catálogo', () => {
    test('esc.1: crea con existencia 0, unidad en minúsculas y mínimo 5 por defecto', async () => {
        await insumoService.crear({ nombre: ' Anestesia lidocaína ', unidad: 'Unidad' });
        expect(insumoModel.crear).toHaveBeenCalledWith({ nombre: 'Anestesia lidocaína', unidad: 'unidad', stockMinimo: 5 });
    });

    test('FR-001: nombre único -> 409 DUPLICADO; campos inválidos -> 422', async () => {
        insumoModel.nombreEnUso.mockResolvedValue(true);
        await rechaza(insumoService.crear({ nombre: 'Anestesia', unidad: 'ml' }), 409, 'DUPLICADO');
        const e = await detalles(insumoService.crear({ nombre: 'A', unidad: '', stockMinimo: '-1' }));
        expect(Object.keys(e.detalles).sort()).toEqual(['nombre', 'stockMinimo', 'unidad']);
        await rechaza(insumoService.crear({ nombre: 'Gasas', unidad: 'caja', stockMinimo: '1e3' }), 422, 'VALIDACION');
    });

    test('PUT no edita la existencia; mismo nombre del propio insumo sí se permite', async () => {
        const e = await detalles(insumoService.actualizar(7, { nombre: 'Anestesia', unidad: 'ml', existencia: 100 }));
        expect(e.detalles.existencia).toMatch(/no se edita/);
        await insumoService.actualizar(7, { nombre: 'Anestesia lidocaína', unidad: 'cartucho', stockMinimo: 10 });
        expect(insumoModel.nombreEnUso).toHaveBeenCalledWith('Anestesia lidocaína', 7);
        expect(insumoModel.actualizar).toHaveBeenCalledWith(7, { nombre: 'Anestesia lidocaína', unidad: 'cartucho', stockMinimo: 10 });
    });

    test('cambiarEstado: mismo estado -> 409; inexistente -> 404', async () => {
        await rechaza(insumoService.cambiarEstado(7, { estado: 'activo' }), 409, 'MISMO_ESTADO');
        insumoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(insumoService.cambiarEstado(7, { estado: 'INACTIVO' }), 404, 'INSUMO_NO_EXISTE');
    });

    test('R-02: el especialista ve solo los ACTIVOS; sin permiso ni especialidad -> 403', async () => {
        insumoModel.listar.mockResolvedValue([]);
        insumoModel.contar.mockResolvedValue(0);
        await insumoService.listar({ estado: 'INACTIVO' }, ROBERTO);
        expect(insumoModel.listar).toHaveBeenCalledWith(expect.objectContaining({ estado: 'ACTIVO' }));
        await rechaza(insumoService.listar({}, RECEPCION), 403, 'SIN_PERMISO');
        insumoModel.buscarPorId.mockResolvedValue({ ...ANESTESIA, estado: 'INACTIVO' });
        await rechaza(insumoService.obtener(7, ROBERTO), 404, 'INSUMO_NO_EXISTE');
        await expect(insumoService.obtener(7, ADMIN)).resolves.toMatchObject({ estado: 'INACTIVO' });
    });

    test('FR-002: filtro bajoMinimo booleano; valor inválido -> 422', async () => {
        insumoModel.listar.mockResolvedValue([]);
        insumoModel.contar.mockResolvedValue(0);
        await insumoService.listar({ bajoMinimo: 'true' }, ADMIN);
        expect(insumoModel.listar).toHaveBeenCalledWith(expect.objectContaining({ bajoMinimo: true }));
        await rechaza(insumoService.listar({ bajoMinimo: 'si' }, ADMIN), 422, 'VALIDACION');
    });
});

describe('HU-90 · movimientos (RN-23)', () => {
    const movimiento = () => insumoModel.registrarMovimiento.mock.calls[0][0];

    test('esc.1: una entrada suma a la existencia', async () => {
        await insumoService.registrarMovimiento(7, { tipo: 'entrada', cantidad: 50 }, ADMIN);
        expect(insumoModel.bloquear).toHaveBeenCalledWith(7, TX);
        expect(movimiento()).toMatchObject({ tipo: 'ENTRADA', cantidad: 50, variacion: 50, existenciaResultante: 60, idCita: null, idUsuario: 1 });
    });

    test('esc.2: un consumo resta y queda asociado a la cita realizada', async () => {
        await insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: '2', idCita: 5 }, ROBERTO);
        expect(citaService.obtenerCita).toHaveBeenCalledWith(5);
        expect(movimiento()).toMatchObject({ tipo: 'CONSUMO', cantidad: 2, variacion: -2, existenciaResultante: 8, idCita: 5, idUsuario: 3 });
    });

    test('esc.3 / RN-23: un consumo mayor que la existencia -> 409 con lo disponible; nada se registra', async () => {
        const e = await detalles(insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: 10.01 }, ADMIN));
        expect(e).toEqual({ status: 409, codigo: 'EXISTENCIA_INSUFICIENTE', detalles: { existencia: 10, solicitado: 10.01 } });
        expect(insumoModel.registrarMovimiento).not.toHaveBeenCalled();
    });

    test('caso límite: el ajuste por inventario físico calcula la diferencia (±) y exige observación', async () => {
        await insumoService.registrarMovimiento(7, { tipo: 'AJUSTE', existenciaFisica: 7.5, observacion: 'Conteo mensual' }, ADMIN);
        expect(movimiento()).toMatchObject({ tipo: 'AJUSTE', cantidad: 2.5, variacion: -2.5, existenciaResultante: 7.5, observacion: 'Conteo mensual' });
        insumoModel.registrarMovimiento.mockClear();
        await insumoService.registrarMovimiento(7, { tipo: 'AJUSTE', existenciaFisica: 12, observacion: 'Conteo mensual' }, ADMIN);
        expect(movimiento()).toMatchObject({ cantidad: 2, variacion: 2, existenciaResultante: 12 });
        const e = await detalles(insumoService.registrarMovimiento(7, { tipo: 'AJUSTE', existenciaFisica: 3, cantidad: 3 }, ADMIN));
        expect(Object.keys(e.detalles).sort()).toEqual(['cantidad', 'observacion']);
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'AJUSTE', existenciaFisica: 10, observacion: 'Conteo mensual' }, ADMIN), 409, 'AJUSTE_SIN_DIFERENCIA');
    });

    test('decimales sin error de coma flotante: 0.1 + 0.2 sobre 0', async () => {
        insumoModel.bloquear.mockResolvedValue({ ...ANESTESIA, existencia: 0.1 });
        await insumoService.registrarMovimiento(7, { tipo: 'ENTRADA', cantidad: 0.2 }, ADMIN);
        expect(movimiento().existenciaResultante).toBe(0.3);
    });

    test('campos inválidos -> 422 (tipo, cantidad 0, 3 decimales, cita en una entrada)', async () => {
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'ROBO', cantidad: 1 }, ADMIN), 422, 'VALIDACION');
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'ENTRADA', cantidad: 0 }, ADMIN), 422, 'VALIDACION');
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'ENTRADA', cantidad: 1.234 }, ADMIN), 422, 'VALIDACION');
        const e = await detalles(insumoService.registrarMovimiento(7, { tipo: 'ENTRADA', cantidad: 1, idCita: 5 }, ADMIN));
        expect(e.detalles.idCita).toMatch(/Solo un consumo/);
    });

    test('insumo inactivo -> 409; inexistente -> 404', async () => {
        insumoModel.bloquear.mockResolvedValue({ ...ANESTESIA, estado: 'INACTIVO' });
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'ENTRADA', cantidad: 1 }, ADMIN), 409, 'INSUMO_INACTIVO');
        insumoModel.bloquear.mockResolvedValue(null);
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'ENTRADA', cantidad: 1 }, ADMIN), 404, 'INSUMO_NO_EXISTE');
    });

    test('R-02: el especialista solo consume, con una cita propia y REALIZADA', async () => {
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'ENTRADA', cantidad: 1 }, ROBERTO), 403, 'SIN_PERMISO');
        const e = await detalles(insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: 1 }, ROBERTO));
        expect(e).toMatchObject({ status: 422, detalles: { idCita: expect.stringMatching(/Obligatoria/) } });
        citaService.obtenerCita.mockResolvedValue({ idCita: 9, idEspecialista: 2, estado: 'REALIZADA' });
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: 1, idCita: 9 }, ROBERTO), 403, 'SIN_PERMISO');
        citaService.obtenerCita.mockResolvedValue({ idCita: 1, idEspecialista: 1, estado: 'PENDIENTE' });
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: 1, idCita: 1 }, ROBERTO), 409, 'CITA_NO_REALIZADA');
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: 1, idCita: 5 }, RECEPCION), 403, 'SIN_PERMISO');
        citaService.obtenerCita.mockRejectedValue(new ErrorNegocio(404, 'CITA_NO_EXISTE', 'Cita no encontrada'));
        await rechaza(insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: 1, idCita: 999 }, ADMIN), 404, 'CITA_NO_EXISTE');
        expect(db.transaccion).not.toHaveBeenCalled();
    });

    test('el personal puede registrar un consumo sin cita', async () => {
        await insumoService.registrarMovimiento(7, { tipo: 'CONSUMO', cantidad: 1 }, ADMIN);
        expect(citaService.obtenerCita).not.toHaveBeenCalled();
        expect(movimiento()).toMatchObject({ idCita: null, variacion: -1 });
    });

    test('listarMovimientos: filtros válidos, rango invertido -> 422, insumo inexistente -> 404', async () => {
        insumoModel.listarMovimientos.mockResolvedValue([]);
        insumoModel.contarMovimientos.mockResolvedValue(0);
        await insumoService.listarMovimientos(7, { tipo: 'consumo', desde: '2026-11-01', hasta: '2026-11-30' });
        expect(insumoModel.listarMovimientos).toHaveBeenCalledWith(expect.objectContaining({ idInsumo: 7, tipo: 'CONSUMO', desde: '2026-11-01' }));
        await rechaza(insumoService.listarMovimientos(7, { desde: '2026-11-30', hasta: '2026-11-01' }), 422, 'VALIDACION');
        insumoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(insumoService.listarMovimientos(7, {}), 404, 'INSUMO_NO_EXISTE');
    });
});

describe('Para la spec 012 (HU-95)', () => {
    test('masConsumidos usa por defecto los últimos 7 días de Bogotá; bajoMinimo delega en el modelo', async () => {
        insumoService.ahora = () => new Date('2026-11-30T15:00:00Z');
        await insumoService.masConsumidos();
        expect(insumoModel.masConsumidos).toHaveBeenCalledWith('2026-11-24', '2026-11-30', 5);
        await insumoService.masConsumidos({ desde: '2026-11-01', hasta: '2026-11-15', limite: 3 });
        expect(insumoModel.masConsumidos).toHaveBeenLastCalledWith('2026-11-01', '2026-11-15', 3);
        insumoModel.bajoMinimo.mockResolvedValue([ANESTESIA]);
        expect(await insumoService.bajoMinimo()).toEqual([ANESTESIA]);
    });
});
