/**
 * Fábrica de registros de verificadores (spec 007 · research R-03).
 *
 * Permite que una spec pregunte por datos que pertenecen a specs posteriores sin depender de ellas.
 * Ejemplo: "¿este tratamiento se usa en citas o cobros?" (RN-13) o "¿este usuario tiene pendientes?" (RN-05).
 * Cada spec dueña de esos datos registra un verificador:
 *
 *   const usos = crearRegistro('usos de tratamiento');
 *   usos.registrar('citas', async (idTratamiento) => [...citas]);   // spec 008
 *   await usos.buscar(3);  // -> [{ tipo: 'citas', cantidad: 2, detalle: [...] }]
 *
 * Un verificador devuelve un arreglo con el detalle (vacío o null si no hay nada).
 */

function crearRegistro(nombre) {
    const verificadores = new Map();

    return {
        registrar(tipo, verificador) {
            if (typeof verificador !== 'function') {
                throw new Error(`El verificador de ${nombre} "${tipo}" debe ser una función`);
            }
            if (verificadores.has(tipo)) {
                throw new Error(`Ya existe un verificador de ${nombre} para "${tipo}"`);
            }
            verificadores.set(tipo, verificador);
        },

        /** [{ tipo, cantidad, detalle }] solo de los tipos que tienen algo. */
        async buscar(id) {
            const resultado = [];
            for (const [tipo, verificador] of verificadores) {
                const detalle = (await verificador(id)) || [];
                if (detalle.length > 0) resultado.push({ tipo, cantidad: detalle.length, detalle });
            }
            return resultado;
        },

        /** Quita todos los verificadores (pruebas). */
        limpiar() {
            verificadores.clear();
        },
    };
}

module.exports = { crearRegistro };
