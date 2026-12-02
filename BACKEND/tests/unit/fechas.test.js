/** utils/fechas · zona America/Bogota (constitución IV · spec 008 research R-04). */
const f = require('../../src/utils/fechas');

describe('utilidades de fecha (R-04)', () => {
    test('ahoraBogota convierte el instante a la fecha y hora de Bogotá (UTC-5)', () => {
        expect(f.ahoraBogota(new Date('2026-12-01T03:30:00Z'))).toMatchObject({ fecha: '2026-11-30', hora: '22:30' });
    });

    test('inicioDe y textoSqlBogota son inversos', () => {
        const inicio = f.inicioDe('2026-12-07', '09:00');
        expect(inicio.toISOString()).toBe('2026-12-07T14:00:00.000Z');
        expect(f.textoSqlBogota(inicio)).toBe('2026-12-07 09:00:00');
    });

    test('sumarMinutos y aMinutos; más allá de la medianoche -> null', () => {
        expect(f.sumarMinutos('09:00', 45)).toBe('09:45');
        expect(f.sumarMinutos('23:30', 45)).toBeNull();
        expect(f.aMinutos('14:15')).toBe(855);
    });

    test('diaSemana ISO (1 = lunes, 7 = domingo) y rangos', () => {
        expect(f.diaSemana('2026-12-07')).toBe(1);
        expect(f.diaSemana('2026-12-06')).toBe(7);
        expect(f.sumarDias('2026-12-31', 1)).toBe('2027-01-01');
        expect(f.rangoFechas('2026-12-30', '2027-01-01')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
    });

    test('RN-14: seCruzan no cuenta los extremos que solo se tocan', () => {
        expect(f.seCruzan('09:00', '09:30', '09:15', '10:00')).toBe(true);
        expect(f.seCruzan('09:00', '09:30', '09:30', '10:00')).toBe(false);
        expect(f.seCruzan('09:00', '12:00', '10:00', '10:30')).toBe(true);
    });
});

describe('sumarMeses y diasEntre (spec 010 · R-06)', () => {
    test('FR-017: mensual conserva el día y recorta al último del mes sin arrastrar', () => {
        expect(f.sumarMeses('2027-01-31', 1)).toBe('2027-02-28');
        expect(f.sumarMeses('2027-01-31', 2)).toBe('2027-03-31');
        expect(f.sumarMeses('2028-01-31', 1)).toBe('2028-02-29');
        expect(f.sumarMeses('2026-11-15', 2)).toBe('2027-01-15');
        expect(f.sumarMeses('2026-12-10', 0)).toBe('2026-12-10');
    });

    test('diasEntre cuenta días de calendario (días de mora)', () => {
        expect(f.diasEntre('2026-11-10', '2026-11-28')).toBe(18);
        expect(f.diasEntre('2026-12-31', '2027-01-01')).toBe(1);
        expect(f.diasEntre('2026-11-28', '2026-11-28')).toBe(0);
    });
});
