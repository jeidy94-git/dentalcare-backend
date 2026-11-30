/**
 * API /api/v1/cobros contra MySQL real (dentalcare_test) · spec 010 · HU-78 a HU-84.
 * Semilla: CB-000001 (cita 5, contado), CB-000002 (dos métodos), CB-000003 (plan VIGENTE, 2.400.000),
 * CB-000004 (plan EN_MORA), CB-000005 (anulado). El siguiente número es CB-000006. Cada bloque recrea la BD.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ESPECIALISTA = bearer(USUARIOS.ESPECIALISTA);
const ANDRES = bearer(USUARIOS.PACIENTE); // paciente 1
const CAROLINA = bearer(17); //               paciente 2

const api = {
    get: (url, auth = RECEPCION) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = RECEPCION) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
    delete: (url, auth = ADMIN) => request(app).delete(`/api/v1${url}`).set(...auth),
};

/** Descarga binaria (PDF) con supertest. */
const pdf = (url, auth = RECEPCION) =>
    request(app).get(`/api/v1${url}`).set(...auth).buffer(true).parse((res, cb) => {
        const partes = [];
        res.on('data', (c) => partes.push(c));
        res.on('end', () => cb(null, Buffer.concat(partes)));
    });

const contado = (extra = {}) => ({
    idPaciente: 1, tratamientos: [{ idTratamiento: 3 }], formaPago: 'CONTADO', pagos: [{ metodo: 'EFECTIVO', valor: 90000 }], ...extra,
});
const realizar = (idCita) => db.ejecutarConsulta("UPDATE CITA SET estado = 'REALIZADA' WHERE id_cita = ?", [idCita]);
const bitacora = async (accion, idEntidad) =>
    db.ejecutarConsulta('SELECT * FROM LOG_AUDITORIA WHERE accion = ? AND id_entidad = ?', [accion, idEntidad]);

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US1 · HU-78
describe('US1 · POST /cobros (HU-78)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-78 esc.1 / FR-001 / FR-002: contado en efectivo -> PAGADO, número consecutivo y total calculado en el servidor', async () => {
        const res = await api.post('/cobros', contado({ tratamientos: [{ idTratamiento: 3, precioUnitario: 1 }], total: 5 }));
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            numero: 'CB-000006', estado: 'PAGADO', formaPago: 'CONTADO', subtotal: 90000, descuento: 0, total: 90000, pagado: 90000, saldo: 0, anulado: false,
            detalle: [{ idTratamiento: 3, nombre: 'Resina estética', cantidad: 1, precioUnitario: 90000, subtotal: 90000 }],
            pagos: [expect.objectContaining({ concepto: 'CONTADO', metodo: 'EFECTIVO', valor: 90000 })],
            plan: null, cita: null,
        });
        expect(await bitacora('CREAR_COBRO', res.body.data.idCobro)).toHaveLength(1);
    });

    test('FR-001: los números son consecutivos', async () => {
        expect((await api.post('/cobros', contado())).body.data.numero).toBe('CB-000007');
    });

    test('HU-78 esc.2: forma de pago plan -> PENDIENTE y se ofrece crear el plan', async () => {
        const res = await api.post('/cobros', { idPaciente: 2, tratamientos: [{ idTratamiento: 5 }], formaPago: 'plan_pago' });
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({ estado: 'PENDIENTE', formaPago: 'PLAN_PAGO', total: 1500000, pagado: 0, saldo: 1500000, pagos: [] });
        expect(res.body.data.acciones).toMatchObject({ crearPlan: true, abonar: false });
    });

    test('HU-78 esc.3: descuento mayor que el subtotal -> 422; campos inválidos -> 422 con todos los errores', async () => {
        const res = await api.post('/cobros', contado({ descuento: 100000 }));
        esperarError(res, 422, 'VALIDACION');
        expect(res.body.error.details).toHaveProperty('descuento');

        const malo = await api.post('/cobros', { idPaciente: 'x', tratamientos: [], formaPago: 'FIADO', descuento: -1 });
        esperarError(malo, 422, 'VALIDACION');
        expect(Object.keys(malo.body.error.details).sort()).toEqual(['descuento', 'formaPago', 'idPaciente', 'tratamientos']);
    });

    test('Caso límite: dos métodos de pago -> dos pagos del mismo cobro', async () => {
        const res = await api.post('/cobros', contado({
            tratamientos: [{ idTratamiento: 3, cantidad: 2 }],
            pagos: [{ metodo: 'EFECTIVO', valor: 80000 }, { metodo: 'TARJETA', valor: '100000.00', referencia: 'VOUCHER-1' }],
        }));
        expect(res.status).toBe(201);
        expect(res.body.data.pagos.map((p) => [p.metodo, p.valor])).toEqual([['EFECTIVO', 80000], ['TARJETA', 100000]]);
        expect(res.body.data.saldo).toBe(0);
    });

    test('FR-003: los pagos de contado deben sumar exactamente el total; tarjeta sin referencia -> 422', async () => {
        const res = await api.post('/cobros', contado({ pagos: [{ metodo: 'EFECTIVO', valor: 80000 }] }));
        esperarError(res, 422, 'PAGOS_NO_CUADRAN');
        expect(res.body.error.details).toEqual({ total: 90000, pagado: 80000 });

        const sinRef = await api.post('/cobros', contado({ pagos: [{ metodo: 'TARJETA', valor: 90000 }] }));
        esperarError(sinRef, 422, 'VALIDACION');
        expect(sinRef.body.error.details).toHaveProperty(['pagos[0].referencia']);

        const conPagos = await api.post('/cobros', contado({ formaPago: 'PLAN_PAGO' }));
        esperarError(conPagos, 422, 'VALIDACION');
        expect(conPagos.body.error.details).toHaveProperty('pagos');
    });

    test('paciente inexistente -> 404; inactivo -> 409; sin cobros.crear -> 403', async () => {
        esperarError(await api.post('/cobros', contado({ idPaciente: 999 })), 404, 'PACIENTE_NO_EXISTE');
        await db.ejecutarConsulta("UPDATE PACIENTE SET estado = 'INACTIVO' WHERE id_paciente = 2");
        esperarError(await api.post('/cobros', contado({ idPaciente: 2 })), 409, 'PACIENTE_INACTIVO');
        await db.ejecutarConsulta("UPDATE PACIENTE SET estado = 'ACTIVO' WHERE id_paciente = 2");
        esperarError(await api.post('/cobros', contado(), ESPECIALISTA), 403, 'SIN_PERMISO');
        esperarError(await api.post('/cobros', contado(), ANDRES), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- US2 · HU-79
describe('US2 · la cita del cobro (HU-79, RN-20)', () => {
    beforeAll(async () => {
        await recrearBaseDePruebas();
        await realizar(1); // limpieza de Andrés, 120.000
    });

    test('HU-79 esc.1 / FR-004: lista las citas realizadas sin cobrar; las cobradas y canceladas no se ofrecen', async () => {
        const res = await api.get('/pacientes/1/citas?estado=REALIZADA&cobrada=false');
        expect(res.status).toBe(200);
        expect(res.body.data.map((c) => c.idCita)).toEqual([1]);
        expect(res.body.data[0]).toMatchObject({
            estado: 'REALIZADA', total: 120000, cobro: { cobrada: false },
            tratamientos: [{ idTratamiento: 2, nombre: 'Limpieza dental profunda', precio: 120000 }],
        });
        const cobradas = await api.get('/pacientes/1/citas?cobrada=true');
        expect(cobradas.body.data).toEqual([expect.objectContaining({ idCita: 5, cobro: { cobrada: true, idCobro: 1, numero: 'CB-000001' } })]);
        expect((await api.get('/pacientes/2/citas')).body.data).toEqual([]); // la 6 está cancelada
        esperarError(await api.get('/pacientes/1/citas?estado=CANCELADA'), 422, 'VALIDACION');
        esperarError(await api.get('/pacientes/1/citas?cobrada=quizas'), 422, 'VALIDACION');
        esperarError(await api.get('/pacientes/999/citas'), 404, 'PACIENTE_NO_EXISTE');
        esperarError(await api.get('/pacientes/abc/citas'), 422, 'VALIDACION');
        esperarError(await api.get('/pacientes/1/citas', ANDRES), 403, 'SIN_PERMISO');
    });

    test('HU-79 esc.2 / FR-005: al agregar la cita se cargan sus tratamientos con el precio de la cita', async () => {
        await db.ejecutarConsulta('UPDATE TRATAMIENTO SET precio = 130000 WHERE id_tratamiento = 2');
        const res = await api.post('/cobros', { idPaciente: 1, idCita: 1, formaPago: 'CONTADO', pagos: [{ metodo: 'EFECTIVO', valor: 120000 }] });
        expect(res.status).toBe(201);
        expect(res.body.data.cita).toMatchObject({ idCita: 1 });
        expect(res.body.data.detalle).toEqual([expect.objectContaining({ idTratamiento: 2, precioUnitario: 120000, cantidad: 1 })]);
        expect(res.body.data.total).toBe(120000);
    });

    test('HU-79 esc.3 / FR-006 / RN-20: una cita ya cobrada -> 409; la 008 la muestra cobrada y no la elimina', async () => {
        esperarError(await api.post('/cobros', { idPaciente: 1, idCita: 1, formaPago: 'CONTADO', pagos: [{ metodo: 'EFECTIVO', valor: 120000 }] }), 409, 'CITA_YA_COBRADA');
        const cita = await api.get('/citas/1');
        expect(cita.body.data.cobro).toEqual({ cobrada: true, idCobro: 6, numero: 'CB-000006' });
        expect((await api.delete('/citas/1')).status).toBe(409);
        expect((await api.get('/citas/2')).body.data.cobro).toEqual({ cobrada: false });
    });

    test('RN-20: dos cobros simultáneos de la misma cita -> uno 201 y otro 409', async () => {
        await realizar(3); // endodoncia de Andrés, 350.000
        const cuerpo = { idPaciente: 1, idCita: 3, formaPago: 'PLAN_PAGO' };
        const estados = (await Promise.all([api.post('/cobros', cuerpo), api.post('/cobros', cuerpo)])).map((r) => r.status).sort();
        expect(estados).toEqual([201, 409]);
    });

    test('HU-79 esc.4: sin idCita el cobro no queda ligado a ninguna cita', async () => {
        const res = await api.post('/cobros', contado());
        expect(res.body.data.cita).toBeNull();
    });

    test('cita de otro paciente -> 422; pendiente -> 409; cancelada -> 409; inexistente -> 404', async () => {
        const ajena = await api.post('/cobros', { idPaciente: 2, idCita: 3, formaPago: 'PLAN_PAGO' });
        esperarError(ajena, 422, 'VALIDACION');
        expect(ajena.body.error.details).toHaveProperty('idCita');
        esperarError(await api.post('/cobros', { idPaciente: 2, idCita: 2, formaPago: 'PLAN_PAGO' }), 409, 'CITA_NO_REALIZADA');
        esperarError(await api.post('/cobros', { idPaciente: 2, idCita: 6, formaPago: 'PLAN_PAGO' }), 409, 'CITA_CANCELADA');
        esperarError(await api.post('/cobros', { idPaciente: 2, idCita: 999, formaPago: 'PLAN_PAGO' }), 404, 'CITA_NO_EXISTE');
    });

    test('FR-005 / FR-008: cita + tratamientos extra -> los de la cita a su precio y los demás al del catálogo', async () => {
        await realizar(4); // valoración de Carolina, 50.000
        const res = await api.post('/cobros', {
            idPaciente: 2, idCita: 4, formaPago: 'PLAN_PAGO',
            tratamientos: [{ idTratamiento: 1 }, { idTratamiento: 3, cantidad: 2 }],
        });
        expect(res.status).toBe(201);
        expect(res.body.data.detalle.map((d) => [d.idTratamiento, d.precioUnitario, d.subtotal])).toEqual([[1, 50000, 50000], [3, 90000, 180000]]);
        expect(res.body.data.total).toBe(230000);
    });
});

// ---------------------------------------------------------------- US3 · HU-80
describe('US3 · tratamientos del cobro (HU-80)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-80 esc.1 / FR-007: búsqueda de tratamientos activos con nombre y precio (spec 007)', async () => {
        const res = await api.get('/tratamientos?q=resina&estado=ACTIVO');
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual([expect.objectContaining({ nombre: 'Resina estética', precio: 90000 })]);
        expect((await api.get('/tratamientos?q=zzz&estado=ACTIVO')).body.data).toEqual([]);
    });

    test('HU-80 esc.2 / FR-008: dos tratamientos con cantidades -> detalle y total recalculado', async () => {
        const res = await api.post('/cobros', contado({
            tratamientos: [{ idTratamiento: 1, cantidad: 2 }, { idTratamiento: 3 }], pagos: [{ metodo: 'EFECTIVO', valor: 190000 }],
        }));
        expect(res.status).toBe(201);
        expect(res.body.data.detalle).toHaveLength(2);
        expect(res.body.data).toMatchObject({ subtotal: 190000, total: 190000 });
    });

    test('HU-80 esc.3: quitar uno es enviar el cobro sin él -> el total baja', async () => {
        const res = await api.post('/cobros', contado({ tratamientos: [{ idTratamiento: 1, cantidad: 2 }], pagos: [{ metodo: 'EFECTIVO', valor: 100000 }] }));
        expect(res.body.data.total).toBe(100000);
    });

    test('RN-12: inactivo -> 409; repetido -> 422; inexistente -> 404', async () => {
        esperarError(await api.post('/cobros', contado({ tratamientos: [{ idTratamiento: 6 }] })), 409, 'TRATAMIENTO_INACTIVO');
        esperarError(await api.post('/cobros', contado({ tratamientos: [{ idTratamiento: 3 }, { idTratamiento: 3 }] })), 422, 'VALIDACION');
        esperarError(await api.post('/cobros', contado({ tratamientos: [{ idTratamiento: 999 }] })), 404, 'TRATAMIENTO_NO_EXISTE');
        esperarError(await api.post('/cobros', contado({ tratamientos: [{ idTratamiento: 3, cantidad: 21 }] })), 422, 'VALIDACION');
    });

    test('RN-13 (spec 007): un tratamiento usado solo en cobros no se elimina', async () => {
        const res = await api.delete('/tratamientos/5');
        esperarError(res, 409, 'TRATAMIENTO_EN_USO');
        expect(res.body.error.details.usos).toEqual([{ tipo: 'cobros', cantidad: 1, detalle: [{ idCobro: 3, numero: 'CB-000003' }] }]);
    });
});

// ---------------------------------------------------------------- US4 + US5 · HU-81, HU-82
describe('US4 · listado y detalle (HU-81) · US5 · búsqueda (HU-82)', () => {
    beforeAll(recrearBaseDePruebas);
    const numeros = (res) => res.body.data.map((c) => c.numero);

    test('HU-81 esc.1 / FR-009 / FR-012: filas con saldo y estado, anulados marcados y totales sin anulados', async () => {
        const res = await api.get('/cobros');
        expect(res.status).toBe(200);
        esperarContratoC3(res.body);
        expect(numeros(res)).toEqual(['CB-000005', 'CB-000001', 'CB-000002', 'CB-000004', 'CB-000003']);
        expect(res.body.data.find((c) => c.numero === 'CB-000003')).toEqual({
            idCobro: 3, numero: 'CB-000003', fecha: '2026-10-15T11:00:00.000-05:00',
            paciente: { idPaciente: 1, nombre: 'Andrés', apellido: 'Galvis', numeroDocumento: '1036000101' },
            total: 2400000, pagado: 900000, saldo: 1500000, formaPago: 'PLAN_PAGO', estado: 'PENDIENTE', anulado: false,
        });
        expect(res.body.data.find((c) => c.numero === 'CB-000005')).toMatchObject({ anulado: true, saldo: 0 });
        expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 5, totales: { facturado: 2970000, recaudado: 1170000, saldo: 1800000 } });
    });

    test('HU-81 esc.2 / FR-010: detalle con tratamientos, pagos aplicados a cuotas y plan con cronograma', async () => {
        const res = await api.get('/cobros/3', ADMIN);
        expect(res.status).toBe(200);
        const c = res.body.data;
        expect(c.detalle).toHaveLength(4);
        expect(c).toMatchObject({ subtotal: 2430000, descuento: 30000, total: 2400000, pagado: 900000, saldo: 1500000 });
        expect(c.pagos.map((p) => [p.concepto, p.valor])).toEqual([['CUOTA_INICIAL', 400000], ['ABONO', 500000]]);
        expect(c.pagos[1].cuotas).toEqual([{ idCuota: 1, numeroCuota: 1, valor: 500000 }]);
        expect(c.plan).toMatchObject({ cuotaInicial: 400000, numeroCuotas: 4, periodicidad: 'MENSUAL', saldo: 1500000 });
        expect(c.plan.cuotas[0]).toEqual({ idCuota: 1, numero: 1, fechaVencimiento: '2026-11-15', valor: 500000, valorPagado: 500000, pendiente: 0, estado: 'PAGADA' });
        expect(c.acciones).toEqual({ anular: true, crearPlan: false, abonar: true, pdf: true });
        expect((await api.get('/cobros/3')).body.data.acciones.anular).toBe(false); // recepción sin cobros.anular
    });

    test('inexistente -> 404; paciente -> 403; paginación', async () => {
        esperarError(await api.get('/cobros/999'), 404, 'COBRO_NO_EXISTE');
        esperarError(await api.get('/cobros/abc'), 422, 'VALIDACION');
        esperarError(await api.get('/cobros', ANDRES), 403, 'SIN_PERMISO');
        const pagina = await api.get('/cobros?limit=2&page=2');
        expect(numeros(pagina)).toEqual(['CB-000002', 'CB-000004']);
        expect(pagina.body.meta).toMatchObject({ page: 2, limit: 2, total: 5 });
    });

    test('HU-82 esc.1 / FR-011: por paciente y rango de fechas solo los coincidentes con su total', async () => {
        const res = await api.get('/cobros?paciente=2&desde=2026-11-01&hasta=2026-11-30');
        expect(numeros(res)).toEqual(['CB-000002']);
        expect(res.body.data[0].total).toBe(170000);
        expect(res.body.meta.totales.facturado).toBe(170000);
        expect(numeros(await api.get('/cobros?q=CB-000003'))).toEqual(['CB-000003']);
        expect(numeros(await api.get('/cobros?q=1036000102'))).toEqual(['CB-000002', 'CB-000004']);
        expect(numeros(await api.get('/cobros?q=galvis'))).toHaveLength(3);
        expect(numeros(await api.get('/cobros?estado=anulado'))).toEqual(['CB-000005']);
        expect(numeros(await api.get('/cobros?formaPago=PLAN_PAGO'))).toEqual(['CB-000004', 'CB-000003']);
    });

    test('HU-82 esc.2: sin coincidencias -> lista vacía; filtros inválidos -> 422', async () => {
        const res = await api.get('/cobros?q=zzz');
        expect(res.body.data).toEqual([]);
        expect(res.body.meta.total).toBe(0);
        esperarError(await api.get('/cobros?desde=2026-11-30&hasta=2026-11-01'), 422, 'VALIDACION');
        esperarError(await api.get('/cobros?estado=X'), 422, 'VALIDACION');
        esperarError(await api.get('/cobros?desde=30-11-2026'), 422, 'VALIDACION');
    });

    test('HU-81 esc.3: sin cobros -> 200 con lista vacía y total 0', async () => {
        await db.ejecutarConsulta('DELETE FROM COBRO');
        const res = await api.get('/cobros');
        expect(res.status).toBe(200);
        expect(res.body.data).toEqual([]);
        expect(res.body.meta).toMatchObject({ total: 0, totales: { facturado: 0, recaudado: 0, saldo: 0 } });
    });
});

// ---------------------------------------------------------------- US6 · HU-83
describe('US6 · PATCH /cobros/:id/anulacion (HU-83, RN-22)', () => {
    beforeAll(async () => {
        await recrearBaseDePruebas();
        await realizar(1);
    });

    test('HU-83 esc.1 / FR-012 / FR-013: anular un contado libera la cita, queda en la bitácora y deja de sumar', async () => {
        const cobro = (await api.post('/cobros', { idPaciente: 1, idCita: 1, formaPago: 'CONTADO', pagos: [{ metodo: 'EFECTIVO', valor: 120000 }] })).body.data;
        const antes = (await api.get('/cobros')).body.meta.totales.facturado;

        const res = await api.patch(`/cobros/${cobro.idCobro}/anulacion`, { motivo: 'Error al registrar el cobro' });
        expect(res.status).toBe(200);
        expect(res.body.data).toMatchObject({ estado: 'ANULADO', anulado: true, saldo: 0, acciones: { anular: false } });
        expect(res.body.data.anulacion).toMatchObject({ motivo: 'Error al registrar el cobro', idUsuario: 1, devolucion: null });
        expect(await bitacora('ANULAR_COBRO', cobro.idCobro)).toHaveLength(1);
        expect((await api.get('/cobros')).body.meta.totales.facturado).toBe(antes - 120000);

        expect((await api.get('/pacientes/1/citas')).body.data.map((c) => c.idCita)).toEqual([1]);
        expect((await api.post('/cobros', { idPaciente: 1, idCita: 1, formaPago: 'PLAN_PAGO' })).status).toBe(201);
    });

    test('HU-83 esc.2: un cobro anulado no se anula de nuevo', async () => {
        esperarError(await api.patch('/cobros/5/anulacion', { motivo: 'Otra vez' }), 409, 'COBRO_YA_ANULADO');
    });

    test('HU-83 esc.3 / RN-22: con abonos de plan exige la devolución de lo abonado', async () => {
        const sin = await api.patch('/cobros/3/anulacion', { motivo: 'El paciente desiste' });
        esperarError(sin, 409, 'DEVOLUCION_REQUERIDA');
        expect(sin.body.error.details).toEqual({ abonado: 900000 });

        const distinta = await api.patch('/cobros/3/anulacion', { motivo: 'El paciente desiste', devolucion: { metodo: 'EFECTIVO', valor: 800000 } });
        esperarError(distinta, 422, 'VALIDACION');
        expect(distinta.body.error.details).toHaveProperty(['devolucion.valor']);

        const res = await api.patch('/cobros/3/anulacion', {
            motivo: 'El paciente desiste', devolucion: { metodo: 'TRANSFERENCIA', valor: 900000, referencia: 'DEV-001' },
        });
        expect(res.status).toBe(200);
        expect(res.body.data.anulacion.devolucion).toEqual({ metodo: 'TRANSFERENCIA', valor: 900000, referencia: 'DEV-001' });
        expect(res.body.data.plan.estado).toBe('ANULADO');
        expect(res.body.data.acciones.abonar).toBe(false);
    });

    test('en contado la devolución es opcional; un plan sin abonos se anula sin devolución', async () => {
        const conDevolucion = await api.patch('/cobros/2/anulacion', { motivo: 'Cobro repetido', devolucion: { metodo: 'EFECTIVO', valor: 170000 } });
        expect(conDevolucion.status).toBe(200);
        const plan = (await api.post('/cobros', { idPaciente: 2, tratamientos: [{ idTratamiento: 4 }], formaPago: 'PLAN_PAGO' })).body.data;
        expect((await api.patch(`/cobros/${plan.idCobro}/anulacion`, { motivo: 'Lo pagará luego' })).status).toBe(200);
    });

    test('recepción sin cobros.anular -> 403; motivo corto -> 422; inexistente -> 404', async () => {
        esperarError(await api.patch('/cobros/1/anulacion', { motivo: 'Error de digitación' }, RECEPCION), 403, 'SIN_PERMISO');
        esperarError(await api.patch('/cobros/1/anulacion', { motivo: 'no' }), 422, 'VALIDACION');
        esperarError(await api.patch('/cobros/999/anulacion', { motivo: 'No existe' }), 404, 'COBRO_NO_EXISTE');
    });
});

// ---------------------------------------------------------------- US7 · HU-84
describe('US7 · comprobante en PDF (HU-84, FR-014, FR-015, FR-022)', () => {
    beforeAll(recrearBaseDePruebas);
    const texto = (res) => res.body.toString('latin1');

    test('HU-84 esc.1 / FR-014: PDF en línea con consultorio, número, paciente, tratamientos, pagos y saldo', async () => {
        const res = await pdf('/cobros/3/pdf');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toBe('application/pdf');
        expect(res.headers['content-disposition']).toBe('inline; filename="CB-000003.pdf"');
        const t = texto(res);
        expect(t.startsWith('%PDF-1.4')).toBe(true);
        for (const esperado of ['CB-000003', 'Paciente: Andrés Galvis', 'Diseño de sonrisa', 'Cuota inicial', '$ 2.400.000', '$ 1.500.000', 'Plan de pago: 4 cuotas mensuales']) {
            expect(t).toContain(esperado);
        }
        const descarga = await pdf('/cobros/3/pdf?descargar=true');
        expect(descarga.headers['content-disposition']).toBe('attachment; filename="CB-000003.pdf"');
    });

    test('HU-84 esc.2 / FR-015: el paciente solo genera sus comprobantes', async () => {
        esperarError(await api.get('/cobros/2/pdf', ANDRES), 403, 'SIN_PERMISO');
        expect((await pdf('/cobros/1/pdf', ANDRES)).status).toBe(200);
        expect((await pdf('/cobros/2/pdf', CAROLINA)).status).toBe(200);
        esperarError(await api.get('/cobros/1/pdf', ESPECIALISTA), 403, 'SIN_PERMISO');
    });

    test('FR-014: un comprobante largo (20 tratamientos y 12 cuotas) salta de página y repite el encabezado', async () => {
        const filas = Array.from({ length: 15 }, (_, i) => [`Tratamiento de prueba ${i + 1}`, 10000 * (i + 1)]);
        await db.ejecutarConsulta('INSERT INTO TRATAMIENTO (nombre, precio) VALUES ?', [filas]);
        const ids = (await db.ejecutarConsulta("SELECT id_tratamiento FROM TRATAMIENTO WHERE estado = 'ACTIVO' ORDER BY id_tratamiento")).map((f) => f.id_tratamiento);
        const cobro = (await api.post('/cobros', { idPaciente: 1, formaPago: 'PLAN_PAGO', tratamientos: ids.slice(0, 20).map((idTratamiento) => ({ idTratamiento })) })).body.data;
        expect(cobro.detalle).toHaveLength(20);
        expect((await api.post(`/cobros/${cobro.idCobro}/plan-pago`, { numeroCuotas: 12, periodicidad: 'MENSUAL' })).status).toBe(201);

        const t = texto(await pdf(`/cobros/${cobro.idCobro}/pdf`));
        expect(t).toContain('/Count 2');
        expect(t.match(/\(Comprobante de cobro\) Tj/g)).toHaveLength(2);
    });

    test('FR-022: comprobante de cada abono con su distribución; anulado con su marca; inexistentes -> 404 en el sobre', async () => {
        const abono = texto(await pdf('/pagos/5/pdf'));
        expect(abono).toContain('Comprobante de pago');
        expect(abono).toContain('Cuota 1');
        expect(abono).toContain('$ 500.000');
        expect(texto(await pdf('/cobros/5/pdf'))).toContain('ANULADO');
        esperarError(await api.get('/pagos/999/pdf'), 404, 'PAGO_NO_EXISTE');
        esperarError(await api.get('/cobros/999/pdf'), 404, 'COBRO_NO_EXISTE');
        esperarError(await api.get('/pagos/5/pdf', CAROLINA), 403, 'SIN_PERMISO');
    });
});

// ---------------------------------------------------------------- Spec 002 · RN-05
describe('Spec 002 · cobros pendientes de un usuario (RN-05, HU-17)', () => {
    beforeAll(recrearBaseDePruebas);

    test('RN-05: un paciente inactivo con un cobro PENDIENTE no se elimina', async () => {
        await db.ejecutarConsulta("UPDATE USUARIO SET estado = 'INACTIVO' WHERE id_usuario = 17");
        const res = await api.delete('/usuarios/17');
        esperarError(res, 409, 'USUARIO_CON_PENDIENTES');
        expect(res.body.error.details.pendientes).toEqual(expect.arrayContaining([
            expect.objectContaining({ tipo: 'cobros_pendientes', detalle: [{ idCobro: 4, numero: 'CB-000004', saldo: 300000 }] }),
        ]));
    });
});
