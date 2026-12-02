/**
 * Puerto `cobros`: estado de cobro de una cita (HU-58, HU-61). Lo implementa la spec 010.
 *  estadoCobro(idCita) -> { cobrada: boolean }
 */
module.exports = {
    estadoCobro: async () => ({ cobrada: false }),
};
