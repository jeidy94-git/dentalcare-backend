/**
 * Punto de extensión de pendientes (spec 002 · RN-05, HU-16 esc. 3 · research R-05).
 * Las specs 008 (citas) y 010 (cobros) registrarán aquí sus verificadores.
 */
const pendientes = require('../../src/services/pendientes.service');

afterEach(() => pendientes.limpiar());

describe('pendientes.service (RN-05)', () => {
    test('RN-05: sin verificadores registrados no hay pendientes', async () => {
        expect(await pendientes.buscar(1)).toEqual([]);
    });

    test('RN-05: devuelve los pendientes que informa cada verificador, con su cantidad', async () => {
        pendientes.registrarVerificador(pendientes.TIPOS.CITAS_FUTURAS, async (id) =>
            id === 3 ? [{ idCita: 10 }, { idCita: 11 }] : []
        );
        pendientes.registrarVerificador(pendientes.TIPOS.COBROS_PENDIENTES, async () => []);

        expect(await pendientes.buscar(3)).toEqual([
            { tipo: 'citas_futuras', cantidad: 2, detalle: [{ idCita: 10 }, { idCita: 11 }] },
        ]);
        expect(await pendientes.buscar(4)).toEqual([]);
    });

    test('no permite registrar dos veces el mismo tipo', () => {
        pendientes.registrarVerificador('citas_futuras', async () => []);
        expect(() => pendientes.registrarVerificador('citas_futuras', async () => [])).toThrow();
    });

    test('el verificador debe ser una función', () => {
        expect(() => pendientes.registrarVerificador('x', 'no-funcion')).toThrow();
    });
});
