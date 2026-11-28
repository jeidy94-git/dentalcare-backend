/** Verifica que el cuerpo tenga EXACTAMENTE las claves del contrato C3. */
function esperarContratoC3(body) {
    expect(Object.keys(body).sort()).toEqual(['data', 'error', 'meta', 'ok']);
    expect(typeof body.ok).toBe('boolean');
    if (body.ok) {
        expect(body.error).toBeNull();
    } else {
        expect(body.data).toBeNull();
        expect(typeof body.error.code).toBe('string');
        expect(typeof body.error.message).toBe('string');
    }
}

/** Atajo para errores: valida C3, el status y el código. */
function esperarError(res, status, code) {
    expect(res.status).toBe(status);
    esperarContratoC3(res.body);
    expect(res.body.error.code).toBe(code);
}

module.exports = { esperarContratoC3, esperarError };
