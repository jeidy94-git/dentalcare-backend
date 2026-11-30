/**
 * Punto de extensión de "acciones pendientes" de un usuario (spec 002 · RN-05, HU-16 esc. 3 · research R-05).
 *
 * La gestión de usuarios necesita saber si un usuario tiene citas futuras o cobros pendientes,
 * pero esas tablas son de las specs 008 (citas) y 010 (cobros). Cada una registra aquí su verificador:
 *
 *   pendientes.registrarVerificador(pendientes.TIPOS.CITAS_FUTURAS, async (idUsuario) => [...citas]);
 *
 * Mientras ninguna spec registre verificadores, `buscar` devuelve [].
 * Desde la spec 007 usa la fábrica compartida utils/registro-verificadores (mismo comportamiento).
 */

const { crearRegistro } = require('../utils/registro-verificadores');

const TIPOS = Object.freeze({
    CITAS_FUTURAS: 'citas_futuras',
    COBROS_PENDIENTES: 'cobros_pendientes',
});

const registro = crearRegistro('pendientes');

module.exports = {
    TIPOS,
    registrarVerificador: registro.registrar,
    buscar: registro.buscar,
    limpiar: registro.limpiar,
};
