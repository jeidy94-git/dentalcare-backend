/** utils/pdf (spec 010 · research R-11, FR-014): generador mínimo sin dependencias. */
const { DocumentoPdf, codificar, anchoTexto } = require('../../src/utils/pdf');

describe('DocumentoPdf (FR-014)', () => {
    test('estructura válida: cabecera, xref con desplazamientos correctos y %%EOF', () => {
        const pdf = new DocumentoPdf().texto(50, 740, 'Comprobante', { tamano: 16, negrita: true }).linea(50, 730, 562, 730).aBuffer();
        const texto = pdf.toString('latin1');
        expect(texto.startsWith('%PDF-1.4')).toBe(true);
        expect(texto.trimEnd().endsWith('%%EOF')).toBe(true);

        const inicioXref = Number(/startxref\n(\d+)/.exec(texto)[1]);
        expect(texto.slice(inicioXref, inicioXref + 4)).toBe('xref');
        const entradas = [...texto.slice(inicioXref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
        entradas.forEach((desplazamiento, i) => {
            expect(texto.slice(desplazamiento).startsWith(`${i + 1} 0 obj`)).toBe(true);
        });
        expect(texto).toContain('(Comprobante) Tj');
        expect(texto).toContain('/F2 16 Tf');
    });

    test('tildes y eñes en latin1 (WinAnsi); paréntesis y barras escapados; fuera de latin1 -> ?', () => {
        expect(codificar('Andrés Ñ (x) \\')).toBe('Andrés Ñ \\(x\\) \\\\');
        expect(codificar('🙂')).toBe('?');
        const pdf = new DocumentoPdf().texto(10, 10, 'Andrés Núñez').aBuffer();
        expect(pdf.includes(Buffer.from('Andrés Núñez', 'latin1'))).toBe(true);
    });

    test('varias páginas -> /Count 2; alinear a la derecha resta el ancho', () => {
        const doc = new DocumentoPdf().texto(10, 10, 'uno').nuevaPagina().texto(562, 10, '$ 1.000', { alinear: 'derecha', color: [0.8, 0, 0] });
        expect(doc.totalPaginas).toBe(2);
        const texto = doc.aBuffer().toString('latin1');
        expect(texto).toContain('/Count 2');
        expect(texto).toContain(`${Number((562 - anchoTexto('$ 1.000', 10)).toFixed(2))} 10 Td`);
        expect(texto).toContain('0.8 0 0 rg');
    });
});
