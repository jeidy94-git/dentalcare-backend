/**
 * Error que lanzan los servicios cuando se incumple una regla de negocio o una validación.
 * El controlador lo atrapa y responde con el código HTTP indicado:
 *   404 no existe · 409 conflicto (regla de negocio) · 422 validación de campos · 429 demasiados intentos
 * Opcionalmente lleva `cabeceras` HTTP que el manejador global agrega a la respuesta (p. ej. Retry-After).
 */
class ErrorNegocio extends Error {
    constructor(status, codigo, mensaje, detalles = null, cabeceras = null) {
        super(mensaje);
        this.name = 'ErrorNegocio';
        this.status = status;
        this.codigo = codigo;
        this.detalles = detalles;
        this.cabeceras = cabeceras;
    }
}

module.exports = ErrorNegocio;
