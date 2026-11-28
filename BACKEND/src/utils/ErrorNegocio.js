/**
 * Error que lanzan los servicios cuando se incumple una regla de negocio o una validación.
 * El controlador lo atrapa y responde con el código HTTP indicado:
 *   404 no existe · 409 conflicto (regla de negocio) · 422 validación de campos
 */
class ErrorNegocio extends Error {
    constructor(status, codigo, mensaje, detalles = null) {
        super(mensaje);
        this.name = 'ErrorNegocio';
        this.status = status;
        this.codigo = codigo;
        this.detalles = detalles;
    }
}

module.exports = ErrorNegocio;
