/**
 * festivos.service · Nager.Date + caché + cálculo local + ajustes (spec 008 · RN-28, FR-026, FR-027 · research R-02).
 * fetch se simula: estas pruebas nunca salen a la red.
 */
const festivos = require('../../src/services/festivos.service');

// Las 18 fechas de ley de 2026 que devolvió Nager.Date el 2026-11-28 (sin la «Virgen de Chiquinquirá»).
const LEY_2026 = [
    '2026-01-01', '2026-01-12', '2026-03-23', '2026-04-02', '2026-04-03', '2026-05-01', '2026-05-18', '2026-06-08',
    '2026-06-15', '2026-06-29', '2026-07-20', '2026-08-07', '2026-08-17', '2026-10-12', '2026-11-02', '2026-11-16',
    '2026-12-08', '2026-12-25',
];
const RESPUESTA_NAGER = [
    ...LEY_2026.map((date) => ({ date, localName: date === '2026-12-25' ? 'Navidad' : `Festivo ${date}`, countryCode: 'CO', global: true, types: ['Public'] })),
    { date: '2026-07-13', localName: 'Día de la Virgen de Chiquinquirá', countryCode: 'CO', global: true, types: ['Public'] },
];
const respuesta = (cuerpo, status = 200) => ({ ok: status < 400, status, json: async () => cuerpo });
const entorno = { ...process.env };

let fetchSimulado;
beforeEach(() => {
    festivos.limpiarCache();
    fetchSimulado = jest.spyOn(global, 'fetch');
    process.env.FESTIVOS_MODO = 'api';
    process.env.FESTIVOS_EXCLUIR = '';
    process.env.FESTIVOS_INCLUIR = '';
});
afterEach(() => {
    fetchSimulado.mockRestore();
    process.env = { ...entorno };
});

describe('cálculo local de los festivos de ley (respaldo, R-02)', () => {
    test('RN-28: 2026 coincide con las 18 fechas de ley de Nager.Date', () => {
        expect(festivos.calcularFestivosColombia(2026).map((f) => f.fecha)).toEqual(LEY_2026);
    });

    test('Pascua y Ley Emiliani: Jueves Santo 2026-04-02, San José se traslada al lunes 23 de marzo', () => {
        const lista = festivos.calcularFestivosColombia(2026);
        expect(lista).toContainEqual({ fecha: '2026-04-02', nombre: 'Jueves Santo' });
        expect(lista).toContainEqual({ fecha: '2026-03-23', nombre: 'Día de San José' });
    });

    test('2027 también tiene 18 festivos, todos los trasladables en lunes', () => {
        const lista = festivos.calcularFestivosColombia(2027);
        expect(lista).toHaveLength(18);
        expect(lista.find((f) => f.nombre === 'Día de la Raza').fecha).toBe('2027-10-18');
    });
});

describe('festivosDe con Nager.Date (FR-027)', () => {
    test('FR-027: la primera consulta va a Nager.Date (sin datos personales) y la segunda sale de la caché', async () => {
        fetchSimulado.mockResolvedValue(respuesta(RESPUESTA_NAGER));
        const primera = await festivos.festivosDe(2026);
        expect(primera.fuente).toBe('nager');
        expect(primera.festivos).toHaveLength(19);
        expect(fetchSimulado).toHaveBeenCalledWith('https://date.nager.at/api/v3/PublicHolidays/2026/CO', expect.objectContaining({ signal: expect.any(Object) }));

        const segunda = await festivos.festivosDe(2026);
        expect(segunda.fuente).toBe('cache');
        expect(fetchSimulado).toHaveBeenCalledTimes(1);
    });

    test('RN-28: si la red falla, usa el cálculo local y NO lo cachea (la siguiente vuelve a intentar)', async () => {
        fetchSimulado.mockRejectedValueOnce(new Error('ECONNREFUSED')).mockResolvedValueOnce(respuesta(RESPUESTA_NAGER));
        const sinRed = await festivos.festivosDe(2026);
        expect(sinRed.fuente).toBe('calculo-local');
        expect(sinRed.festivos.map((f) => f.fecha)).toEqual(LEY_2026);
        expect((await festivos.festivosDe(2026)).fuente).toBe('nager');
    });

    test('RN-28: HTTP 5xx o carga inválida también caen al cálculo local, informando la falla (spec 013)', async () => {
        fetchSimulado.mockResolvedValueOnce(respuesta({ error: 'caído' }, 503));
        const caido = await festivos.festivosDe(2026);
        expect(caido.fuente).toBe('calculo-local');
        expect(caido.errorProveedor).toEqual({ status: 503, code: 'PROVEEDOR_NO_DISPONIBLE', message: expect.any(String) });
        fetchSimulado.mockResolvedValueOnce(respuesta([{ fecha: 'mal' }]));
        const invalido = await festivos.festivosDe(2026);
        expect(invalido.fuente).toBe('calculo-local');
        expect(invalido.errorProveedor).toMatchObject({ status: 502, code: 'PROVEEDOR_RESPUESTA_INVALIDA' });
    });

    test('spec 013: con respuesta de Nager.Date, errorProveedor es null', async () => {
        fetchSimulado.mockResolvedValue(respuesta(RESPUESTA_NAGER));
        expect((await festivos.festivosDe(2026)).errorProveedor).toBeNull();
    });

    test('FESTIVOS_MODO=local no usa la red', async () => {
        process.env.FESTIVOS_MODO = 'local';
        expect((await festivos.festivosDe(2026)).fuente).toBe('calculo-local');
        expect(fetchSimulado).not.toHaveBeenCalled();
    });

    test('ajustes: FESTIVOS_EXCLUIR quita fechas y FESTIVOS_INCLUIR agrega otras con su nombre', async () => {
        process.env.FESTIVOS_EXCLUIR = '2026-07-13';
        process.env.FESTIVOS_INCLUIR = '2026-12-31:Cierre del consultorio, 2027-01-02:Otro año';
        fetchSimulado.mockResolvedValue(respuesta(RESPUESTA_NAGER));
        const r = await festivos.festivosDe(2026);
        expect(r.festivos.map((f) => f.fecha)).not.toContain('2026-07-13');
        expect(r.festivos).toContainEqual({ fecha: '2026-12-31', nombre: 'Cierre del consultorio' });
        expect(r.festivos).toHaveLength(19);
        expect(r.ajustes).toEqual({ excluidos: ['2026-07-13'], incluidos: [{ fecha: '2026-12-31', nombre: 'Cierre del consultorio' }] });
    });

    test('FR-027: año fuera de 2000–2100 o no numérico -> 422', async () => {
        await expect(festivos.festivosDe(1990)).rejects.toMatchObject({ status: 422, codigo: 'VALIDACION' });
        await expect(festivos.festivosDe('abc')).rejects.toMatchObject({ status: 422 });
    });
});

describe('spec 013 · modo estricto: las fallas de Nager.Date se exponen como 502 / 503 / 504', () => {
    const estricto = () => festivos.festivosDe(2026, { estricto: true });
    const conCabeceras = (status, cabeceras) => ({ ...respuesta({}, status), headers: new Headers(cabeceras) });

    test('FR-002: tiempo agotado (AbortSignal.timeout) -> 504 PROVEEDOR_TIEMPO_AGOTADO', async () => {
        process.env.FESTIVOS_TIMEOUT_MS = '1500';
        fetchSimulado.mockRejectedValueOnce(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
        await expect(estricto()).rejects.toMatchObject({
            status: 504, codigo: 'PROVEEDOR_TIEMPO_AGOTADO', detalles: { proveedor: 'Nager.Date', timeoutMs: 1500 },
        });
    });

    test('FR-002: el proveedor responde 504 -> 504', async () => {
        fetchSimulado.mockResolvedValueOnce(respuesta({}, 504));
        await expect(estricto()).rejects.toMatchObject({ status: 504, codigo: 'PROVEEDOR_TIEMPO_AGOTADO', detalles: { statusProveedor: 504 } });
    });

    test('FR-002: sin conexión (DNS / conexión rechazada) -> 503 PROVEEDOR_NO_DISPONIBLE con la causa', async () => {
        fetchSimulado.mockRejectedValueOnce(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } }));
        await expect(estricto()).rejects.toMatchObject({
            status: 503, codigo: 'PROVEEDOR_NO_DISPONIBLE', detalles: { proveedor: 'Nager.Date', causa: 'ENOTFOUND' },
        });
    });

    test('FR-002: el proveedor responde 503 o 429 -> 503 y se reenvía su Retry-After', async () => {
        fetchSimulado.mockResolvedValueOnce(conCabeceras(503, { 'Retry-After': '120' }));
        await expect(estricto()).rejects.toMatchObject({ status: 503, codigo: 'PROVEEDOR_NO_DISPONIBLE', cabeceras: { 'Retry-After': '120' } });
        fetchSimulado.mockResolvedValueOnce(respuesta({}, 429));
        await expect(estricto()).rejects.toMatchObject({ status: 503, detalles: { statusProveedor: 429 }, cabeceras: null });
    });

    test('FR-002: otro error HTTP del proveedor (500, 404) -> 502 PROVEEDOR_RESPUESTA_INVALIDA', async () => {
        fetchSimulado.mockResolvedValueOnce(respuesta({}, 500));
        await expect(estricto()).rejects.toMatchObject({ status: 502, codigo: 'PROVEEDOR_RESPUESTA_INVALIDA', detalles: { statusProveedor: 500 } });
        fetchSimulado.mockResolvedValueOnce(respuesta({}, 404));
        await expect(estricto()).rejects.toMatchObject({ status: 502, detalles: { statusProveedor: 404 } });
    });

    test('FR-002: JSON inválido, arreglo vacío o formato inesperado -> 502', async () => {
        fetchSimulado.mockResolvedValueOnce({ ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <'); } });
        await expect(estricto()).rejects.toMatchObject({ status: 502, message: 'Nager.Date devolvió un JSON inválido' });
        fetchSimulado.mockResolvedValueOnce(respuesta([]));
        await expect(estricto()).rejects.toMatchObject({ status: 502, message: 'Nager.Date devolvió un formato inesperado' });
        fetchSimulado.mockResolvedValueOnce(respuesta([{ date: '25/12/2026', localName: 'Navidad' }]));
        await expect(estricto()).rejects.toMatchObject({ status: 502 });
    });

    test('FR-004: un error del proveedor no se cachea; la caché vigente sí se usa en modo estricto', async () => {
        fetchSimulado.mockResolvedValueOnce(respuesta({}, 500)).mockResolvedValueOnce(respuesta(RESPUESTA_NAGER));
        await expect(estricto()).rejects.toMatchObject({ status: 502 });
        expect((await estricto()).fuente).toBe('nager');
        fetchSimulado.mockRejectedValueOnce(new TypeError('fetch failed'));
        expect((await estricto()).fuente).toBe('cache');
        expect(fetchSimulado).toHaveBeenCalledTimes(2);
    });

    test('FR-005: FESTIVOS_MODO=local no consulta al proveedor, ni siquiera en modo estricto', async () => {
        process.env.FESTIVOS_MODO = 'local';
        expect(await estricto()).toMatchObject({ fuente: 'calculo-local', errorProveedor: null });
        expect(fetchSimulado).not.toHaveBeenCalled();
    });

    test('FR-006 / RN-28: con Nager.Date caído, agendar en Navidad sigue rechazándose con 422 FECHA_FESTIVA', async () => {
        fetchSimulado.mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
        await expect(festivos.exigirNoFestivo('2026-12-25')).rejects.toMatchObject({ status: 422, codigo: 'FECHA_FESTIVA' });
    });
});

describe('esFestivo (FR-026)', () => {
    test('FR-026: Navidad es festivo con su nombre; un lunes hábil no', async () => {
        process.env.FESTIVOS_MODO = 'local';
        expect(await festivos.esFestivo('2026-12-25')).toEqual({ festivo: true, nombre: 'Navidad' });
        expect(await festivos.esFestivo('2026-12-07')).toEqual({ festivo: false });
    });
});
