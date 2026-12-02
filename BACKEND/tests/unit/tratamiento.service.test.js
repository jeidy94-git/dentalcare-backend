/**
 * Reglas de tratamiento.service con el modelo simulado (sin MySQL).
 * Spec 007 · HU-50..HU-55 · RN-12 y RN-13 con caso de éxito y de rechazo.
 */
jest.mock('../../src/models/tratamiento.model');

const tratamientoModel = require('../../src/models/tratamiento.model');
const tratamientoService = require('../../src/services/tratamiento.service');

const VERSION = '2026-11-28T10:00:00.000-05:00';
const unTratamiento = (extra = {}) => ({
    idTratamiento: 3, nombre: 'Resina estética', descripcion: 'Obturación', precio: 90000, duracionMin: 45, estado: 'ACTIVO',
    createdAt: VERSION, updatedAt: VERSION, ...extra,
});
const DATOS = { nombre: '  Resina en una superficie ', precio: 120000, descripcion: 'Resina de una cara', duracionMin: 45 };

const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detallesDe = (promesa) => promesa.catch((e) => e.detalles);

beforeEach(() => {
    jest.resetAllMocks();
    tratamientoService.usos.limpiar();
    tratamientoModel.buscarPorId.mockResolvedValue(unTratamiento());
    tratamientoModel.buscarPorNombre.mockResolvedValue(null);
    tratamientoModel.crear.mockResolvedValue(7);
    tratamientoModel.actualizarConVersion.mockResolvedValue(1);
    tratamientoModel.listar.mockResolvedValue([unTratamiento()]);
    tratamientoModel.contar.mockResolvedValue(1);
});

// ---------------------------------------------------------------- US1 · HU-50
describe('US1 · crear (HU-50)', () => {
    test('HU-50 esc.1 / FR-001: crea el tratamiento con los datos normalizados', async () => {
        const r = await tratamientoService.crear(DATOS);
        expect(tratamientoModel.crear).toHaveBeenCalledWith({
            nombre: 'Resina en una superficie', descripcion: 'Resina de una cara', precio: 120000, duracionMin: 45,
        });
        expect(tratamientoModel.buscarPorId).toHaveBeenCalledWith(7);
        expect(r).toEqual(unTratamiento());
    });

    test('FR-001: la duración vale 30 minutos por defecto y la descripción es opcional', async () => {
        await tratamientoService.crear({ nombre: 'Control', precio: '45000.50' });
        expect(tratamientoModel.crear).toHaveBeenCalledWith({ nombre: 'Control', descripcion: null, precio: 45000.5, duracionMin: 30 });
    });

    test('HU-50 esc.2 / RN-12: nombre ya registrado -> 409 TRATAMIENTO_DUPLICADO', async () => {
        tratamientoModel.buscarPorNombre.mockResolvedValue(unTratamiento({ idTratamiento: 9 }));
        const error = await tratamientoService.crear(DATOS).catch((e) => e);
        expect(error).toMatchObject({ status: 409, codigo: 'TRATAMIENTO_DUPLICADO', detalles: { nombre: 'Ya existe' } });
        expect(tratamientoModel.crear).not.toHaveBeenCalled();
    });

    test('HU-50 esc.3 / RN-12: precio menor a $ 1.000 -> 422', async () => {
        const detalles = await detallesDe(tratamientoService.crear({ ...DATOS, precio: 999 }));
        expect(detalles.precio).toMatch(/1\.000/);
        await expect(tratamientoService.crear({ ...DATOS, precio: 1000 })).resolves.toBeDefined(); // el mínimo exacto sí se acepta
    });

    test('RN-12: precio con 3 decimales, en notación exponencial, negativo o no numérico -> 422', async () => {
        for (const precio of [1000.123, '1e5', -5000, 'mil', true, null]) {
            const detalles = await detallesDe(tratamientoService.crear({ ...DATOS, precio }));
            expect(detalles).toHaveProperty('precio');
        }
    });

    test('FR-001: nombre fuera de 3–40, descripción > 120 o duración fuera de 15–240 -> 422', async () => {
        const detalles = await detallesDe(
            tratamientoService.crear({ nombre: 'ab', precio: 50000, descripcion: 'x'.repeat(121), duracionMin: 10 })
        );
        expect(Object.keys(detalles).sort()).toEqual(['descripcion', 'duracionMin', 'nombre']);
        expect(await detallesDe(tratamientoService.crear({ ...DATOS, duracionMin: 241 }))).toHaveProperty('duracionMin');
        expect(await detallesDe(tratamientoService.crear({ ...DATOS, nombre: 'x'.repeat(41) }))).toHaveProperty('nombre');
    });
});

// ---------------------------------------------------------------- US5 / US6 · HU-54, HU-55
describe('US5 / US6 · listar (HU-54, HU-55)', () => {
    test('FR-006: pagina y normaliza los filtros', async () => {
        const r = await tratamientoService.listar({ q: ' resina ', estado: 'activo', precioMin: '1000', precioMax: 200000, page: '2', limit: '5' });
        const esperado = { q: 'resina', estado: 'ACTIVO', precioMin: 1000, precioMax: 200000 };
        expect(tratamientoModel.listar).toHaveBeenCalledWith({ ...esperado, limit: 5, offset: 5 });
        expect(tratamientoModel.contar).toHaveBeenCalledWith(esperado);
        expect(r.meta).toEqual({ page: 2, limit: 5, total: 1 });
    });

    test('FR-007: sin filtros de precio no los envía al modelo', async () => {
        await tratamientoService.listar({});
        expect(tratamientoModel.contar).toHaveBeenCalledWith({ q: undefined, estado: undefined, precioMin: undefined, precioMax: undefined });
    });

    test('FR-007: precioMin mayor que precioMax, precios inválidos o estado inválido -> 422', async () => {
        expect(await detallesDe(tratamientoService.listar({ precioMin: 300000, precioMax: 100000 }))).toHaveProperty('precioMin');
        expect(await detallesDe(tratamientoService.listar({ precioMax: 'barato' }))).toHaveProperty('precioMax');
        await rechaza(tratamientoService.listar({ estado: 'borrado' }), 422, 'VALIDACION');
    });
});

// ---------------------------------------------------------------- US3 · HU-52
describe('US3 · cambiarEstado y exigirActivo (HU-52)', () => {
    test('HU-52 esc.1 / FR-004: desactiva un tratamiento activo', async () => {
        await tratamientoService.cambiarEstado(3, { estado: 'inactivo' });
        expect(tratamientoModel.cambiarEstado).toHaveBeenCalledWith(3, 'INACTIVO');
    });

    test('HU-52 esc.2: activa un tratamiento inactivo', async () => {
        tratamientoModel.buscarPorId.mockResolvedValue(unTratamiento({ estado: 'INACTIVO' }));
        await tratamientoService.cambiarEstado(3, { estado: 'ACTIVO' });
        expect(tratamientoModel.cambiarEstado).toHaveBeenCalledWith(3, 'ACTIVO');
    });

    test('mismo estado -> 409; estado inválido -> 422; inexistente -> 404', async () => {
        await rechaza(tratamientoService.cambiarEstado(3, { estado: 'ACTIVO' }), 409, 'MISMO_ESTADO');
        await rechaza(tratamientoService.cambiarEstado(3, { estado: 'PAUSADO' }), 422, 'VALIDACION');
        tratamientoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(tratamientoService.cambiarEstado(99, { estado: 'ACTIVO' }), 404, 'TRATAMIENTO_NO_EXISTE');
    });

    test('RN-12 / SC-002: exigirActivo devuelve el tratamiento activo y rechaza el inactivo (409) o inexistente (404)', async () => {
        expect(await tratamientoService.exigirActivo(3)).toEqual(unTratamiento());
        tratamientoModel.buscarPorId.mockResolvedValue(unTratamiento({ estado: 'INACTIVO' }));
        await rechaza(tratamientoService.exigirActivo(3), 409, 'TRATAMIENTO_INACTIVO');
        tratamientoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(tratamientoService.exigirActivo(99), 404, 'TRATAMIENTO_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US2 · HU-51
describe('US2 · actualizar (HU-51)', () => {
    const EDICION = { ...DATOS, updatedAt: VERSION };

    test('HU-51 esc.1 / FR-003: actualiza con la versión leída', async () => {
        await tratamientoService.actualizar(3, EDICION);
        expect(tratamientoModel.actualizarConVersion).toHaveBeenCalledWith(
            3,
            { nombre: 'Resina en una superficie', descripcion: 'Resina de una cara', precio: 120000, duracionMin: 45 },
            new Date(VERSION)
        );
        expect(tratamientoModel.buscarPorNombre).toHaveBeenCalledWith('Resina en una superficie', 3);
    });

    test('FR-003: otro usuario lo modificó -> 409 DATOS_DESACTUALIZADOS; sin updatedAt -> 422', async () => {
        tratamientoModel.actualizarConVersion.mockResolvedValue(0);
        await rechaza(tratamientoService.actualizar(3, EDICION), 409, 'DATOS_DESACTUALIZADOS');
        expect(await detallesDe(tratamientoService.actualizar(3, DATOS))).toHaveProperty('updatedAt');
    });

    test('HU-51 esc.2 / RN-12: precio menor a $ 1.000 -> 422; nombre de otro tratamiento -> 409', async () => {
        await rechaza(tratamientoService.actualizar(3, { ...EDICION, precio: 500 }), 422, 'VALIDACION');
        tratamientoModel.buscarPorNombre.mockResolvedValue(unTratamiento({ idTratamiento: 1 }));
        await rechaza(tratamientoService.actualizar(3, EDICION), 409, 'TRATAMIENTO_DUPLICADO');
    });

    test('inexistente -> 404', async () => {
        tratamientoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(tratamientoService.actualizar(99, EDICION), 404, 'TRATAMIENTO_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US4 · HU-53
describe('US4 · eliminar (HU-53)', () => {
    test('HU-53 esc.1 / RN-13 / FR-005: un tratamiento nunca usado se elimina', async () => {
        expect(await tratamientoService.eliminar(3)).toEqual({ eliminado: true });
        expect(tratamientoModel.eliminar).toHaveBeenCalledWith(3);
    });

    test('HU-53 esc.2 / RN-13: usado en citas -> 409 TRATAMIENTO_EN_USO que ofrece desactivarlo', async () => {
        tratamientoService.usos.registrar('citas', async (id) => (id === 3 ? [{ idCita: 1 }] : []));
        const error = await tratamientoService.eliminar(3).catch((e) => e);
        expect(error).toMatchObject({
            status: 409,
            codigo: 'TRATAMIENTO_EN_USO',
            detalles: { sugerencia: 'desactivar', usos: [{ tipo: 'citas', cantidad: 1, detalle: [{ idCita: 1 }] }] },
        });
        expect(tratamientoModel.eliminar).not.toHaveBeenCalled();
    });

    test('inexistente -> 404', async () => {
        tratamientoModel.buscarPorId.mockResolvedValue(null);
        await rechaza(tratamientoService.eliminar(99), 404, 'TRATAMIENTO_NO_EXISTE');
    });
});
