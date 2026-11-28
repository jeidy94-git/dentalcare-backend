/**
 * Generador mínimo de PDF 1.4 sin dependencias (spec 010 · research R-11, Complexity Tracking).
 *
 * Solo lo que necesita un comprobante: texto en Helvetica / Helvetica-Bold (fuentes estándar, sin
 * incrustar) con codificación WinAnsi (tildes y eñes), líneas y varias páginas tamaño carta.
 * Los streams van SIN comprimir (las pruebas pueden buscar el texto). Coordenadas en puntos desde
 * la esquina inferior izquierda (612 × 792).
 *
 *   const doc = new DocumentoPdf();
 *   doc.texto(50, 740, 'Comprobante', { tamano: 16, negrita: true });
 *   doc.linea(50, 730, 562, 730);
 *   const buffer = doc.aBuffer();
 */

const ANCHO = 612;
const ALTO = 792;

// Anchos de Helvetica (1/1000 del tamaño) de los caracteres más comunes en montos; el resto ~556.
const ANCHOS = { ' ': 278, '.': 278, ',': 278, '-': 333, '$': 556, ':': 278, '/': 278, '(': 333, ')': 333, i: 222, l: 222, I: 278 };

/** Texto -> bytes latin1 escapados para un string literal de PDF. Fuera de latin1 -> '?'. */
function codificar(texto) {
    let salida = '';
    for (const c of String(texto ?? '')) {
        const codigo = c.codePointAt(0);
        if (codigo < 32) salida += ' ';
        else if (c === '\\' || c === '(' || c === ')') salida += `\\${c}`;
        else if (codigo > 255) salida += '?';
        else salida += c;
    }
    return salida;
}

/** Ancho aproximado del texto en puntos (para alinear a la derecha). */
function anchoTexto(texto, tamano) {
    let total = 0;
    // Las mayúsculas de Helvetica miden ~667-778 (D, N, C, A…): con 556 las palabras en mayúsculas se salían del margen.
    for (const c of String(texto)) total += ANCHOS[c] ?? (/[A-ZÁÉÍÓÚÑ]/.test(c) ? 700 : 556);
    return (total * tamano) / 1000;
}

const numeroPdf = (n) => Number(n.toFixed(2)).toString();

class DocumentoPdf {
    #paginas = [[]];

    get ancho() {
        return ANCHO;
    }

    get alto() {
        return ALTO;
    }

    get totalPaginas() {
        return this.#paginas.length;
    }

    #actual() {
        return this.#paginas[this.#paginas.length - 1];
    }

    /** opciones: { tamano = 10, negrita = false, alinear: 'izquierda'|'derecha', color: [r, g, b] (0–1) } */
    texto(x, y, texto, { tamano = 10, negrita = false, alinear = 'izquierda', color = null } = {}) {
        const xReal = alinear === 'derecha' ? x - anchoTexto(texto, tamano) : x;
        const relleno = color ? `${color.map(numeroPdf).join(' ')} rg ` : '';
        const restaurar = color ? ' 0 0 0 rg' : '';
        this.#actual().push(
            `${relleno}BT /${negrita ? 'F2' : 'F1'} ${numeroPdf(tamano)} Tf ${numeroPdf(xReal)} ${numeroPdf(y)} Td (${codificar(texto)}) Tj ET${restaurar}`
        );
        return this;
    }

    linea(x1, y1, x2, y2, { grosor = 0.5 } = {}) {
        this.#actual().push(`${numeroPdf(grosor)} w ${numeroPdf(x1)} ${numeroPdf(y1)} m ${numeroPdf(x2)} ${numeroPdf(y2)} l S`);
        return this;
    }

    nuevaPagina() {
        this.#paginas.push([]);
        return this;
    }

    /** Arma el archivo: objetos, tabla xref con desplazamientos en bytes y trailer. */
    aBuffer() {
        const objetos = [];
        const agregar = (contenido) => {
            objetos.push(contenido);
            return objetos.length;
        };
        agregar('<< /Type /Catalog /Pages 2 0 R >>'); //                                 1
        agregar(null); //                                                                2 (Pages, al final)
        agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); // 3
        agregar('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'); // 4

        const hijos = this.#paginas.map((comandos) => {
            const flujo = comandos.join('\n');
            const idContenido = agregar(`<< /Length ${Buffer.byteLength(flujo, 'latin1')} >>\nstream\n${flujo}\nendstream`);
            return agregar(
                `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] ` +
                `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${idContenido} 0 R >>`
            );
        });
        objetos[1] = `<< /Type /Pages /Kids [${hijos.map((id) => `${id} 0 R`).join(' ')}] /Count ${hijos.length} >>`;

        let salida = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
        const desplazamientos = [];
        objetos.forEach((contenido, i) => {
            desplazamientos.push(Buffer.byteLength(salida, 'latin1'));
            salida += `${i + 1} 0 obj\n${contenido}\nendobj\n`;
        });
        const inicioXref = Buffer.byteLength(salida, 'latin1');
        salida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
        salida += desplazamientos.map((d) => `${String(d).padStart(10, '0')} 00000 n \n`).join('');
        salida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
        return Buffer.from(salida, 'latin1');
    }
}

module.exports = { DocumentoPdf, codificar, anchoTexto };
