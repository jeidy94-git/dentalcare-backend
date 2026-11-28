/**
 * Punto de extensión de "acciones pendientes" de un usuario (spec 002 · RN-05, HU-16 esc. 3 · research R-05).
 *
 * La gestión de usuarios necesita saber si un usuario tiene citas futuras o cobros pendientes,
 * pero esas tablas son de las specs 008 (citas) y 010 (cobros). Cada una registra aquí su verificador:
 *
 *   pendientes.registrarVerificador(pendientes.TIPOS.CITAS_FUTURAS, async (idUsuario) => [...citas]);
 *
 * Un verificador devuelve un arreglo con el detalle de lo pendiente (vacío si no hay nada).
 * Mientras ninguna spec registre verificadores, `buscar` devuelve [].
 */

const TIPOS = Object.freeze({
    CITAS_FUTURAS: 'citas_futuras',
    COBROS_PENDIENTES: 'cobros_pendientes',
});

const verificadores = new Map();

function registrarVerificador(tipo, verificador) {
    if (typeof verificador !== 'function') {
        throw new Error(`El verificador de pendientes "${tipo}" debe ser una función`);
    }
    if (verificadores.has(tipo)) {
        throw new Error(`Ya existe un verificador de pendientes para "${tipo}"`);
    }
    verificadores.set(tipo, verificador);
}

/** Pendientes del usuario: [{ tipo, cantidad, detalle }] solo de los tipos que tienen algo. */
async function buscar(idUsuario) {
    const resultado = [];
    for (const [tipo, verificador] of verificadores) {
        const detalle = (await verificador(idUsuario)) || [];
        if (detalle.length > 0) resultado.push({ tipo, cantidad: detalle.length, detalle });
    }
    return resultado;
}

/** Quita todos los verificadores (para pruebas). */
function limpiar() {
    verificadores.clear();
}

module.exports = { TIPOS, registrarVerificador, buscar, limpiar };
