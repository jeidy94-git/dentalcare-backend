/** utils/csv · exportación del reporte de usuarios (HU-19 · FR-012). */
const { aCsv } = require('../../src/utils/csv');

describe('aCsv (FR-012)', () => {
    test('BOM UTF-8, separador ; y saltos CRLF para que Excel en español lo abra bien', () => {
        const csv = aCsv(['Nombre', 'Ciudad'], [['Andrés', 'Rionegro']]);
        expect(csv).toBe('﻿Nombre;Ciudad\r\nAndrés;Rionegro');
    });

    test('escapa ; comillas y saltos de línea encerrando el valor entre comillas', () => {
        const csv = aCsv(['a'], [['uno;dos'], ['dice "hola"'], ['línea\nnueva']]);
        expect(csv.split('\r\n').slice(1)).toEqual(['"uno;dos"', '"dice ""hola"""', '"línea\nnueva"']);
    });

    test('null y undefined quedan vacíos', () => {
        expect(aCsv(['a', 'b'], [[null, undefined]])).toBe('﻿a;b\r\n;');
    });

    test('seguridad: neutraliza fórmulas (=, +, -, @) contra inyección en hojas de cálculo', () => {
        const filas = aCsv(['a'], [['=HYPERLINK("x")'], ['+57'], ['-1'], ['@SUM(A1)']]).split('\r\n').slice(1);
        expect(filas).toEqual(['"\'=HYPERLINK(""x"")"', "'+57", "'-1", "'@SUM(A1)"]);
    });
});
