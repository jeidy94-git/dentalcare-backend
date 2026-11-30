/**
 * Fábrica de registros de verificadores (spec 007 · research R-03).
 * La usan los pendientes de usuarios (spec 002, RN-05) y los usos de tratamientos (spec 007, RN-13).
 */
const { crearRegistro } = require('../../src/utils/registro-verificadores');

describe('crearRegistro (R-03)', () => {
    test('RN-13: sin verificadores no hay resultados', async () => {
        expect(await crearRegistro('usos').buscar(1)).toEqual([]);
    });

    test('RN-13: devuelve solo los tipos con resultados, con su cantidad y detalle', async () => {
        const registro = crearRegistro('usos');
        registro.registrar('citas', async (id) => (id === 3 ? [{ idCita: 1 }, { idCita: 2 }] : []));
        registro.registrar('cobros', async () => null);
        expect(await registro.buscar(3)).toEqual([{ tipo: 'citas', cantidad: 2, detalle: [{ idCita: 1 }, { idCita: 2 }] }]);
        expect(await registro.buscar(4)).toEqual([]);
    });

    test('cada registro es independiente (usuarios y tratamientos no se mezclan)', async () => {
        const a = crearRegistro('a');
        const b = crearRegistro('b');
        a.registrar('citas', async () => [1]);
        expect(await b.buscar(1)).toEqual([]);
        b.registrar('citas', async () => [2]); // el mismo tipo en otro registro sí se permite
        expect(await b.buscar(1)).toEqual([{ tipo: 'citas', cantidad: 1, detalle: [2] }]);
    });

    test('rechaza tipos duplicados y verificadores que no son funciones; limpiar los quita', async () => {
        const registro = crearRegistro('usos de prueba');
        registro.registrar('citas', async () => [1]);
        expect(() => registro.registrar('citas', async () => [])).toThrow(/usos de prueba/);
        expect(() => registro.registrar('cobros', 'no-funcion')).toThrow();
        registro.limpiar();
        expect(await registro.buscar(1)).toEqual([]);
    });
});
