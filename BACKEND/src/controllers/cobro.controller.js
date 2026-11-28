/**
 * Controlador de Cobros (spec 010 · HU-78 a HU-84, HU-86 creación del plan).
 * Valida los parámetros de ruta y responde con el sobre C3; los PDF salen como application/pdf
 * (excepción justificada en plan.md · Complexity Tracking). Sus errores sí van en el sobre.
 */

const cobroService = require('../services/cobro.service');
const planPagoService = require('../services/plan-pago.service');
const comprobante = require('../services/comprobante.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};

function enviarPdf(req, res, { buffer, nombre }) {
    const disposicion = String(req.query.descargar) === 'true' ? 'attachment' : 'inline';
    res.set({
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${disposicion}; filename="${nombre}"`,
        'Cache-Control': 'no-store',
        'Content-Length': buffer.length,
    });
    res.status(200).end(buffer);
}

/** POST /cobros (HU-78) -> 201 */
async function crear(req, res) {
    responder(res, await cobroService.crear(cuerpo(req), req.usuario), { status: 201 });
}

/** GET /cobros (HU-81, HU-82) */
async function listar(req, res) {
    const { data, meta } = await cobroService.listar(req.query);
    responder(res, data, { meta });
}

/** GET /cobros/:id (HU-81) */
async function obtener(req, res) {
    responder(res, await cobroService.obtener(leerId(req.params.id), req.usuario));
}

/** PATCH /cobros/:id/anulacion (HU-83) */
async function anular(req, res) {
    responder(res, await cobroService.anular(leerId(req.params.id), cuerpo(req), req.usuario));
}

/** GET /cobros/:id/pdf (HU-84) */
async function pdf(req, res) {
    enviarPdf(req, res, await comprobante.pdfCobro(leerId(req.params.id), req.usuario));
}

/** GET /pagos/:id/pdf (HU-87 · FR-022) */
async function pdfPago(req, res) {
    enviarPdf(req, res, await comprobante.pdfPago(leerId(req.params.id), req.usuario));
}

/** POST /cobros/:id/plan-pago (HU-86) -> 201 */
async function crearPlan(req, res) {
    responder(res, await planPagoService.crear(leerId(req.params.id), cuerpo(req), req.usuario), { status: 201 });
}

/** GET /pacientes/:id/citas?estado&cobrada (HU-79) */
async function citasPorCobrar(req, res) {
    responder(res, await cobroService.citasPorCobrar(leerId(req.params.id), req.query));
}

module.exports = { crear, listar, obtener, anular, pdf, pdfPago, crearPlan, citasPorCobrar };
