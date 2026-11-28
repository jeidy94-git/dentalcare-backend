/**
 * Fechas dinámicas para las pruebas de citas (spec 008): siempre en el futuro, en el día de la semana
 * pedido y nunca en festivo (cálculo local), para que las pruebas no caduquen.
 */
const { ahoraBogota, sumarDias, diaSemana } = require('../../src/utils/fechas');
const { calcularFestivosColombia } = require('../../src/services/festivos.service');

const esFestivo = (fecha) => calcularFestivosColombia(Number(fecha.slice(0, 4))).some((f) => f.fecha === fecha);

/** Primer día con ese día de la semana (1 = lunes) a partir de hoy + 7 * semanas días, que no sea festivo. */
function proximoDiaHabil(dia = 1, { semanas = 2 } = {}) {
    let fecha = sumarDias(ahoraBogota().fecha, 7 * semanas);
    while (diaSemana(fecha) !== dia || esFestivo(fecha)) fecha = sumarDias(fecha, 1);
    return fecha;
}

/** Próxima Navidad (siempre festivo). */
function proximaNavidad() {
    const { fecha } = ahoraBogota();
    const anio = Number(fecha.slice(0, 4)) + (fecha.slice(5) >= '12-20' ? 1 : 0);
    return `${anio}-12-25`;
}

module.exports = { proximoDiaHabil, proximaNavidad, esFestivo };
