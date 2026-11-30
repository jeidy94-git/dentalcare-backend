/**
 * Planes de pago y abonos contra MySQL real · spec 010 · HU-86, HU-87 (FR-017 a FR-022, RN-21).
 * Las fechas de vencimiento son relativas a hoy (Bogotá) para que las pruebas no caduquen.
 */
const request = require('supertest');

const app = require('../../src/config/app');
const db = require('../../src/config/database');
const { recrearBaseDePruebas } = require('../helpers/baseDatos');
const { USUARIOS, bearer } = require('../helpers/token');
const { esperarContratoC3, esperarError } = require('../helpers/contrato');
const { ahoraBogota, sumarDias, sumarMeses } = require('../../src/utils/fechas');

const ADMIN = bearer(USUARIOS.ADMINISTRADOR);
const RECEPCION = bearer(USUARIOS.RECEPCIONISTA);
const ESPECIALISTA = bearer(USUARIOS.ESPECIALISTA);
const HOY = ahoraBogota().fecha;
const EN_UN_MES = sumarMeses(HOY, 1);

const api = {
    get: (url, auth = RECEPCION) => request(app).get(`/api/v1${url}`).set(...auth),
    post: (url, body, auth = RECEPCION) => request(app).post(`/api/v1${url}`).set(...auth).send(body),
    patch: (url, body, auth = ADMIN) => request(app).patch(`/api/v1${url}`).set(...auth).send(body),
};

/** Cobro de 2.400.000 a plazos (el ejemplo de HU-86): diseño + 2 conductos + 2 resinas + valoración − 30.000. */
const cobroDelEjemplo = async () =>
    (await api.post('/cobros', {
        idPaciente: 2, descuento: 30000, formaPago: 'PLAN_PAGO',
        tratamientos: [{ idTratamiento: 5 }, { idTratamiento: 4, cantidad: 2 }, { idTratamiento: 3, cantidad: 2 }, { idTratamiento: 1 }],
    })).body.data;
const planDelEjemplo = { cuotaInicial: 400000, metodo: 'EFECTIVO', numeroCuotas: 4, periodicidad: 'MENSUAL', fechaPrimeraCuota: EN_UN_MES };
const crearPlan = async (cuerpo = planDelEjemplo) => {
    const cobro = await cobroDelEjemplo();
    return (await api.post(`/cobros/${cobro.idCobro}/plan-pago`, cuerpo)).body.data;
};

afterAll(async () => {
    await db.cerrarConexion();
});

// ---------------------------------------------------------------- US9 · HU-86
describe('US9 · POST /cobros/:id/plan-pago y GET /planes-pago/:id (HU-86)', () => {
    beforeAll(recrearBaseDePruebas);

    test('HU-86 esc.1 / FR-017 / FR-018 / FR-019: 2.400.000 con inicial de 400.000 y 4 mensuales -> 4 cuotas de 500.000', async () => {
        const cobro = await cobroDelEjemplo();
        expect(cobro.total).toBe(2400000);
        const res = await api.post(`/cobros/${cobro.idCobro}/plan-pago`, planDelEjemplo);
        expect(res.status).toBe(201);
        esperarContratoC3(res.body);
        expect(res.body.data).toMatchObject({
            cuotaInicial: 400000, numeroCuotas: 4, periodicidad: 'MENSUAL', saldo: 2000000, estado: 'VIGENTE',
            cobro: { idCobro: cobro.idCobro, numero: cobro.numero, total: 2400000 },
        });
        expect(res.body.data.cuotas.map((q) => [q.numero, q.fechaVencimiento, q.valor, q.estado])).toEqual(
            [0, 1, 2, 3].map((i) => [i + 1, sumarMeses(EN_UN_MES, i), 500000, 'PENDIENTE'])
        );
        expect(res.body.data.pagos).toEqual([expect.objectContaining({ concepto: 'CUOTA_INICIAL', metodo: 'EFECTIVO', valor: 400000 })]);

        const detalle = (await api.get(`/cobros/${cobro.idCobro}`)).body.data;
        expect(detalle).toMatchObject({ pagado: 400000, saldo: 2000000, estado: 'PENDIENTE' });
        expect(detalle.acciones).toMatchObject({ crearPlan: false, abonar: true });
    });

    test('HU-86 esc.2: más cuotas que el máximo, inicial mayor o igual que el total, fecha no futura -> 422', async () => {
        const { idCobro } = await cobroDelEjemplo();
        const detalles = async (cuerpo) => {
            const res = await api.post(`/cobros/${idCobro}/plan-pago`, { ...planDelEjemplo, ...cuerpo });
            esperarError(res, 422, 'VALIDACION');
            return Object.keys(res.body.error.details);
        };
        expect(await detalles({ numeroCuotas: 13 })).toEqual(['numeroCuotas']);
        expect(await detalles({ cuotaInicial: 2400000 })).toEqual(['cuotaInicial']);
        expect(await detalles({ fechaPrimeraCuota: HOY })).toEqual(['fechaPrimeraCuota']);
        expect(await detalles({ metodo: undefined })).toEqual(['metodo']);
        expect(await detalles({ periodicidad: 'SEMANAL' })).toEqual(['periodicidad']);
    });

    test('HU-86 esc.3: el plan se consulta con su cronograma de valor, vencimiento y estado', async () => {
        const plan = await crearPlan();
        const res = await api.get(`/planes-pago/${plan.idPlanPago}`);
        expect(res.status).toBe(200);
        expect(res.body.data.cuotas).toHaveLength(4);
        expect(res.body.data.cuotas[0]).toEqual({
            idCuota: expect.any(Number), numero: 1, fechaVencimiento: EN_UN_MES, valor: 500000, valorPagado: 0, pendiente: 500000, estado: 'PENDIENTE',
        });
        expect(res.body.data.cobro.paciente).toMatchObject({ nombre: 'Carolina' });
        esperarError(await api.get('/planes-pago/999'), 404, 'PLAN_NO_EXISTE');
    });

    test('FR-019: sin cuota inicial y quincenal sin fecha -> la última absorbe la diferencia y vence cada 15 días', async () => {
        const cobro = (await api.post('/cobros', { idPaciente: 1, tratamientos: [{ idTratamiento: 4 }], formaPago: 'PLAN_PAGO' })).body.data;
        const res = await api.post(`/cobros/${cobro.idCobro}/plan-pago`, { numeroCuotas: 3, periodicidad: 'quincenal' });
        expect(res.status).toBe(201);
        expect(res.body.data.pagos).toEqual([]);
        expect(res.body.data.cuotas.map((q) => [q.fechaVencimiento, q.valor])).toEqual([
            [sumarDias(HOY, 15), 116666], [sumarDias(HOY, 30), 116666], [sumarDias(HOY, 45), 116668],
        ]);
    });

    test('contado -> 409; ya tiene plan -> 409; anulado -> 409; inexistente -> 404; especialista -> 403', async () => {
        esperarError(await api.post('/cobros/1/plan-pago', planDelEjemplo), 409, 'COBRO_DE_CONTADO');
        esperarError(await api.post('/cobros/3/plan-pago', planDelEjemplo), 409, 'PLAN_YA_EXISTE');
        const { idCobro } = await cobroDelEjemplo();
        await api.patch(`/cobros/${idCobro}/anulacion`, { motivo: 'Registro de prueba' });
        esperarError(await api.post(`/cobros/${idCobro}/plan-pago`, planDelEjemplo), 409, 'COBRO_ANULADO');
        esperarError(await api.post('/cobros/999/plan-pago', planDelEjemplo), 404, 'COBRO_NO_EXISTE');
        esperarError(await api.post('/cobros/3/plan-pago', planDelEjemplo, ESPECIALISTA), 403, 'SIN_PERMISO');
    });

    test('RNF-SEG-07: crear el plan queda en la bitácora (CREAR_PLAN_PAGO) con el usuario y el resumen del plan', async () => {
        const plan = await crearPlan();
        const filas = await db.ejecutarConsulta(
            "SELECT * FROM LOG_AUDITORIA WHERE accion = 'CREAR_PLAN_PAGO' AND entidad = 'PLAN_PAGO' AND id_entidad = ?",
            [plan.idPlanPago]
        );
        expect(filas).toHaveLength(1);
        expect(filas[0]).toMatchObject({ id_usuario: USUARIOS.RECEPCIONISTA });
        expect(filas[0].detalle).toBe(`Cobro ${plan.cobro.idCobro}: inicial 400000, 4 cuotas MENSUAL`);
    });

    test('dos planes simultáneos para el mismo cobro -> uno 201 y otro 409', async () => {
        const { idCobro } = await cobroDelEjemplo();
        const estados = (await Promise.all([
            api.post(`/cobros/${idCobro}/plan-pago`, planDelEjemplo), api.post(`/cobros/${idCobro}/plan-pago`, planDelEjemplo),
        ])).map((r) => r.status).sort();
        expect(estados).toEqual([201, 409]);
    });
});

// ---------------------------------------------------------------- US10 · HU-87
describe('US10 · POST /planes-pago/:id/abonos (HU-87, RN-21)', () => {
    let planA;
    let planB;
    beforeAll(async () => {
        await recrearBaseDePruebas();
        planA = await crearPlan();
        planB = await crearPlan();
    });
    const abonar = (plan, cuerpo, auth) => api.post(`/planes-pago/${plan.idPlanPago ?? plan}/abonos`, cuerpo, auth);

    test('HU-87 esc.1 / FR-020: saldo 2.000.000 y abono de 500.000 -> cuota 1 pagada, saldo 1.500.000 y comprobante', async () => {
        const res = await abonar(planA, { metodo: 'EFECTIVO', valor: 500000 });
        expect(res.status).toBe(201);
        expect(res.body.data).toMatchObject({
            aplicado: [{ idCuota: planA.cuotas[0].idCuota, numeroCuota: 1, valor: 500000 }],
            saldo: 1500000, estadoPlan: 'VIGENTE', estadoCobro: 'PENDIENTE',
            pago: { concepto: 'ABONO', metodo: 'EFECTIVO', valor: 500000 },
        });
        expect(res.body.data.comprobante).toBe(`/api/v1/pagos/${res.body.data.pago.idPago}/pdf`);
        const plan = (await api.get(`/planes-pago/${planA.idPlanPago}`)).body.data;
        expect(plan.cuotas[0]).toMatchObject({ estado: 'PAGADA', valorPagado: 500000, pendiente: 0 });
        expect((await request(app).get(res.body.data.comprobante).set(...RECEPCION)).status).toBe(200);
    });

    test('RNF-SEG-07: cada abono queda en la bitácora (REGISTRAR_ABONO) con el pago, el valor y el saldo', async () => {
        const plan = await crearPlan();
        const res = await abonar(plan, { metodo: 'EFECTIVO', valor: 300000 });
        expect(res.status).toBe(201);
        const filas = await db.ejecutarConsulta(
            "SELECT * FROM LOG_AUDITORIA WHERE accion = 'REGISTRAR_ABONO' AND entidad = 'PAGO' AND id_entidad = ?",
            [res.body.data.pago.idPago]
        );
        expect(filas).toHaveLength(1);
        expect(filas[0]).toMatchObject({ id_usuario: USUARIOS.RECEPCIONISTA });
        expect(filas[0].detalle).toBe(`Plan ${plan.idPlanPago}: abono 300000 EFECTIVO; saldo 1700000`);
        // un abono rechazado no deja rastro en la bitácora
        await abonar(plan, { metodo: 'EFECTIVO', valor: 99999999 });
        expect(await db.ejecutarConsulta(
            "SELECT id_log FROM LOG_AUDITORIA WHERE accion = 'REGISTRAR_ABONO' AND detalle LIKE ?", [`Plan ${plan.idPlanPago}:%`]
        )).toHaveLength(1);
    });

    test('HU-87 esc.2 / RN-21: 700.000 cubre la cuota 1 y abona 200.000 a la cuota 2', async () => {
        const res = await abonar(planB, { metodo: 'TRANSFERENCIA', valor: 700000, referencia: 'TRF-2001' });
        expect(res.status).toBe(201);
        expect(res.body.data.aplicado.map((a) => [a.numeroCuota, a.valor])).toEqual([[1, 500000], [2, 200000]]);
        expect(res.body.data.saldo).toBe(1300000);
        const cuotas = (await api.get(`/planes-pago/${planB.idPlanPago}`)).body.data.cuotas;
        expect(cuotas.slice(0, 2).map((q) => [q.estado, q.valorPagado, q.pendiente])).toEqual([['PAGADA', 500000, 0], ['PENDIENTE', 200000, 300000]]);
    });

    test('HU-87 esc.3 / RN-21: un abono mayor que el saldo -> 422', async () => {
        const res = await abonar(planB, { metodo: 'EFECTIVO', valor: 1300000.01 });
        esperarError(res, 422, 'ABONO_MAYOR_AL_SALDO');
        expect(res.body.error.details.saldo).toBe(1300000);
    });

    test('HU-87 esc.4 / FR-021: el último abono deja el plan y el cobro PAGADOS', async () => {
        const res = await abonar(planA, { metodo: 'TARJETA', valor: 1500000, referencia: 'VOUCHER-77' });
        expect(res.body.data).toMatchObject({ saldo: 0, estadoPlan: 'PAGADO', estadoCobro: 'PAGADO' });
        expect(res.body.data.aplicado.map((a) => a.numeroCuota)).toEqual([2, 3, 4]);
        const cobro = (await api.get(`/cobros/${planA.cobro.idCobro}`)).body.data;
        expect(cobro).toMatchObject({ estado: 'PAGADO', saldo: 0, pagado: 2400000, acciones: { abonar: false } });
        esperarError(await abonar(planA, { metodo: 'EFECTIVO', valor: 1000 }), 409, 'PLAN_NO_VIGENTE');
    });

    test('dos abonos simultáneos que juntos superan el saldo -> uno 201 y otro 422', async () => {
        const estados = (await Promise.all([
            abonar(planB, { metodo: 'EFECTIVO', valor: 1000000 }), abonar(planB, { metodo: 'EFECTIVO', valor: 1000000 }),
        ])).map((r) => r.status).sort();
        expect(estados).toEqual([201, 422]);
    });

    test('RN-21: un plan EN_MORA que se pone al día vuelve a VIGENTE (semilla: CB-000004)', async () => {
        const res = await abonar(2, { metodo: 'EFECTIVO', valor: 200000 });
        expect(res.status).toBe(201);
        expect(res.body.data.aplicado.map((a) => a.numeroCuota)).toEqual([1, 2]);
        expect(res.body.data).toMatchObject({ saldo: 100000, estadoPlan: 'VIGENTE' });
    });

    test('campos inválidos -> 422; inexistente -> 404; especialista -> 403', async () => {
        const sinRef = await abonar(planB, { metodo: 'TARJETA', valor: 1000 });
        esperarError(sinRef, 422, 'VALIDACION');
        expect(sinRef.body.error.details).toHaveProperty('referencia');
        esperarError(await abonar(planB, { metodo: 'EFECTIVO', valor: 0 }), 422, 'VALIDACION');
        esperarError(await abonar(planB, { metodo: 'CHEQUE', valor: 1000 }), 422, 'VALIDACION');
        esperarError(await abonar(999, { metodo: 'EFECTIVO', valor: 1000 }), 404, 'PLAN_NO_EXISTE');
        esperarError(await abonar(planB, { metodo: 'EFECTIVO', valor: 1000 }, ESPECIALISTA), 403, 'SIN_PERMISO');
    });
});
