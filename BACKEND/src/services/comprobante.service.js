/**
 * Comprobantes en PDF (spec 010 · HU-84, FR-014, FR-015, FR-022 · research R-11).
 *  - pdfCobro(idCobro, actor): datos del consultorio, número, fecha, paciente, tratamientos, pagos, saldo
 *    y cronograma del plan; marca «ANULADO» si aplica.
 *  - pdfPago(idPago, actor): comprobante de un abono con su distribución entre cuotas y el saldo.
 * Acceso: personal con cobros.ver; un paciente solo los suyos (403 si es ajeno, HU-84 esc. 2).
 */

const cobroService = require('./cobro.service');
const cobroModel = require('../models/cobro.model');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { DocumentoPdf } = require('../utils/pdf');
const { aCentavos, formatoCop } = require('../utils/dinero');

const MARGEN = 50;
const DERECHA = 562;
const PIE = 70;
const ROJO = [0.75, 0.1, 0.1];

const cop = (pesos) => formatoCop(aCentavos(Math.abs(pesos).toFixed(2)) * (pesos < 0 ? -1 : 1));
const fechaHora = (iso) => (iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : '');

/** Escribe renglones en el documento y salta de página cuando no caben. */
class Hoja {
    constructor(titulo) {
        this.doc = new DocumentoPdf();
        this.titulo = titulo;
        this.y = 0;
        this.#encabezado();
    }

    #encabezado() {
        const d = this.doc;
        d.texto(MARGEN, 742, process.env.CONSULTORIO_NOMBRE || 'DentalCare', { tamano: 15, negrita: true });
        const datos = [process.env.CONSULTORIO_NIT && `NIT ${process.env.CONSULTORIO_NIT}`, process.env.CONSULTORIO_DIRECCION, process.env.CONSULTORIO_TELEFONO && `Tel. ${process.env.CONSULTORIO_TELEFONO}`]
            .filter(Boolean).join(' · ');
        if (datos) d.texto(MARGEN, 726, datos, { tamano: 9 });
        d.texto(DERECHA, 742, this.titulo, { tamano: 12, negrita: true, alinear: 'derecha' });
        d.linea(MARGEN, 716, DERECHA, 716, { grosor: 1 });
        this.y = 698;
    }

    espacio(alto) {
        if (this.y - alto < PIE) {
            this.doc.nuevaPagina();
            this.#encabezado();
        }
    }

    renglon(columnas, { tamano = 10, negrita = false, alto = 15, color = null } = {}) {
        this.espacio(alto);
        for (const [x, texto, alinear] of columnas) this.doc.texto(x, this.y, String(texto ?? ''), { tamano, negrita, alinear, color });
        this.y -= alto;
    }

    linea() {
        this.espacio(8);
        this.doc.linea(MARGEN, this.y + 10, DERECHA, this.y + 10);
        this.y -= 6;
    }

    titulo2(texto) {
        this.y -= 6;
        this.renglon([[MARGEN, texto]], { negrita: true, tamano: 11, alto: 16 });
    }

    aBuffer() {
        return this.doc.aBuffer();
    }
}

function encabezadoCobro(h, cobro) {
    const p = cobro.paciente;
    h.renglon([[MARGEN, `Número: ${cobro.numero}`], [330, `Fecha: ${fechaHora(cobro.fecha)}`]], { negrita: true });
    h.renglon([[MARGEN, `Paciente: ${p.nombre} ${p.apellido}`], [330, `Documento: ${p.tipoDocumento ?? ''} ${p.numeroDocumento ?? ''}`]]);
    const forma = cobro.formaPago === 'PLAN_PAGO' ? 'Plan de pago' : 'Contado';
    h.renglon([[MARGEN, `Forma de pago: ${forma}`], [330, cobro.cita ? `Cita: ${cobro.cita.fecha} ${cobro.cita.horaInicio}` : 'Sin cita']]);
}

class ComprobanteService {
    /** GET /cobros/:id/pdf -> { buffer, nombre } */
    async pdfCobro(idCobro, actor) {
        await cobroService.exigirAcceso(idCobro, actor);
        const cobro = await cobroService.obtener(idCobro, actor);
        const h = new Hoja('Comprobante de cobro');
        encabezadoCobro(h, cobro);
        if (cobro.anulado) {
            h.y -= 4;
            h.renglon([[MARGEN, 'ANULADO']], { tamano: 20, negrita: true, color: ROJO, alto: 22 });
            h.renglon([[MARGEN, `Motivo: ${cobro.anulacion.motivo}`]], { color: ROJO });
            if (cobro.anulacion.devolucion) {
                const dv = cobro.anulacion.devolucion;
                h.renglon([[MARGEN, `Devolución: ${cop(dv.valor)} (${dv.metodo}${dv.referencia ? ` ${dv.referencia}` : ''})`]], { color: ROJO });
            }
        }

        h.titulo2('Tratamientos');
        h.renglon([[MARGEN, 'Tratamiento'], [380, 'Cant.', 'derecha'], [470, 'Precio', 'derecha'], [DERECHA, 'Subtotal', 'derecha']], { negrita: true, tamano: 9 });
        h.linea();
        for (const d of cobro.detalle) {
            h.renglon([[MARGEN, d.nombre], [380, d.cantidad, 'derecha'], [470, cop(d.precioUnitario), 'derecha'], [DERECHA, cop(d.subtotal), 'derecha']]);
        }
        h.linea();
        h.renglon([[470, 'Subtotal', 'derecha'], [DERECHA, cop(cobro.subtotal), 'derecha']]);
        h.renglon([[470, 'Descuento', 'derecha'], [DERECHA, cop(-cobro.descuento), 'derecha']]);
        h.renglon([[470, 'Total', 'derecha'], [DERECHA, cop(cobro.total), 'derecha']], { negrita: true });
        h.renglon([[470, 'Pagado', 'derecha'], [DERECHA, cop(cobro.pagado), 'derecha']]);
        h.renglon([[470, 'Saldo', 'derecha'], [DERECHA, cop(cobro.saldo), 'derecha']], { negrita: true });

        if (cobro.pagos.length) {
            h.titulo2('Pagos');
            for (const p of cobro.pagos) {
                const concepto = { CONTADO: 'Contado', CUOTA_INICIAL: 'Cuota inicial', ABONO: 'Abono' }[p.concepto];
                h.renglon([[MARGEN, fechaHora(p.fecha)], [160, `${concepto} · ${p.metodo}${p.referencia ? ` · ${p.referencia}` : ''}`], [DERECHA, cop(p.valor), 'derecha']]);
            }
        }

        if (cobro.plan) {
            const pl = cobro.plan;
            h.titulo2(`Plan de pago: ${pl.numeroCuotas} cuotas ${pl.periodicidad.toLowerCase()}es · ${pl.estado.replace('_', ' ').toLowerCase()}`);
            h.renglon([[MARGEN, 'Cuota'], [130, 'Vence'], [330, 'Valor', 'derecha'], [440, 'Pagado', 'derecha'], [DERECHA, 'Estado', 'derecha']], { negrita: true, tamano: 9 });
            h.linea();
            for (const q of pl.cuotas) {
                h.renglon([[MARGEN, q.numero], [130, q.fechaVencimiento], [330, cop(q.valor), 'derecha'], [440, cop(q.valorPagado), 'derecha'], [DERECHA, q.estado, 'derecha']]);
            }
        }
        h.y -= 10;
        h.renglon([[MARGEN, 'Documento generado por DentalCare. Valores en pesos colombianos (COP).']], { tamano: 8 });
        return { buffer: h.aBuffer(), nombre: `${cobro.numero}.pdf` };
    }

    /** GET /pagos/:id/pdf -> comprobante del abono (FR-022). */
    async pdfPago(idPago, actor) {
        const pago = await cobroModel.buscarPago(idPago);
        if (!pago) throw new ErrorNegocio(404, 'PAGO_NO_EXISTE', 'Pago no encontrado');
        await cobroService.exigirAcceso(pago.idCobro, actor);
        const cobro = await cobroService.obtener(pago.idCobro, actor);
        const detalle = cobro.pagos.find((p) => p.idPago === idPago);

        const h = new Hoja('Comprobante de pago');
        encabezadoCobro(h, cobro);
        h.titulo2('Pago recibido');
        const concepto = { CONTADO: 'Contado', CUOTA_INICIAL: 'Cuota inicial', ABONO: 'Abono' }[detalle.concepto];
        h.renglon([[MARGEN, `Pago N.° ${detalle.idPago} · ${concepto}`], [330, `Fecha: ${fechaHora(detalle.fecha)}`]]);
        h.renglon([[MARGEN, `Método: ${detalle.metodo}${detalle.referencia ? ` · Ref. ${detalle.referencia}` : ''}`], [DERECHA, cop(detalle.valor), 'derecha']], { negrita: true });
        if (detalle.cuotas.length) {
            h.titulo2('Aplicado a');
            for (const a of detalle.cuotas) h.renglon([[MARGEN, `Cuota ${a.numeroCuota}`], [DERECHA, cop(a.valor), 'derecha']]);
        }
        // Saldo del plan después de este pago: el saldo actual + los abonos posteriores.
        const posteriores = cobro.pagos.filter((p) => p.concepto === 'ABONO' && p.idPago > idPago).reduce((t, p) => t + p.valor, 0);
        h.linea();
        h.renglon([[470, 'Saldo después del pago', 'derecha'], [DERECHA, cop(cobro.anulado ? 0 : cobro.saldo + posteriores), 'derecha']], { negrita: true });
        if (cobro.anulado) h.renglon([[MARGEN, 'COBRO ANULADO']], { negrita: true, color: ROJO });
        return { buffer: h.aBuffer(), nombre: `${cobro.numero}-pago-${idPago}.pdf` };
    }
}

module.exports = new ComprobanteService();
