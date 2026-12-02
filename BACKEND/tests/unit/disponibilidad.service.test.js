/** disponibilidad.service · espacios libres (spec 008 · FR-020, RN-28 · research R-09). */
jest.mock('../../src/models/cita.model');
jest.mock('../../src/integraciones', () => ({
    puertos: {
        especialistas: { obtener: jest.fn(), listarActivos: jest.fn() },
        agenda: { franjasDelDia: jest.fn() },
    },
}));
jest.mock('../../src/services/festivos.service', () => ({ esFestivo: jest.fn() }));
jest.mock('../../src/services/tratamiento.service', () => ({ exigirActivo: jest.fn() }));

const citaModel = require('../../src/models/cita.model');
const { puertos } = require('../../src/integraciones');
const festivos = require('../../src/services/festivos.service');
const tratamientoService = require('../../src/services/tratamiento.service');
const disponibilidad = require('../../src/services/disponibilidad.service');

const LUNES = '2026-12-14';

beforeEach(() => {
    jest.resetAllMocks();
    disponibilidad.ahora = () => new Date('2026-12-14T14:20:00Z'); // lunes 09:20 en Bogotá
    festivos.esFestivo.mockResolvedValue({ festivo: false });
    puertos.agenda.franjasDelDia.mockResolvedValue([{ horaInicio: '08:00', horaFin: '10:00' }]);
    citaModel.ocupadosDelDia.mockResolvedValue([]);
    puertos.especialistas.obtener.mockResolvedValue({ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', estado: 'ACTIVO' });
    puertos.especialistas.listarActivos.mockResolvedValue([{ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', estado: 'ACTIVO' }]);
    tratamientoService.exigirActivo.mockResolvedValue({ idTratamiento: 1, duracionMin: 30, estado: 'ACTIVO' });
});

describe('espacios (FR-020)', () => {
    test('FR-020: inicios cada 15 minutos dentro de la franja, sin los ocupados', async () => {
        disponibilidad.ahora = () => new Date('2026-12-07T13:00:00Z'); // una semana antes: nada ha pasado
        citaModel.ocupadosDelDia.mockResolvedValue([{ horaInicio: '08:30', horaFin: '09:00' }]);
        const r = await disponibilidad.espacios({ idEspecialista: 1, desde: LUNES, hasta: LUNES, duracion: 30 });
        expect(r.map((e) => e.horaInicio)).toEqual(['08:00', '09:00', '09:15', '09:30']);
        expect(r[0]).toEqual({ fecha: LUNES, horaInicio: '08:00', horaFin: '08:30' });
    });

    test('FR-020: hoy no se ofrecen las horas que ya pasaron', async () => {
        const r = await disponibilidad.espacios({ idEspecialista: 1, desde: LUNES, hasta: LUNES, duracion: 30 });
        expect(r.map((e) => e.horaInicio)).toEqual(['09:30']);
    });

    test('RN-28 / FR-026: los festivos no tienen espacios', async () => {
        festivos.esFestivo.mockResolvedValue({ festivo: true, nombre: 'Navidad' });
        expect(await disponibilidad.espacios({ idEspecialista: 1, desde: '2026-12-25', hasta: '2026-12-25', duracion: 30 })).toEqual([]);
        expect(puertos.agenda.franjasDelDia).not.toHaveBeenCalled();
    });
});

describe('paraPaciente (HU-68 esc.1)', () => {
    test('HU-68 esc.1 / FR-020: por tratamiento y especialista, con su nombre', async () => {
        disponibilidad.ahora = () => new Date('2026-12-07T13:00:00Z');
        const r = await disponibilidad.paraPaciente({ tratamiento: '1', especialista: '1', desde: LUNES, hasta: LUNES });
        expect(r[0]).toEqual({ idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez', fecha: LUNES, horaInicio: '08:00', horaFin: '08:30' });
        expect(r).toHaveLength(7);
    });

    test('FR-020: sin tratamiento o con un rango de más de 31 días -> 422', async () => {
        await expect(disponibilidad.paraPaciente({ especialista: '1' })).rejects.toMatchObject({ status: 422 });
        await expect(disponibilidad.paraPaciente({ tratamiento: '1', desde: '2026-12-14', hasta: '2027-02-01' })).rejects.toMatchObject({ status: 422 });
    });

    test('sin especialista recorre todos los activos', async () => {
        await disponibilidad.paraPaciente({ tratamiento: '1', desde: LUNES, hasta: LUNES });
        expect(puertos.especialistas.listarActivos).toHaveBeenCalled();
    });
});
