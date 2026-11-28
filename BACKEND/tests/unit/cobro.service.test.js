/**
 * cobro.service con modelos, puertos y tratamientos simulados (sin MySQL). Spec 010 · research R-01, R-04.
 * Comprueba las conexiones con las specs 002, 007 y 008 al cargarse y el orden de validación de POST /cobros.
 */
jest.mock('../../src/models/cobro.model');
jest.mock('../../src/models/plan-pago.model');
jest.mock('../../src/models/cita.model');
jest.mock('../../src/services/auditoria.service', () => ({ registrar: jest.fn(), ACCIONES: {} }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));
jest.mock('../../src/services/tratamiento.service', () => {
    const { crearRegistro } = jest.requireActual('../../src/utils/registro-verificadores');
    return { exigirActivo: jest.fn(), usos: crearRegistro('usos'), TIPOS_USO: { CITAS: 'citas', COBROS: 'cobros' } };
});

const cobroModel = require('../../src/models/cobro.model');
const citaModel = require('../../src/models/cita.model');
const db = require('../../src/config/database');
const tratamientoService = require('../../src/services/tratamiento.service');
const pendientes = require('../../src/services/pendientes.service');
const { puertos, configurar } = require('../../src/integraciones');
const ErrorNegocio = require('../../src/utils/ErrorNegocio');
const cobroService = require('../../src/services/cobro.service');

const TX = { ejecutarConsulta: jest.fn() };
const ACTOR = { idUsuario: 2, permisos: new Set(['cobros.ver', 'cobros.crear']) };
const pacientes = { obtener: jest.fn(), idPorUsuario: jest.fn(), obtenerVarios: jest.fn() };
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const VALIDO = { idPaciente: 1, tratamientos: [{ idTratamiento: 3 }], formaPago: 'CONTADO', pagos: [{ metodo: 'EFECTIVO', valor: 90000 }] };

beforeAll(() => configurar('pacientes', pacientes));

beforeEach(() => {
    jest.resetAllMocks();
    db.transaccion.mockImplementation(async (cb) => cb(TX));
    pacientes.obtener.mockResolvedValue({ idPaciente: 1, estado: 'ACTIVO' });
    tratamientoService.exigirActivo.mockResolvedValue({ idTratamiento: 3, precio: 90000, estado: 'ACTIVO' });
    cobroModel.vigentesDeCitas.mockResolvedValue(new Map());
    cobroModel.siguienteNumero.mockResolvedValue('CB-000006');
    cobroModel.insertarCobro.mockResolvedValue(6);
});

describe('conexiones con otras specs al cargarse (R-01)', () => {
    test('puerto cobros de la 008: exactamente { cobrada: false } o el cobro vigente', async () => {
        expect(await puertos.cobros.estadoCobro(1)).toEqual({ cobrada: false });
        cobroModel.vigentesDeCitas.mockResolvedValue(new Map([[5, { idCobro: 1, numero: 'CB-000001' }]]));
        expect(await puertos.cobros.estadoCobro(5)).toEqual({ cobrada: true, idCobro: 1, numero: 'CB-000001' });
    });

    test('RN-13 (007) y RN-05 (002): verificadores «cobros» y «cobros_pendientes» con el saldo en pesos', async () => {
        cobroModel.usosDeTratamiento.mockResolvedValue([{ idCobro: 3, numero: 'CB-000003' }]);
        expect(await tratamientoService.usos.buscar(5)).toEqual([{ tipo: 'cobros', cantidad: 1, detalle: [{ idCobro: 3, numero: 'CB-000003' }] }]);
        cobroModel.pendientesDeUsuario.mockResolvedValue([{ idCobro: 4, numero: 'CB-000004', saldo: 30000000 }]);
        expect(await pendientes.buscar(17)).toEqual([
            { tipo: 'cobros_pendientes', cantidad: 1, detalle: [{ idCobro: 4, numero: 'CB-000004', saldo: 300000 }] },
        ]);
    });
});

describe('POST /cobros: orden de validación (R-04)', () => {
    test('los campos se validan antes que el paciente (422 antes que 404)', async () => {
        pacientes.obtener.mockResolvedValue(null);
        await rechaza(cobroService.crear({ ...VALIDO, formaPago: 'X' }, ACTOR), 422, 'VALIDACION');
        await rechaza(cobroService.crear(VALIDO, ACTOR), 404, 'PACIENTE_NO_EXISTE');
        expect(db.transaccion).not.toHaveBeenCalled();
    });

    test('RN-20: dos cobros simultáneos de la cita -> el UNIQUE de la BD se traduce en 409 CITA_YA_COBRADA', async () => {
        citaModel.buscarPorId.mockResolvedValue({ idCita: 9, idPaciente: 1, estado: 'REALIZADA' });
        citaModel.tratamientosDe.mockResolvedValue(new Map([[9, [{ idTratamiento: 1, precio: 50000 }]]]));
        db.transaccion.mockRejectedValue(Object.assign(new Error("Duplicate entry '9' for key 'COBRO.uq_cobro_cita_vigente'"), { code: 'ER_DUP_ENTRY' }));
        const error = await cobroService.crear({ idPaciente: 1, idCita: 9, formaPago: 'PLAN_PAGO' }, ACTOR).catch((e) => e);
        expect(error).toBeInstanceOf(ErrorNegocio);
        expect(error).toMatchObject({ status: 409, codigo: 'CITA_YA_COBRADA' });
    });

    test('FR-002: con descuento igual al subtotal el total es 0 y el contado queda PAGADO sin pagos', async () => {
        cobroModel.buscarPorId.mockResolvedValue(null); // la lectura final no interesa aquí
        await rechaza(cobroService.crear({ ...VALIDO, descuento: 90000, pagos: [] }, ACTOR), 404, 'COBRO_NO_EXISTE');
        expect(cobroModel.insertarCobro).toHaveBeenCalledWith(expect.objectContaining({ subtotal: 9000000, descuento: 9000000, total: 0, estado: 'PAGADO' }), TX);
        expect(cobroModel.insertarPago).not.toHaveBeenCalled();
    });

    test('FR-002: los montos se calculan en centavos (0.1 + 0.2 cuadra con 0.3)', async () => {
        tratamientoService.exigirActivo.mockResolvedValue({ precio: 1000.3, estado: 'ACTIVO' });
        cobroModel.buscarPorId.mockResolvedValue(null);
        const pagos = [{ metodo: 'EFECTIVO', valor: 1000.1 }, { metodo: 'EFECTIVO', valor: '0.2' }];
        await rechaza(cobroService.crear({ ...VALIDO, pagos }, ACTOR), 404, 'COBRO_NO_EXISTE');
        expect(cobroModel.insertarPago).toHaveBeenCalledTimes(2);
    });

    test('PLAN_PAGO con total 0 -> 422', async () => {
        await rechaza(cobroService.crear({ ...VALIDO, formaPago: 'PLAN_PAGO', pagos: undefined, descuento: 90000 }, ACTOR), 422, 'VALIDACION');
    });
});

describe('alcance (RNF-PRI-03)', () => {
    test('el personal con cobros.ver ve todo; el paciente solo lo suyo; nadie más', async () => {
        const cobro = { idCobro: 2, idPaciente: 2 };
        cobroModel.buscarPorId.mockResolvedValue(cobro);
        await expect(cobroService.exigirAcceso(2, ACTOR)).resolves.toBe(cobro);
        pacientes.idPorUsuario.mockResolvedValue(1);
        await rechaza(cobroService.exigirAcceso(2, { idUsuario: 16, permisos: new Set() }), 403, 'SIN_PERMISO');
        pacientes.idPorUsuario.mockResolvedValue(2);
        await expect(cobroService.exigirAcceso(2, { idUsuario: 17, permisos: new Set() })).resolves.toBe(cobro);
        pacientes.idPorUsuario.mockResolvedValue(null);
        await rechaza(cobroService.exigirAcceso(2, { idUsuario: 3, permisos: new Set() }), 403, 'SIN_PERMISO');
    });
});
