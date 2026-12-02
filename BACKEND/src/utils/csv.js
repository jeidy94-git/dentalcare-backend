/**
 * Generación de CSV para los reportes (spec 002 · HU-19 · research R-10).
 *  - BOM UTF-8 y separador ';' para que Excel en español abra bien las tildes y columnas.
 *  - Escapa ';', comillas y saltos de línea según RFC 4180.
 *  - Neutraliza fórmulas (valores que empiezan por = + - @) contra inyección en hojas de cálculo.
 */

const SEPARADOR = ';';
const BOM = '﻿';

function celda(valor) {
    if (valor === undefined || valor === null) return '';
    let texto = String(valor);
    if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
    if (/[;"\r\n]/.test(texto)) texto = `"${texto.replace(/"/g, '""')}"`;
    return texto;
}

/** encabezados: string[]; filas: any[][] -> texto CSV completo. */
function aCsv(encabezados, filas) {
    const lineas = [encabezados, ...filas].map((fila) => fila.map(celda).join(SEPARADOR));
    return BOM + lineas.join('\r\n');
}

module.exports = { aCsv };
