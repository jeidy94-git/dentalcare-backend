/** permiso.service · agrupado por módulo (HU-08 esc.1, HU-10 · FR-014, FR-018). */
jest.mock('../../src/models/permiso.model');

const permisoModel = require('../../src/models/permiso.model');
const permisoService = require('../../src/services/permiso.service');
const { agruparPorModulo } = permisoService;

const p = (idPermiso, modulo, accion) => ({ idPermiso, modulo, accion, nombre: `${modulo}.${accion}`, descripcion: '' });

describe('agruparPorModulo', () => {
    test('FR-014: agrupa conservando el orden y quita el módulo de cada permiso', () => {
        const grupos = agruparPorModulo([p(31, 'citas', 'ver'), p(32, 'citas', 'crear'), p(1, 'roles', 'ver')]);
        expect(grupos).toEqual([
            {
                modulo: 'citas',
                permisos: [
                    { idPermiso: 31, accion: 'ver', nombre: 'citas.ver', descripcion: '' },
                    { idPermiso: 32, accion: 'crear', nombre: 'citas.crear', descripcion: '' },
                ],
            },
            { modulo: 'roles', permisos: [{ idPermiso: 1, accion: 'ver', nombre: 'roles.ver', descripcion: '' }] },
        ]);
    });

    test('lista vacía -> sin grupos', () => {
        expect(agruparPorModulo([])).toEqual([]);
    });
});

describe('listarCatalogo (HU-08 esc.1)', () => {
    test('devuelve los grupos y el total de permisos', async () => {
        permisoModel.listarCatalogo.mockResolvedValue([p(31, 'citas', 'ver'), p(51, 'cobros', 'anular')]);
        const r = await permisoService.listarCatalogo();
        expect(r.total).toBe(2);
        expect(r.grupos.map((g) => g.modulo)).toEqual(['citas', 'cobros']);
    });
});
