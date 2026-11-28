/** utils/dinero (spec 010 · research R-02, SC-001): montos en centavos enteros. */
const { aCentavos, dePesos, sumar, formatoCop } = require('../../src/utils/dinero');

describe('dinero en centavos (SC-001)', () => {
    test('convierte textos y números con hasta 2 decimales', () => {
        expect(aCentavos('1500000.5')).toBe(150000050);
        expect(aCentavos(2400000)).toBe(240000000);
        expect(aCentavos('0.10')).toBe(10);
        expect(aCentavos('70000.00')).toBe(7000000);
    });

    test('0.1 + 0.2 da exactamente 0.30', () => {
        expect(dePesos(sumar([aCentavos('0.1'), aCentavos('0.2')]))).toBe(0.3);
    });

    test('rechaza más de 2 decimales, negativos, texto, booleanos y exponentes', () => {
        for (const malo of ['1.005', '-5', 'abc', true, '1e3', '', null, undefined, '12,5']) {
            expect(aCentavos(malo)).toBeNull();
        }
    });

    test('formato colombiano', () => {
        expect(formatoCop(240000000)).toBe('$ 2.400.000');
        expect(formatoCop(100000050)).toBe('$ 1.000.000,50');
        expect(formatoCop(0)).toBe('$ 0');
        expect(formatoCop(-5000)).toBe('-$ 50');
    });
});
