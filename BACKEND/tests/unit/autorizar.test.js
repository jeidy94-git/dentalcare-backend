/**
 * Middleware autorizar · RNF-SEG-04, SC-002 (research R-04).
 * Denegación por defecto: sin el permiso exacto -> 403 SIN_PERMISO.
 */
const autorizar = require('../../src/middlewares/autorizar');
const ErrorNegocio = require('../../src/utils/ErrorNegocio');

function ejecutar(middleware, usuario) {
    const req = { usuario };
    const next = jest.fn();
    let error = null;
    try {
        middleware(req, {}, next);
    } catch (e) {
        error = e;
    }
    return { next, error };
}

const admin = { idUsuario: 1, permisos: new Set(['roles.ver', 'roles.crear']) };

describe('autorizar (RNF-SEG-04)', () => {
    test('SC-002: con el permiso requerido deja pasar', () => {
        const { next, error } = ejecutar(autorizar('roles.crear'), admin);
        expect(error).toBeNull();
        expect(next).toHaveBeenCalledTimes(1);
    });

    test('SC-002: sin el permiso responde 403 SIN_PERMISO', () => {
        const { next, error } = ejecutar(autorizar('roles.eliminar'), admin);
        expect(next).not.toHaveBeenCalled();
        expect(error).toBeInstanceOf(ErrorNegocio);
        expect(error.status).toBe(403);
        expect(error.codigo).toBe('SIN_PERMISO');
    });

    test('exige TODOS los permisos indicados', () => {
        const { error } = ejecutar(autorizar('roles.ver', 'roles.editar'), admin);
        expect(error.status).toBe(403);
    });

    test('sin usuario autenticado responde 401 TOKEN_REQUERIDO', () => {
        const { error } = ejecutar(autorizar('roles.ver'), undefined);
        expect(error.status).toBe(401);
        expect(error.codigo).toBe('TOKEN_REQUERIDO');
    });

    test('un permiso con otra capitalización no se acepta', () => {
        const { error } = ejecutar(autorizar('ROLES.VER'), admin);
        expect(error.status).toBe(403);
    });

    test('declarar autorizar() sin permisos es un error de programación', () => {
        expect(() => autorizar()).toThrow();
    });
});
