/** auditoria.service · bitácora y bloqueo por intentos (spec 003 · FR-003, RNF-SEG-05 · research R-02/R-03). */
jest.mock('../../src/models/auditoria.model');

const auditoriaModel = require('../../src/models/auditoria.model');
const auditoria = require('../../src/services/auditoria.service');
const { calcularBloqueo } = auditoria;

const MIN = 60 * 1000;

beforeEach(() => jest.resetAllMocks());

describe('calcularBloqueo (RNF-SEG-05)', () => {
    test('RNF-SEG-05: menos de 5 fallos -> no bloquea', () => {
        expect(calcularBloqueo([4 * MIN, 3 * MIN, 2 * MIN, MIN])).toEqual({ bloqueado: false });
    });

    test('RNF-SEG-05: 5 fallos en 15 min -> bloquea 15 min contados desde el quinto', () => {
        const r = calcularBloqueo([10 * MIN, 8 * MIN, 6 * MIN, 4 * MIN, 2 * MIN]);
        expect(r.bloqueado).toBe(true);
        expect(r.segundosRestantes).toBe(13 * 60);
    });

    test('RNF-SEG-05: el bloqueo termina 15 min después del quinto fallo', () => {
        expect(calcularBloqueo([20 * MIN, 19 * MIN, 18 * MIN, 17 * MIN, 16 * MIN])).toEqual({ bloqueado: false });
    });

    test('RNF-SEG-05: 5 fallos repartidos en más de 15 min -> no bloquea', () => {
        expect(calcularBloqueo([25 * MIN, 20 * MIN, 10 * MIN, 5 * MIN, MIN])).toEqual({ bloqueado: false });
    });

    test('el bloqueo se mantiene aunque el primer fallo de la serie ya tenga más de 15 min', () => {
        // fallos a -16, -12, -8, -4 y -2 min: los 5 caben en 14 min y el quinto fue hace 2 -> bloqueado 13 min más
        expect(calcularBloqueo([16 * MIN, 12 * MIN, 8 * MIN, 4 * MIN, 2 * MIN])).toEqual({ bloqueado: true, segundosRestantes: 13 * 60 });
    });
});

describe('estadoBloqueo y registrar', () => {
    test('FR-003: consulta los fallos del correo en una ventana de 30 min', async () => {
        auditoriaModel.edadesFallosRecientes.mockResolvedValue([5 * MIN, 4 * MIN, 3 * MIN, 2 * MIN, MIN]);
        expect(await auditoria.estadoBloqueo('a@x.co')).toEqual({ bloqueado: true, segundosRestantes: 14 * 60 });
        expect(auditoriaModel.edadesFallosRecientes).toHaveBeenCalledWith('a@x.co', 30);
    });

    test('R-03: registra el evento con los campos permitidos', async () => {
        await auditoria.registrar({ accion: 'LOGIN_OK', idUsuario: 1, correo: 'a@x.co', ip: '::1' });
        expect(auditoriaModel.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'LOGIN_OK', idUsuario: 1, correo: 'a@x.co', ip: '::1' }));
    });

    test('R-03: si la bitácora falla, no rompe la operación principal', async () => {
        auditoriaModel.registrar.mockRejectedValue(new Error('BD caída'));
        await expect(auditoria.registrar({ accion: 'LOGOUT', idUsuario: 1 })).resolves.toBeUndefined();
    });

    test('R-03: recorta correo e ip a la longitud de la columna', async () => {
        await auditoria.registrar({ accion: 'LOGIN_FALLIDO', correo: `${'x'.repeat(60)}@x.co`, ip: 'y'.repeat(80) });
        const evento = auditoriaModel.registrar.mock.calls[0][0];
        expect(evento.correo.length).toBeLessThanOrEqual(40);
        expect(evento.ip.length).toBeLessThanOrEqual(45);
    });
});
