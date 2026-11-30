/**
 * Dinero en COP calculado en CENTAVOS ENTEROS (spec 010 · research R-02, SC-001).
 * MySQL guarda DECIMAL(12,2) y mysql2 lo devuelve como texto: se convierte con aCentavos() antes de
 * operar y se devuelve a pesos con dePesos() al escribir o responder. Así 0.1 + 0.2 da 0.30 exacto.
 */

const MAXIMO = 999999999999; // DECIMAL(12,2) en centavos

/** "1500000.5" | 1500000.5 -> 150000050. Inválido (más de 2 decimales, negativo, texto) -> null. */
function aCentavos(valor) {
    if (valor === null || valor === undefined || typeof valor === 'boolean') return null;
    const texto = String(valor).trim();
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(texto);
    if (!m) return null;
    const centavos = Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
    return Number.isSafeInteger(centavos) && centavos <= MAXIMO ? centavos : null;
}

/** 150000050 -> 1500000.5 (número con 2 decimales como máximo). */
function dePesos(centavos) {
    return Math.round(centavos) / 100;
}

/** Suma una lista de centavos. */
function sumar(lista) {
    return lista.reduce((total, valor) => total + valor, 0);
}

/** Centavos -> "$ 2.400.000" o "$ 1.000.000,50" (formato colombiano). */
function formatoCop(centavos) {
    const negativo = centavos < 0;
    const abs = Math.abs(Math.round(centavos));
    const pesos = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const resto = abs % 100;
    return `${negativo ? '-' : ''}$ ${pesos}${resto ? `,${String(resto).padStart(2, '0')}` : ''}`;
}

module.exports = { aCentavos, dePesos, sumar, formatoCop };
