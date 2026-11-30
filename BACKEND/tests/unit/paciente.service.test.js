/**
 * paciente.service con modelos y servicios de otras specs simulados (sin MySQL). Spec 006 · research R-02..R-12.
 * Las validaciones de identidad son las REALES de usuario.service (002): se reutilizan, no se copian (R-03).
 */
jest.mock('../../src/models/paciente-gestion.model');
jest.mock('../../src/models/paciente-ficha.model');
jest.mock('../../src/models/paciente.model');
jest.mock('../../src/models/usuario.model');
jest.mock('../../src/models/rol.model');
jest.mock('../../src/services/auditoria.service', () => ({ registrar: jest.fn(), ACCIONES: {} }));
jest.mock('../../src/config/database', () => ({ transaccion: jest.fn(), ejecutarConsulta: jest.fn() }));
jest.mock('../../src/services/cita.service', () => ({ dePaciente: jest.fn(), cambiarEstado: jest.fn() }));
jest.mock('../../src/services/cobro.service', () => ({ dePaciente: jest.fn() }));
jest.mock('../../src/services/usuario.service', () => {
    const real = jest.requireActual('../../src/services/usuario.service');
    return {
        validarDatosPersonales: real.validarDatosPersonales.bind(real),
        normalizar: real.normalizar.bind(real),
        verificarDuplicados: jest.fn(),
    };
});

const gestionModel = require('../../src/models/paciente-gestion.model');
const fichaModel = require('../../src/models/paciente-ficha.model');
const pacienteModel = require('../../src/models/paciente.model');
const usuarioModel = require('../../src/models/usuario.model');
const rolModel = require('../../src/models/rol.model');
const auditoria = require('../../src/services/auditoria.service');
const db = require('../../src/config/database');
const citaService = require('../../src/services/cita.service');
const cobroService = require('../../src/services/cobro.service');
const usuarioService = require('../../src/services/usuario.service');
const { configurar, restaurar } = require('../../src/integraciones');
const pacienteService = require('../../src/services/paciente.service');

const { edadEn, normalizarDocumento } = pacienteService;
const TX = { ejecutarConsulta: jest.fn() };
const HOY = new Date('2026-11-29T15:00:00Z'); // 10:00 en Bogotá
const RECEPCION = {
    idUsuario: 2,
    correo: 'recepcion@dentalcare.com',
    permisos: new Set(['pacientes.ver', 'pacientes.crear', 'pacientes.editar', 'pacientes.cambiar_estado']),
};
const ADMIN = { idUsuario: 1, correo: 'admin@dentalcare.com', permisos: new Set([...RECEPCION.permisos, 'pacientes.eliminar']) };
const rechaza = (promesa, status, codigo) => expect(promesa).rejects.toMatchObject({ status, codigo });
const detalles = async (promesa) => {
    try {
        await promesa;
    } catch (error) {
        return { status: error.status, codigo: error.codigo, detalles: error.detalles };
    }
    throw new Error('Se esperaba un error');
};

const ADULTO = {
    nombre: 'Lucía', apellido: 'Restrepo Gil', tipoDocumento: 'CC', numeroDocumento: '1036000201',
    fechaNacimiento: '1990-05-14', sexo: 'f', correo: 'Lucia.Restrepo@Gmail.com', celular: '3005550101',
    direccion: 'Calle 49 # 50-12', ciudad: 'Rionegro', eps: 'Sura', contactoEmergencia: 'Mario Restrepo',
    telefonoEmergencia: '3005550102', autorizaDatosSensibles: true,
};
const ACUDIENTE = { nombre: 'Diana Mejía', tipoDocumento: 'CC', numeroDocumento: '43.000.111', parentesco: 'Madre', celular: '3004440001' };
const MENOR = {
    ...ADULTO, nombre: 'Sara', apellido: 'Ríos Mejía', tipoDocumento: 'TI', numeroDocumento: '1036000202',
    fechaNacimiento: '2014-03-08', correo: 'sara.rios@gmail.com', celular: '3004440002', acudiente: ACUDIENTE,
};
const BASE = {
    idPaciente: 3, idUsuario: 30, nombreRol: 'PACIENTE', nombre: 'Lucía', apellido: 'Restrepo Gil', tipoDocumento: 'CC',
    numeroDocumento: '1036000201', correo: 'lucia.restrepo@gmail.com', celular: '3005550101', direccion: 'Calle 49 # 50-12',
    ciudad: 'Rionegro', fechaNacimiento: '1990-05-14', sexo: 'F', eps: 'Sura', contactoEmergencia: 'Mario Restrepo',
    telefonoEmergencia: '3005550102', acudiente: null, autorizaDatosSensibles: true, estado: 'ACTIVO', fichaCompleta: true,
};
const CITA = {
    idCita: 9, fecha: '2026-12-03', horaInicio: '09:00', horaFin: '09:45', estado: 'PENDIENTE',
    especialista: { idEspecialista: 1, nombre: 'Roberto', apellido: 'Martínez' }, tratamientos: [], total: 0,
};

beforeEach(() => {
    jest.resetAllMocks();
    pacienteService.ahora = () => HOY;
    db.transaccion.mockImplementation(async (cb) => cb(TX));
    rolModel.idPorNombre.mockResolvedValue(4);
    usuarioModel.crear.mockResolvedValue(30);
    pacienteModel.crearFichaMinima.mockResolvedValue(3);
    gestionModel.buscarPorId.mockResolvedValue(BASE);
    citaService.dePaciente.mockResolvedValue([]);
    cobroService.dePaciente.mockResolvedValue({ cobros: [], saldoTotal: 0 });
});

afterAll(() => restaurar());

describe('utilidades', () => {
    test('edadEn cuenta los años cumplidos (el día del cumpleaños ya cuenta)', () => {
        expect(edadEn('2008-11-29', '2026-11-29')).toBe(18);
        expect(edadEn('2008-11-30', '2026-11-29')).toBe(17);
        expect(edadEn('2008-12-01', '2026-11-29')).toBe(17);
        expect(edadEn('2008-10-30', '2026-11-29')).toBe(18);
    });

    test('caso límite: el documento CC/TI se normaliza a dígitos; el pasaporte conserva sus letras', () => {
        expect(normalizarDocumento('cc', '1.036.555')).toBe('1036555');
        expect(normalizarDocumento('TI', ' 1036 000 202 ')).toBe('1036000202');
        expect(normalizarDocumento('PAS', 'AB-123')).toBe('AB-123');
        expect(normalizarDocumento('CC', undefined)).toBeUndefined();
    });
});

describe('RN-11: verificadores de uso registrados al cargarse (R-10)', () => {
    test('«citas» (008) y «cobros» (010); la 009 podrá registrar «historia_clinica»', async () => {
        citaService.dePaciente.mockResolvedValue([CITA]);
        cobroService.dePaciente.mockResolvedValue({ cobros: [{ idCobro: 1, numero: 'CB-000001' }], saldoTotal: 0 });
        expect(await pacienteService.usos.buscar(1)).toEqual([
            { tipo: 'citas', cantidad: 1, detalle: [{ idCita: 9, fecha: '2026-12-03', estado: 'PENDIENTE' }] },
            { tipo: 'cobros', cantidad: 1, detalle: [{ idCobro: 1, numero: 'CB-000001' }] },
        ]);
        expect(citaService.dePaciente).toHaveBeenCalledWith(1);
        expect(pacienteService.TIPOS_USO.HISTORIA_CLINICA).toBe('historia_clinica');
    });
});

describe('HU-42 · crear', () => {
    test('esc.1: crea USUARIO (rol PACIENTE, contraseña aleatoria bcrypt) + PACIENTE + ficha en UNA transacción', async () => {
        const res = await pacienteService.crear(ADULTO, RECEPCION, { ip: '::1' });

        expect(usuarioService.verificarDuplicados).toHaveBeenCalledWith(
            expect.objectContaining({ correo: 'lucia.restrepo@gmail.com', numeroDocumento: '1036000201', celular: '3005550101' })
        );
        expect(rolModel.idPorNombre).toHaveBeenCalledWith('PACIENTE');
        const [datosUsuario, tx] = usuarioModel.crear.mock.calls[0];
        expect(tx).toBe(TX);
        expect(datosUsuario).toMatchObject({ idRol: 4, nombre: 'Lucía', correo: 'lucia.restrepo@gmail.com', tipoDocumento: 'CC' });
        expect(datosUsuario.contrasenaHash).toMatch(/^\$2[aby]\$10\$[./A-Za-z0-9]{53}$/);
        expect(pacienteModel.crearFichaMinima).toHaveBeenCalledWith(30, TX);
        expect(fichaModel.guardarFicha).toHaveBeenCalledWith(3, {
            fechaNacimiento: '1990-05-14', sexo: 'F', eps: 'Sura', contactoEmergencia: 'Mario Restrepo', telefonoEmergencia: '3005550102',
        }, TX);
        expect(fichaModel.guardarAcudiente).not.toHaveBeenCalled();
        expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({
            accion: 'CREAR_PACIENTE', idUsuario: 2, entidad: 'PACIENTE', idEntidad: 3, ip: '::1',
        }));
        expect(res).toMatchObject({ idPaciente: 3, edad: 36, menorDeEdad: false, saldoPendiente: 0, proximasCitas: [] });
        expect(res).not.toHaveProperty('nombreRol');
    });

    test('caso límite: «1.036.000.201» se guarda como 1036000201', async () => {
        await pacienteService.crear({ ...ADULTO, numeroDocumento: '1.036.000.201' }, RECEPCION);
        expect(usuarioModel.crear.mock.calls[0][0].numeroDocumento).toBe('1036000201');
    });

    test('esc.2: documento o correo duplicado -> el 409 de la 002, sin transacción', async () => {
        const { ErrorNegocio } = { ErrorNegocio: require('../../src/utils/ErrorNegocio') };
        usuarioService.verificarDuplicados.mockRejectedValue(new ErrorNegocio(409, 'DUPLICADO', 'Ya existe', { numeroDocumento: 'Ya está registrado' }));
        await rechaza(pacienteService.crear(ADULTO, RECEPCION), 409, 'DUPLICADO');
        expect(db.transaccion).not.toHaveBeenCalled();
    });

    test('esc.3: menor de 18 sin acudiente -> 422 details.acudiente', async () => {
        const { acudiente, ...sinAcudiente } = MENOR;
        const e = await detalles(pacienteService.crear(sinAcudiente, RECEPCION));
        expect(e).toMatchObject({ status: 422, codigo: 'VALIDACION' });
        expect(e.detalles.acudiente).toMatch(/menores de 18/);
    });

    test('esc.3: acudiente incompleto -> 422 por cada campo; completo -> se guarda con el documento normalizado', async () => {
        const e = await detalles(pacienteService.crear({ ...MENOR, acudiente: { nombre: 'Di', tipoDocumento: 'TI' } }, RECEPCION));
        expect(Object.keys(e.detalles).sort()).toEqual(['acudiente.nombre', 'acudiente.numeroDocumento', 'acudiente.parentesco', 'acudiente.tipoDocumento']);

        const res = await pacienteService.crear(MENOR, RECEPCION);
        expect(fichaModel.guardarAcudiente).toHaveBeenCalledWith(3, {
            nombre: 'Diana Mejía', tipoDocumento: 'CC', numeroDocumento: '43000111', parentesco: 'Madre', celular: '3004440001',
        }, TX);
        expect(res.idPaciente).toBe(3);
    });

    test('quien cumple 18 hoy ya no necesita acudiente', async () => {
        const { acudiente, ...sinAcudiente } = MENOR;
        await pacienteService.crear({ ...sinAcudiente, fechaNacimiento: '2008-11-29' }, RECEPCION);
        expect(fichaModel.guardarAcudiente).not.toHaveBeenCalled();
        await rechaza(pacienteService.crear({ ...sinAcudiente, fechaNacimiento: '2008-11-30' }, RECEPCION), 422, 'VALIDACION');
    });

    test('esc.4: campos obligatorios vacíos se señalan todos juntos', async () => {
        const e = await detalles(pacienteService.crear({}, RECEPCION));
        expect(e.status).toBe(422);
        expect(Object.keys(e.detalles)).toEqual(expect.arrayContaining([
            'nombre', 'apellido', 'correo', 'tipoDocumento', 'numeroDocumento', 'celular', 'direccion', 'ciudad',
            'fechaNacimiento', 'eps', 'contactoEmergencia', 'telefonoEmergencia', 'autorizaDatosSensibles',
        ]));
        expect(e.detalles).not.toHaveProperty('sexo'); // opcional
    });

    test('R-03: desviaciones heredadas de USUARIO con errores claros (RC, nombre > 20, celular de 13, sin correo)', async () => {
        const e = await detalles(pacienteService.crear({
            ...ADULTO, tipoDocumento: 'RC', nombre: 'Maximiliano Alejandro', celular: '3005550101123', correo: '',
        }, RECEPCION));
        expect(e.detalles.tipoDocumento).toMatch(/registro civil \(RC\) aún no está soportado/);
        expect(e.detalles.nombre).toBe('Máximo 20 caracteres');
        expect(e.detalles.celular).toBe('Debe tener entre 10 y 12 dígitos');
        expect(e.detalles.correo).toBe('Obligatorio');
    });

    test('Ley 1581, fecha futura, más de 120 años y sexo fuera de la lista', async () => {
        let e = await detalles(pacienteService.crear({ ...ADULTO, autorizaDatosSensibles: 'si' }, RECEPCION));
        expect(e.detalles.autorizaDatosSensibles).toMatch(/Ley 1581/);
        e = await detalles(pacienteService.crear({ ...ADULTO, fechaNacimiento: '2999-01-01', sexo: 'X' }, RECEPCION));
        expect(e.detalles).toMatchObject({ fechaNacimiento: 'Debe ser una fecha pasada', sexo: 'Valores permitidos: F, M, OTRO' });
        e = await detalles(pacienteService.crear({ ...ADULTO, fechaNacimiento: '1900-01-01' }, RECEPCION));
        expect(e.detalles.fechaNacimiento).toMatch(/más de 120 años/);
    });

    test('un cuerpo que no es objeto se trata como vacío', async () => {
        await rechaza(pacienteService.crear(['x'], RECEPCION), 422, 'VALIDACION');
        await rechaza(pacienteService.crear(null, RECEPCION), 422, 'VALIDACION');
    });
});

describe('HU-43 / HU-44 · listar', () => {
    test('filtros en mayúsculas, paginación y filas del contrato', async () => {
        gestionModel.listar.mockResolvedValue([BASE]);
        gestionModel.contar.mockResolvedValue(1);
        const res = await pacienteService.listar({ q: ' 1.036 ', estado: 'activo', page: '1', limit: '5' });
        expect(gestionModel.listar).toHaveBeenCalledWith({ q: '1.036', estado: 'ACTIVO', limit: 5, offset: 0 });
        expect(res).toEqual({
            data: [{
                idPaciente: 3, nombre: 'Lucía', apellido: 'Restrepo Gil', tipoDocumento: 'CC', numeroDocumento: '1036000201',
                celular: '3005550101', estado: 'ACTIVO', fichaCompleta: true,
            }],
            meta: { page: 1, limit: 5, total: 1 },
        });
    });

    test('estado inválido -> 422', async () => {
        await rechaza(pacienteService.listar({ estado: 'BORRADO' }), 422, 'VALIDACION');
    });
});

describe('HU-45 · obtener', () => {
    test('esc.1: datos, alertas (puerto), próximas citas (008), saldo (010) y acciones según permisos', async () => {
        configurar('alertas', { dePaciente: jest.fn().mockResolvedValue([{ tipo: 'ALERGIA', descripcion: 'Penicilina' }]) });
        citaService.dePaciente.mockImplementation(async (id, opciones) => (opciones?.soloFuturas ? [CITA] : [CITA]));
        cobroService.dePaciente.mockResolvedValue({ cobros: [], saldoTotal: 150000 });

        const res = await pacienteService.obtener(3, RECEPCION);
        expect(res).toMatchObject({
            alertas: [{ tipo: 'ALERGIA', descripcion: 'Penicilina' }],
            proximasCitas: [{ idCita: 9, fecha: '2026-12-03', horaInicio: '09:00', horaFin: '09:45', estado: 'PENDIENTE', especialista: CITA.especialista }],
            saldoPendiente: 150000,
            acciones: { editar: true, cambiarEstado: true, eliminar: false },
        });
        expect(res.proximasCitas[0]).not.toHaveProperty('tratamientos');
        expect(citaService.dePaciente).toHaveBeenCalledWith(3, { soloFuturas: true });
        restaurar('alertas');
    });

    test('acciones: eliminar solo con permiso y sin registros; editar no para inactivos', async () => {
        expect((await pacienteService.obtener(3, ADMIN)).acciones).toEqual({ editar: true, cambiarEstado: true, eliminar: true });
        gestionModel.buscarPorId.mockResolvedValue({ ...BASE, estado: 'INACTIVO' });
        expect((await pacienteService.obtener(3, ADMIN)).acciones.editar).toBe(false);
        expect((await pacienteService.obtener(3, undefined)).acciones).toEqual({ editar: false, cambiarEstado: false, eliminar: false });
    });

    test('esc.2 / FR-007: sin datos clínicos', async () => {
        const res = await pacienteService.obtener(3, RECEPCION);
        expect(JSON.stringify(res)).not.toMatch(/diagnostic|evoluci/i);
    });

    test('404 si no existe', async () => {
        gestionModel.buscarPorId.mockResolvedValue(null);
        await rechaza(pacienteService.obtener(999, RECEPCION), 404, 'PACIENTE_NO_EXISTE');
    });
});

describe('HU-46 · actualizar', () => {
    test('esc.1: identidad en USUARIO + ficha (upsert) en una transacción, excluyendo su propia cuenta de duplicados', async () => {
        await pacienteService.actualizar(3, { ...ADULTO, celular: '3005559999' }, RECEPCION);
        expect(usuarioService.verificarDuplicados).toHaveBeenCalledWith(expect.objectContaining({ celular: '3005559999' }), 30);
        expect(gestionModel.bloquear).toHaveBeenCalledWith(3, TX);
        expect(gestionModel.actualizarIdentidad).toHaveBeenCalledWith(30, expect.objectContaining({ celular: '3005559999' }), TX);
        expect(fichaModel.guardarFicha).toHaveBeenCalledWith(3, expect.objectContaining({ eps: 'Sura' }), TX);
        expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'EDITAR_PACIENTE', idEntidad: 3 }));
    });

    test('no exige de nuevo la autorización de datos sensibles', async () => {
        const { autorizaDatosSensibles, ...sinAutorizacion } = ADULTO;
        await expect(pacienteService.actualizar(3, sinAutorizacion, RECEPCION)).resolves.toBeDefined();
    });

    test('esc.2 y RNF-USA-02: inválido -> 422; inactivo -> 409; inexistente -> 404', async () => {
        await rechaza(pacienteService.actualizar(3, { ...ADULTO, nombre: '' }, RECEPCION), 422, 'VALIDACION');
        gestionModel.buscarPorId.mockResolvedValue({ ...BASE, estado: 'INACTIVO' });
        await rechaza(pacienteService.actualizar(3, ADULTO, RECEPCION), 409, 'PACIENTE_INACTIVO');
        gestionModel.buscarPorId.mockResolvedValue(null);
        await rechaza(pacienteService.actualizar(3, ADULTO, RECEPCION), 404, 'PACIENTE_NO_EXISTE');
        expect(db.transaccion).not.toHaveBeenCalled();
    });
});

describe('HU-47 · cambiarEstado (R-09)', () => {
    test('validación: estado obligatorio y confirmar booleano', async () => {
        await rechaza(pacienteService.cambiarEstado(3, {}, RECEPCION), 422, 'VALIDACION');
        await rechaza(pacienteService.cambiarEstado(3, { estado: 'INACTIVO', confirmar: 'si' }, RECEPCION), 422, 'VALIDACION');
    });

    test('mismo estado -> 409 MISMO_ESTADO', async () => {
        await rechaza(pacienteService.cambiarEstado(3, { estado: 'activo' }, RECEPCION), 409, 'MISMO_ESTADO');
    });

    test('esc.1: sin citas pendientes se inactiva directamente', async () => {
        const res = await pacienteService.cambiarEstado(3, { estado: 'INACTIVO' }, RECEPCION);
        expect(gestionModel.cambiarEstado).toHaveBeenCalledWith(3, 'INACTIVO');
        expect(res.citasCanceladas).toEqual([]);
    });

    test('esc.2: con citas pendientes y sin confirmar -> 409 con la lista; nada cambia', async () => {
        citaService.dePaciente.mockResolvedValue([CITA]);
        const e = await detalles(pacienteService.cambiarEstado(3, { estado: 'INACTIVO' }, RECEPCION));
        expect(e).toMatchObject({ status: 409, codigo: 'PACIENTE_CON_CITAS_PENDIENTES' });
        expect(e.detalles.citas).toEqual([expect.objectContaining({ idCita: 9, fecha: '2026-12-03', horaInicio: '09:00' })]);
        expect(gestionModel.cambiarEstado).not.toHaveBeenCalled();
        expect(citaService.cambiarEstado).not.toHaveBeenCalled();
    });

    test('esc.2: con confirmar:true cancela cada cita con las reglas de la 008 y luego inactiva', async () => {
        citaService.dePaciente.mockResolvedValueOnce([CITA, { ...CITA, idCita: 10 }]);
        const res = await pacienteService.cambiarEstado(3, { estado: 'INACTIVO', confirmar: true }, RECEPCION);
        expect(citaService.cambiarEstado.mock.calls).toEqual([
            [9, { estado: 'CANCELADA', motivo: 'Paciente inactivado' }, RECEPCION],
            [10, { estado: 'CANCELADA', motivo: 'Paciente inactivado' }, RECEPCION],
        ]);
        expect(gestionModel.cambiarEstado).toHaveBeenCalledWith(3, 'INACTIVO');
        expect(res.citasCanceladas).toEqual([9, 10]);
        expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ detalle: 'INACTIVO; citas canceladas: 9, 10' }));
    });

    test('activar no pide confirmación ni cancela citas', async () => {
        gestionModel.buscarPorId.mockResolvedValue({ ...BASE, estado: 'INACTIVO' });
        citaService.dePaciente.mockResolvedValue([CITA]);
        const res = await pacienteService.cambiarEstado(3, { estado: 'ACTIVO' }, RECEPCION);
        expect(citaService.cambiarEstado).not.toHaveBeenCalled();
        expect(res.citasCanceladas).toEqual([]);
        expect(gestionModel.cambiarEstado).toHaveBeenCalledWith(3, 'ACTIVO');
    });
});

describe('HU-48 · eliminar (RN-11, R-10)', () => {
    test('esc.2: con citas o cobros -> 409 con los usos y la sugerencia de inactivar', async () => {
        cobroService.dePaciente.mockResolvedValue({ cobros: [{ idCobro: 1, numero: 'CB-000001' }], saldoTotal: 0 });
        const e = await detalles(pacienteService.eliminar(3, ADMIN));
        expect(e).toEqual({
            status: 409,
            codigo: 'PACIENTE_CON_REGISTROS',
            detalles: { usos: [{ tipo: 'cobros', cantidad: 1 }], sugerencia: 'INACTIVAR' },
        });
        expect(db.transaccion).not.toHaveBeenCalled();
    });

    test('esc.1: sin registros borra PACIENTE y su cuenta de paciente en una transacción', async () => {
        expect(await pacienteService.eliminar(3, ADMIN)).toEqual({ eliminado: true });
        expect(gestionModel.eliminar).toHaveBeenCalledWith(3, TX);
        expect(gestionModel.eliminarCuenta).toHaveBeenCalledWith(30, TX);
        expect(auditoria.registrar).toHaveBeenCalledWith(expect.objectContaining({ accion: 'ELIMINAR_PACIENTE', detalle: 'CC 1036000201' }));
    });

    test('nunca borra la cuenta de alguien que no tiene el rol PACIENTE', async () => {
        gestionModel.buscarPorId.mockResolvedValue({ ...BASE, nombreRol: 'RECEPCIONISTA' });
        await pacienteService.eliminar(3, ADMIN);
        expect(gestionModel.eliminar).toHaveBeenCalled();
        expect(gestionModel.eliminarCuenta).not.toHaveBeenCalled();
    });
});

describe('HU-49 · portal «Mis datos» (R-08)', () => {
    const ANDRES = { idUsuario: 16, correo: 'andres.galvis@gmail.com', permisos: new Set(['citas.ver']) };

    beforeEach(() => pacienteModel.buscarPorUsuario.mockImplementation(async (id) => (id === 16 ? { idPaciente: 3 } : null)));

    test('esc.1: ve su información por identidad; quien no es paciente -> 403', async () => {
        const res = await pacienteService.misDatos(ANDRES);
        expect(res).toMatchObject({ idPaciente: 3, correo: 'lucia.restrepo@gmail.com', edad: 36 });
        expect(res).not.toHaveProperty('acciones');
        await rechaza(pacienteService.misDatos(RECEPCION), 403, 'SIN_PERMISO');
    });

    test('esc.2: actualiza celular y dirección; documento y correo son de solo lectura', async () => {
        await pacienteService.actualizarMisDatos(ANDRES, { celular: '3001119999', direccion: 'Carrera 1 # 2-3' });
        expect(usuarioService.verificarDuplicados).toHaveBeenCalledWith(
            { correo: 'lucia.restrepo@gmail.com', numeroDocumento: '1036000201', celular: '3001119999' }, 30
        );
        expect(gestionModel.actualizarContacto).toHaveBeenCalledWith(30, expect.objectContaining({
            celular: '3001119999', direccion: 'Carrera 1 # 2-3', ciudad: 'Rionegro',
        }), TX);
        expect(fichaModel.actualizarContactoFicha).not.toHaveBeenCalled();

        const e = await detalles(pacienteService.actualizarMisDatos(ANDRES, { numeroDocumento: '1', correo: 'otro@x.co', celular: '3001119999' }));
        expect(e.detalles).toEqual({ numeroDocumento: 'No puede modificar este dato', correo: 'No puede modificar este dato' });
    });

    test('sin el mismo celular no revisa duplicados; EPS y emergencia van a la ficha', async () => {
        await pacienteService.actualizarMisDatos(ANDRES, { eps: 'Nueva EPS', telefonoEmergencia: '6045310000' });
        expect(usuarioService.verificarDuplicados).not.toHaveBeenCalled();
        expect(fichaModel.actualizarContactoFicha).toHaveBeenCalledWith(3, expect.objectContaining({
            eps: 'Nueva EPS', contactoEmergencia: 'Mario Restrepo', telefonoEmergencia: '6045310000',
        }), TX);
    });

    test('cuerpo vacío o inválido -> 422; ficha incompleta + EPS -> 409 FICHA_INCOMPLETA', async () => {
        expect((await detalles(pacienteService.actualizarMisDatos(ANDRES, {}))).detalles.datos).toMatch(/al menos uno/);
        expect((await detalles(pacienteService.actualizarMisDatos(ANDRES, { celular: '12' }))).detalles.celular).toBeDefined();
        gestionModel.buscarPorId.mockResolvedValue({ ...BASE, fichaCompleta: false, eps: null, contactoEmergencia: null, telefonoEmergencia: null });
        // Solo la EPS: el 409 explica qué pasa, en lugar de un 422 por los otros campos vacíos de la ficha.
        await rechaza(pacienteService.actualizarMisDatos(ANDRES, { eps: 'Sura' }), 409, 'FICHA_INCOMPLETA');
        await expect(pacienteService.actualizarMisDatos(ANDRES, { ciudad: 'Medellín' })).resolves.toBeDefined();
    });
});
