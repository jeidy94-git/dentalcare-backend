/**
 * Validación compartida de un pago, abono o devolución (spec 010 · HU-78, HU-86, HU-87, HU-83).
 * Un pago es { metodo: EFECTIVO|TARJETA|TRANSFERENCIA, valor > 0 (2 decimales), referencia (3–40) }:
 * la referencia es obligatoria si el método no es EFECTIVO.
 */

const { aCentavos } = require('./dinero');

const METODOS = ['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'];

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

/**
 * Agrega al Validador `v` los errores del pago con el prefijo de campo dado ('pagos[0]', 'devolucion', '')
 * y devuelve el pago normalizado { metodo, valor (centavos), referencia } o null si no es un objeto.
 */
function leerPago(v, prefijo, pago) {
    const campo = (nombre) => (prefijo ? `${prefijo}.${nombre}` : nombre);
    if (!pago || typeof pago !== 'object' || Array.isArray(pago)) {
        v.agregar(prefijo || 'pago', 'Debe ser un pago { metodo, valor, referencia }');
        return null;
    }
    const metodo = texto(pago.metodo).toUpperCase();
    v.enLista(campo('metodo'), pago.metodo, METODOS);
    const valor = aCentavos(pago.valor);
    if (pago.valor === undefined || pago.valor === null || pago.valor === '') v.agregar(campo('valor'), 'Obligatorio');
    else if (valor === null || typeof pago.valor === 'boolean') v.agregar(campo('valor'), 'Debe ser un valor numérico con máximo 2 decimales');
    else if (valor <= 0) v.agregar(campo('valor'), 'Debe ser mayor que 0');
    const referencia = texto(pago.referencia);
    if (metodo && metodo !== 'EFECTIVO' && METODOS.includes(metodo) && !referencia) {
        v.agregar(campo('referencia'), 'Obligatoria para pagos con tarjeta o transferencia');
    } else if (referencia) {
        v.texto(campo('referencia'), referencia, { min: 3, max: 40 });
    }
    return { metodo, valor, referencia: referencia || null };
}

module.exports = { METODOS, leerPago };
