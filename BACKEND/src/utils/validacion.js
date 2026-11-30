/**
 * Utilidades que comparten todos los servicios:
 *  - Validador: acumula los errores de los campos y lanza un 422 con todos juntos.
 *  - paginar(): lee ?page y ?limit (por defecto 10, máximo 100).
 *  - normalizar(): quita tildes y pasa a minúsculas (para comparar textos).
 */

const ErrorNegocio = require('./ErrorNegocio');

class Validador {
    #errores = {};

    get errores() {
        return this.#errores;
    }

    #vacio(valor) {
        return valor === undefined || valor === null || String(valor).trim() === '';
    }

    /** Texto con longitud mínima y máxima. */
    texto(campo, valor, { obligatorio = true, min = 1, max = 255 } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        const largo = String(valor).trim().length;
        if (largo < min) this.#errores[campo] = `Mínimo ${min} caracteres`;
        else if (largo > max) this.#errores[campo] = `Máximo ${max} caracteres`;
        return this;
    }

    /** Número entero dentro de un rango. */
    entero(campo, valor, { obligatorio = true, min = 1, max = Number.MAX_SAFE_INTEGER } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        const n = Number(valor);
        if (!Number.isInteger(n)) this.#errores[campo] = 'Debe ser un número entero';
        else if (n < min || n > max) this.#errores[campo] = `Debe estar entre ${min} y ${max}`;
        return this;
    }

    /** Número decimal (por ejemplo, dinero) dentro de un rango. */
    numero(campo, valor, { obligatorio = true, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        const n = Number(valor);
        if (Number.isNaN(n)) this.#errores[campo] = 'Debe ser un número';
        else if (n < min || n > max) this.#errores[campo] = `Debe estar entre ${min} y ${max}`;
        return this;
    }

    /** El valor debe ser uno de la lista (sin importar mayúsculas). */
    enLista(campo, valor, lista, { obligatorio = true } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        if (!lista.includes(String(valor).toUpperCase())) {
            this.#errores[campo] = `Valores permitidos: ${lista.join(', ')}`;
        }
        return this;
    }

    email(campo, valor, { obligatorio = true, max = 100 } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        const texto = String(valor).trim();
        if (texto.length > max) this.#errores[campo] = `Máximo ${max} caracteres`;
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(texto)) this.#errores[campo] = 'Correo inválido';
        return this;
    }

    /** Fecha 'YYYY-MM-DD'. pasada: true exige que sea anterior a hoy. */
    fecha(campo, valor, { obligatorio = true, pasada = false } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatoria';
            return this;
        }
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(valor).trim());
        const d = m && new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        if (!m || d.getMonth() !== Number(m[2]) - 1) {
            this.#errores[campo] = 'Use el formato YYYY-MM-DD';
        } else if (pasada && d >= new Date(new Date().toDateString())) {
            this.#errores[campo] = 'Debe ser una fecha pasada';
        }
        return this;
    }

    /** Hora 'HH:MM' o 'HH:MM:SS'. */
    hora(campo, valor, { obligatorio = true } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatoria';
            return this;
        }
        if (!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(String(valor).trim())) {
            this.#errores[campo] = 'Use el formato HH:MM';
        }
        return this;
    }

    /** Solo dígitos, con longitud mínima y máxima (celulares, documentos). */
    digitos(campo, valor, { obligatorio = true, min = 1, max = 20 } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        const texto = String(valor).trim();
        if (!/^\d+$/.test(texto)) this.#errores[campo] = 'Solo se permiten números';
        else if (texto.length < min || texto.length > max) {
            this.#errores[campo] = min === max ? `Debe tener ${min} dígitos` : `Debe tener entre ${min} y ${max} dígitos`;
        }
        return this;
    }

    /** Identificador de ruta (:id): entero positivo, siempre obligatorio. */
    idPositivo(campo, valor) {
        const texto = String(valor ?? '').trim();
        if (!/^[1-9]\d{0,9}$/.test(texto) || Number(texto) > 2147483647) {
            this.#errores[campo] = 'Debe ser un identificador numérico válido';
        }
        return this;
    }

    /**
     * Fecha y hora ISO-8601 con zona (p. ej. 2026-11-27T10:00:00.000-05:00 o ...Z).
     * La usa el bloqueo optimista (updatedAt).
     */
    fechaHoraIso(campo, valor, { obligatorio = true } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        const texto = String(valor).trim();
        const formato = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;
        if (!formato.test(texto) || Number.isNaN(new Date(texto).getTime())) {
            this.#errores[campo] = 'Use fecha y hora ISO-8601 con zona (YYYY-MM-DDTHH:MM:SS.sssZ)';
        }
        return this;
    }

    /** Contraseña: 8–30 caracteres, al menos una mayúscula y un número (spec 002 HU-11, RN-06). */
    contrasena(campo, valor, { obligatorio = true } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatoria';
            return this;
        }
        const texto = String(valor);
        if (texto.length < 8 || texto.length > 30) this.#errores[campo] = 'Debe tener entre 8 y 30 caracteres';
        else if (!/[A-ZÁÉÍÓÚÑ]/.test(texto)) this.#errores[campo] = 'Debe tener al menos una mayúscula';
        else if (!/\d/.test(texto)) this.#errores[campo] = 'Debe tener al menos un número';
        return this;
    }

    /** Número de documento: 5–13 letras o dígitos, sin espacios ni símbolos (el pasaporte admite letras). */
    documento(campo, valor, { obligatorio = true } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        if (!/^[A-Za-z0-9]{5,13}$/.test(String(valor).trim())) {
            this.#errores[campo] = 'Debe tener entre 5 y 13 letras o dígitos, sin espacios ni símbolos';
        }
        return this;
    }

    /**
     * Valor monetario en COP (spec 007 · research R-02): número no negativo con hasta 2 decimales,
     * dentro de [min, max]. Rechaza textos no numéricos, booleanos y notación exponencial ("1e3").
     */
    precio(campo, valor, { obligatorio = true, min = 0, max = 9999999999.99 } = {}) {
        if (this.#vacio(valor)) {
            if (obligatorio) this.#errores[campo] = 'Obligatorio';
            return this;
        }
        const texto = String(valor).trim();
        if ((typeof valor !== 'number' && typeof valor !== 'string') || !/^\d+(\.\d{1,2})?$/.test(texto)) {
            this.#errores[campo] = 'Debe ser un valor numérico con máximo 2 decimales';
            return this;
        }
        const n = Number(texto);
        const formato = (v) => `$ ${v.toLocaleString('es-CO')}`;
        if (n < min) this.#errores[campo] = `El valor mínimo es ${formato(min)}`;
        else if (n > max) this.#errores[campo] = `El valor máximo es ${formato(max)}`;
        return this;
    }

    /** Agrega un error personalizado. */
    agregar(campo, mensaje) {
        this.#errores[campo] = mensaje;
        return this;
    }

    /** Si hubo errores, lanza un 422 con todos. */
    validar() {
        if (Object.keys(this.#errores).length > 0) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', this.#errores);
        }
    }
}

function paginar(filtros = {}) {
    const page = Math.max(1, parseInt(filtros.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(filtros.limit, 10) || 10));
    return { page, limit, offset: (page - 1) * limit };
}

function normalizar(texto) {
    return String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

/** Texto limpio o null si viene vacío. */
function limpio(valor) {
    if (valor === undefined || valor === null) return null;
    const texto = String(valor).trim();
    return texto === '' ? null : texto;
}

module.exports = { Validador, paginar, normalizar, limpio };
