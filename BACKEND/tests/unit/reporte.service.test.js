/** reporte.service · reporte de usuarios por rol y estado (HU-19 · FR-012). */
jest.mock('../../src/models/usuario.model');

const usuarioModel = require('../../src/models/usuario.model');
const reporteService = require('../../src/services/reporte.service');

const u = (idUsuario, idRol, nombreRol, estado) => ({
    idUsuario, nombre: `N${idUsuario}`, apellido: `A${idUsuario}`, correo: `u${idUsuario}@x.co`, tipoDocumento: 'CC',
    numeroDocumento: `10${idUsuario}`, celular: `300000000${idUsuario}`, direccion: 'Calle 1', ciudad: 'Rionegro',
    idRol, nombreRol, estado,
});

beforeEach(() => {
    jest.resetAllMocks();
    usuarioModel.listarParaReporte.mockResolvedValue([
        u(1, 1, 'ADMINISTRADOR', 'ACTIVO'),
        u(3, 3, 'ESPECIALISTA', 'ACTIVO'),
        u(4, 3, 'ESPECIALISTA', 'INACTIVO'),
    ]);
});

describe('reporte de usuarios (HU-19)', () => {
    test('HU-19 esc.1 / FR-012: totales por estado y por rol', async () => {
        const r = await reporteService.usuarios({});
        expect(r.totales).toEqual({
            total: 3,
            porEstado: { ACTIVO: 2, INACTIVO: 1 },
            porRol: [
                { idRol: 1, nombreRol: 'ADMINISTRADOR', activos: 1, inactivos: 0, total: 1 },
                { idRol: 3, nombreRol: 'ESPECIALISTA', activos: 1, inactivos: 1, total: 2 },
            ],
        });
        expect(r.usuarios).toHaveLength(3);
        expect(r.filtros).toEqual({ rol: null, estado: null });
    });

    test('HU-19 esc.1: los filtros rol y estado llegan normalizados al modelo', async () => {
        await reporteService.usuarios({ rol: '3', estado: 'inactivo' });
        expect(usuarioModel.listarParaReporte).toHaveBeenCalledWith({ rol: 3, estado: 'INACTIVO' });
    });

    test('FR-012: formato=csv devuelve el archivo DENTRO del sobre C3', async () => {
        const r = await reporteService.usuarios({ formato: 'CSV' });
        expect(r.nombreArchivo).toMatch(/^usuarios-\d{4}-\d{2}-\d{2}\.csv$/);
        expect(r.tipoContenido).toBe('text/csv;charset=utf-8');
        const lineas = r.contenido.split('\r\n');
        expect(lineas[0]).toBe('﻿Nombre;Apellido;Tipo documento;Número documento;Correo;Celular;Dirección;Ciudad;Rol;Estado');
        expect(lineas).toHaveLength(4);
    });

    test('FR-012: formato=pdf -> 422 FORMATO_NO_SOPORTADO (el PDF lo imprime el frontend)', async () => {
        await expect(reporteService.usuarios({ formato: 'pdf' })).rejects.toMatchObject({
            status: 422,
            codigo: 'FORMATO_NO_SOPORTADO',
        });
        await expect(reporteService.usuarios({ formato: 'xls' })).rejects.toMatchObject({ status: 422 });
    });

    test('filtros inválidos -> 422', async () => {
        await expect(reporteService.usuarios({ estado: 'x' })).rejects.toMatchObject({ status: 422 });
        await expect(reporteService.usuarios({ rol: 'abc' })).rejects.toMatchObject({ status: 422 });
    });
});
