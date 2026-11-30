/**
 * indicador.service con el modelo, la 011 y el puerto de especialistas simulados (sin MySQL). Spec 012 · HU-91..HU-96.
 */
jest.mock('../../src/models/indicador.model');
jest.mock('../../src/services/insumo.service', () => ({ masConsumidos: jest.fn() }));

const indicadorModel = require('../../src/models/indicador.model');
const insumoService = require('../../src/services/insumo.service');
const { configurar, restaurar } = require('../../src/integraciones');
const indicadorService = require('../../src/services/indicador.service');

const ADMIN = { idUsuario: 1, permisos: new Set(['tablero.ver', 'insumos.ver', 'cobros.ver']) };
const RECEPCION = { idUsuario: 2, permisos: new Set(['cobros.ver']) };
const ESPECIALISTA = { idUsuario: 3, permisos: new Set(['citas.ver']) };
const TABLERO_SIN_INSUMOS = { idUsuario: 4, permisos: new Set(['tablero.ver']) };
const ROBERTO = { idEspecialista: 1, idUsuario: 3, nombre: 'Roberto', apellido: 'Gómez', estado: 'ACTIVO' };
const LAURA = { idEspecialista: 2, idUsuario: 5, nombre: 'Laura', apellido: 'Pérez', estado: 'ACTIVO' };
const especialistas = { obtener: jest.fn(), idPorUsuario: jest.fn(), listarActivos: jest.fn() };
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });

beforeAll(() => configurar('especialistas', especialistas));
afterAll(() => restaurar('especialistas'));

beforeEach(() => {
    jest.resetAllMocks();
    indicadorService.ahora = () => new Date('2026-11-30T15:00:00Z'); // 10:00 en Bogotá
    especialistas.listarActivos.mockResolvedValue([ROBERTO, LAURA]);
    especialistas.obtener.mockResolvedValue(null);
    indicadorModel.tratamientosPorEspecialista.mockResolvedValue([]);
    indicadorModel.tratamientosTop.mockResolvedValue([]);
    indicadorModel.recaudadoPorMetodo.mockResolvedValue([]);
    indicadorModel.recaudadoPorEspecialista.mockResolvedValue([]);
    indicadorModel.facturado.mockResolvedValue({ total: 0, cobros: 0 });
    indicadorModel.insumosEnAlerta.mockResolvedValue([]);
    insumoService.masConsumidos.mockResolvedValue([]);
});

describe('acceso (research R-01)', () => {
    test('HU-91..93 aceptan tablero.ver o cobros.ver; rechazan al especialista', async () => {
        await expect(indicadorService.ingresosDia({}, RECEPCION)).resolves.toBeDefined();
        await expect(indicadorService.tratamientosTop({}, TABLERO_SIN_INSUMOS)).resolves.toBeDefined();
        await rechaza(indicadorService.tratamientosPorEspecialista({}, ESPECIALISTA), 403, 'SIN_PERMISO');
        await rechaza(indicadorService.ingresosDia({}, undefined), 403, 'SIN_PERMISO');
    });

    test('HU-95 exige tablero.ver + insumos.ver; HU-96 exige tablero.ver', async () => {
        await rechaza(indicadorService.insumos({}, TABLERO_SIN_INSUMOS), 403, 'SIN_PERMISO');
        await rechaza(indicadorService.insumos({}, RECEPCION), 403, 'SIN_PERMISO');
        await rechaza(indicadorService.mensual({}, RECEPCION), 403, 'SIN_PERMISO');
        await expect(indicadorService.mensual({}, TABLERO_SIN_INSUMOS)).resolves.toBeDefined();
    });
});

describe('HU-91 · tratamientos por especialista', () => {
    test('incluye a todos los activos con 0, marca al mayor y ordena', async () => {
        indicadorModel.tratamientosPorEspecialista.mockResolvedValue([{ idEspecialista: 2, tratamientos: 3, cobros: 2 }]);
        const r = await indicadorService.tratamientosPorEspecialista({}, ADMIN);
        expect(indicadorModel.tratamientosPorEspecialista).toHaveBeenCalledWith('2026-11-30', '2026-11-30');
        expect(r.fecha).toBe('2026-11-30');
        expect(r.total).toBe(3);
        expect(r.sinDatos).toBe(false);
        expect(r.especialistas).toEqual([
            { idEspecialista: 2, nombre: 'Laura', apellido: 'Pérez', tratamientos: 3, cobros: 2, esMayor: true },
            { idEspecialista: 1, nombre: 'Roberto', apellido: 'Gómez', tratamientos: 0, cobros: 0, esMayor: false },
        ]);
    });

    test('un especialista ya inactivo con cobros aparece con su nombre por el puerto', async () => {
        especialistas.obtener.mockResolvedValue({ idEspecialista: 9, nombre: 'Ana', apellido: 'Ruiz', estado: 'INACTIVO' });
        indicadorModel.tratamientosPorEspecialista.mockResolvedValue([{ idEspecialista: 9, tratamientos: 1, cobros: 1 }]);
        const r = await indicadorService.tratamientosPorEspecialista({ fecha: '2026-11-02' }, ADMIN);
        expect(especialistas.obtener).toHaveBeenCalledWith(9);
        expect(r.especialistas[0]).toMatchObject({ idEspecialista: 9, nombre: 'Ana', esMayor: true });
    });

    test('sin cobros: sinDatos y nadie es el mayor; fecha inválida -> 422', async () => {
        const r = await indicadorService.tratamientosPorEspecialista({}, ADMIN);
        expect(r).toMatchObject({ total: 0, sinDatos: true, mensaje: 'Sin datos para el periodo' });
        expect(r.especialistas.every((e) => !e.esMayor)).toBe(true);
        await rechaza(indicadorService.tratamientosPorEspecialista({ fecha: '30/11/2026' }, ADMIN), 422, 'VALIDACION');
    });
});

describe('HU-92 · tratamientos más vendidos', () => {
    test('mes en curso y límite 5 por defecto; mes explícito y límite', async () => {
        await indicadorService.tratamientosTop({}, ADMIN);
        expect(indicadorModel.tratamientosTop).toHaveBeenCalledWith('2026-11-01', '2026-11-30', 5);
        await indicadorService.tratamientosTop({ mes: '2026-02', limite: '3' }, ADMIN);
        expect(indicadorModel.tratamientosTop).toHaveBeenLastCalledWith('2026-02-01', '2026-02-28', 3);
    });

    test('valida el mes y el límite', async () => {
        await rechaza(indicadorService.tratamientosTop({ mes: '2026-13' }, ADMIN), 422, 'VALIDACION');
        await rechaza(indicadorService.tratamientosTop({ limite: '0' }, ADMIN), 422, 'VALIDACION');
        await rechaza(indicadorService.tratamientosTop({ limite: '21' }, ADMIN), 422, 'VALIDACION');
    });
});

describe('HU-93 · ingresos del día', () => {
    test('los tres métodos siempre presentes y total redondeado', async () => {
        indicadorModel.recaudadoPorMetodo.mockResolvedValue([
            { metodo: 'EFECTIVO', total: 100000.1, pagos: 2 },
            { metodo: 'TRANSFERENCIA', total: 50000.2, pagos: 1 },
        ]);
        const r = await indicadorService.ingresosDia({ fecha: '2026-11-29' }, RECEPCION);
        expect(indicadorModel.recaudadoPorMetodo).toHaveBeenCalledWith('2026-11-29', '2026-11-29');
        expect(r).toMatchObject({ fecha: '2026-11-29', total: 150000.3, pagos: 3, sinDatos: false });
        expect(r.porMetodo.map((m) => m.metodo)).toEqual(['EFECTIVO', 'TARJETA', 'TRANSFERENCIA']);
        expect(r.porMetodo[1]).toEqual({ metodo: 'TARJETA', total: 0, pagos: 0 });
    });
});

describe('HU-95 · insumos', () => {
    test('por defecto los últimos 7 días; incluye alerta si hay insumos bajos', async () => {
        indicadorModel.insumosEnAlerta.mockResolvedValue([{ idInsumo: 7, nombre: 'Guantes', existencia: 2, umbral: 5 }]);
        const r = await indicadorService.insumos({}, ADMIN);
        expect(insumoService.masConsumidos).toHaveBeenCalledWith({ desde: '2026-11-24', hasta: '2026-11-30', limite: 5 });
        expect(indicadorModel.insumosEnAlerta).toHaveBeenCalledWith(5);
        expect(r.alerta).toMatch(/^1 insumo\(s\) con baja existencia/);
        expect(r.sinDatos).toBe(false);
    });

    test('rango invertido -> 422; sin datos -> mensaje', async () => {
        await rechaza(indicadorService.insumos({ desde: '2026-11-10', hasta: '2026-11-01' }, ADMIN), 422, 'VALIDACION');
        const r = await indicadorService.insumos({ desde: '2026-11-01', hasta: '2026-11-05' }, ADMIN);
        expect(r).toMatchObject({ desde: '2026-11-01', hasta: '2026-11-05', alerta: null, sinDatos: true });
    });
});

describe('HU-96 · panel mensual', () => {
    test('arma las series y nombra los cobros sin cita', async () => {
        indicadorModel.facturado.mockResolvedValue({ total: 300000, cobros: 3 });
        indicadorModel.recaudadoPorMetodo.mockResolvedValue([{ metodo: 'TARJETA', total: 200000, pagos: 2 }]);
        indicadorModel.recaudadoPorEspecialista.mockResolvedValue([
            { idEspecialista: null, total: 50000 },
            { idEspecialista: 1, total: 150000 },
        ]);
        const r = await indicadorService.mensual({ mes: '2026-10' }, ADMIN);
        expect(indicadorModel.facturado).toHaveBeenCalledWith('2026-10-01', '2026-10-31');
        expect(insumoService.masConsumidos).toHaveBeenCalledWith({ desde: '2026-10-01', hasta: '2026-10-31', limite: 10 });
        expect(r.ganancias).toEqual({ facturadoNeto: 300000, cobros: 3 });
        expect(r.pagosTotales.total).toBe(200000);
        expect(r.pagosPorEspecialista).toEqual([
            { idEspecialista: 1, especialista: 'Roberto Gómez', total: 150000 },
            { idEspecialista: null, especialista: 'Sin especialista (cobros sin cita)', total: 50000 },
        ]);
        expect(r.sinDatos).toBe(false);
    });

    test('mes vacío -> sinDatos', async () => {
        const r = await indicadorService.mensual({}, ADMIN);
        expect(r).toMatchObject({ mes: '2026-11', sinDatos: true, mensaje: 'Sin datos para el periodo' });
    });
});
