/**
 * PDF de la historia clínica (spec 009 · HU-75 esc. 4 · FR-014).
 * Usa el generador sin dependencias de la spec 010 (utils/pdf). Cada página lleva la marca
 * «DOCUMENTO RESERVADO» (Ley 23 de 1981 y Resolución 1995 de 1999: la historia clínica es reservada).
 * La impresión es un acceso más: queda en la bitácora (RNF-SEG-07).
 */

const historiaService = require('./historia-clinica.service');
const { LEYENDA } = require('./odontograma.service');
const { DocumentoPdf, anchoTexto } = require('../utils/pdf');
const { aCentavos, formatoCop } = require('../utils/dinero');

const MARGEN = 50;
const ANCHO_UTIL = 612 - 2 * MARGEN;
const LIMITE_INFERIOR = 60;
const ROJO = [0.73, 0.11, 0.11];
const VERDE = [0.06, 0.46, 0.43]; // #0F766E (docs/branding)

const nombreDe = (p) => [p?.nombre, p?.apellido].filter(Boolean).join(' ');
const valor = (v) => (v === null || v === undefined || String(v).trim() === '' ? 'No registra' : String(v));
const fechaCorta = (iso) => (iso ? String(iso).slice(0, 16).replace('T', ' ') : '');

/** Corta un texto en líneas que caben en `ancho` puntos. */
function partir(texto, tamano, ancho = ANCHO_UTIL) {
    const lineas = [];
    for (const parrafo of String(texto ?? '').split('\n')) {
        let actual = '';
        for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
            const prueba = actual ? `${actual} ${palabra}` : palabra;
            if (anchoTexto(prueba, tamano) > ancho && actual) {
                lineas.push(actual);
                actual = palabra;
            } else actual = prueba;
        }
        lineas.push(actual);
    }
    return lineas;
}

class Redactor {
    constructor(titulo) {
        this.titulo = titulo;
        this.doc = new DocumentoPdf();
        this.pagina = 1;
        this.#encabezado();
    }

    #encabezado() {
        const consultorio = process.env.CONSULTORIO_NOMBRE || 'Centro Odontológico DentalCare';
        this.doc.texto(MARGEN, 750, consultorio, { tamano: 13, negrita: true, color: VERDE });
        this.doc.texto(612 - MARGEN, 750, 'DOCUMENTO RESERVADO', { tamano: 11, negrita: true, alinear: 'derecha', color: ROJO });
        this.doc.texto(MARGEN, 734, this.titulo, { tamano: 10 });
        this.doc.texto(612 - MARGEN, 734, `Página ${this.pagina}`, { tamano: 9, alinear: 'derecha' });
        this.doc.linea(MARGEN, 726, 612 - MARGEN, 726, { grosor: 0.8 });
        this.doc.texto(MARGEN, 30, 'Documento reservado: su divulgación sin autorización del paciente está prohibida (Ley 23 de 1981).', { tamano: 7, color: ROJO });
        this.y = 708;
    }

    #espacio(alto) {
        if (this.y - alto < LIMITE_INFERIOR) {
            this.doc.nuevaPagina();
            this.pagina += 1;
            this.#encabezado();
        }
    }

    seccion(titulo) {
        this.#espacio(34);
        this.y -= 8;
        this.doc.texto(MARGEN, this.y, titulo.toUpperCase(), { tamano: 11, negrita: true, color: VERDE });
        this.y -= 4;
        this.doc.linea(MARGEN, this.y, 612 - MARGEN, this.y, { grosor: 0.3 });
        this.y -= 14;
    }

    parrafo(texto, { tamano = 9, negrita = false, sangria = 0, color = null } = {}) {
        for (const linea of partir(texto, tamano, ANCHO_UTIL - sangria)) {
            this.#espacio(tamano + 4);
            this.doc.texto(MARGEN + sangria, this.y, linea, { tamano, negrita, color });
            this.y -= tamano + 4;
        }
    }

    campo(etiqueta, texto) {
        this.parrafo(`${etiqueta}: ${valor(texto)}`);
    }

    separador() {
        this.y -= 4;
    }
}

/** Buffer PDF con todas las secciones de la historia completa (objeto de historiaService.completa). */
function generar(h) {
    const r = new Redactor(`Historia clínica N.º ${h.idHistoria} · ${nombreDe(h.paciente)}`);

    r.seccion('Paciente');
    r.campo('Nombre', nombreDe(h.paciente));
    r.campo('Documento', `${h.paciente.tipoDocumento || ''} ${h.paciente.numeroDocumento || ''}`.trim());
    r.campo('Apertura', `${h.fechaApertura} por ${nombreDe(h.especialistaApertura)}`);

    r.seccion('Alertas médicas');
    if (h.alertas.length) h.alertas.forEach((a) => r.parrafo(`¡${a.tipo}! ${a.descripcion}`, { negrita: true, color: ROJO }));
    else r.parrafo('Sin alergias registradas');

    r.seccion('Anamnesis');
    r.campo('Antecedentes médicos', h.anamnesis.antecedentesMedicos);
    r.campo('Antecedentes odontológicos', h.anamnesis.antecedentesOdontologicos);
    r.campo('Alergias', h.anamnesis.alergias);
    r.campo('Medicamentos', h.anamnesis.medicamentos);
    r.campo('Hábitos', h.anamnesis.habitos);
    if (h.actualizacionesAnamnesis.length > 1) {
        r.parrafo(`Actualizaciones: ${h.actualizacionesAnamnesis.map((a) => `${fechaCorta(a.fechaHora)} (${nombreDe(a.especialista)})`).join('; ')}`, { tamano: 8 });
    }

    r.seccion('Evoluciones');
    if (!h.evoluciones.length) r.parrafo('Sin evoluciones registradas');
    for (const e of h.evoluciones) {
        r.parrafo(`${fechaCorta(e.fechaHora)} · ${nombreDe(e.especialista)}${e.idCita ? ` · cita ${e.idCita}` : ''}`, { negrita: true });
        r.campo('Motivo', e.motivoConsulta);
        r.campo('Diagnóstico', `${valor(e.diagnostico)}${e.codigoCie10 ? ` (CIE-10 ${e.codigoCie10})` : ''}`);
        r.campo('Procedimiento', e.procedimiento);
        if (e.observaciones) r.campo('Observaciones', e.observaciones);
        e.aclaraciones.forEach((a) => r.parrafo(`Aclaración ${fechaCorta(a.fechaHora)} (${nombreDe(a.especialista)}): ${a.observaciones}`, { sangria: 14, tamano: 8 }));
        r.separador();
    }

    r.seccion('Odontograma (registros vigentes, numeración FDI)');
    if (!h.odontograma.length) r.parrafo('Sin hallazgos registrados');
    h.odontograma.forEach((o) => r.parrafo(`Pieza ${o.pieza} · ${o.superficie.toLowerCase()} · ${LEYENDA[o.hallazgo]?.etiqueta || o.hallazgo} (${fechaCorta(o.fecha)})`));

    r.seccion('Radiografías e imágenes');
    if (!h.archivos.length) r.parrafo('Sin archivos adjuntos');
    h.archivos.forEach((a) => r.parrafo(`${a.fecha} · ${a.tipo} · ${valor(a.descripcion)} (${Math.ceil(a.tamanoBytes / 1024)} KB)`));

    r.seccion('Planes de tratamiento');
    if (!h.planesTratamiento.length) r.parrafo('Sin planes registrados');
    for (const p of h.planesTratamiento) {
        r.parrafo(`Plan ${p.idPlan} · ${p.fecha} · ${p.estado} · total ${formatoCop(aCentavos(p.total))} · avance ${p.avance.realizados}/${p.avance.total}`, { negrita: true });
        p.detalles.forEach((d) => r.parrafo(`${d.realizado ? '[x]' : '[ ]'} ${d.nombre}${d.pieza ? ` pieza ${d.pieza}` : ''} · ${formatoCop(aCentavos(d.precio))}`, { sangria: 14 }));
    }

    r.seccion('Consentimientos informados');
    if (!h.consentimientos.length) r.parrafo('Sin consentimientos registrados');
    h.consentimientos.forEach((c) => r.parrafo(`${fechaCorta(c.fechaHora)} · ${c.tratamiento.nombre} · versión ${c.textoVersion} · aceptado por ${c.aceptadoPor}${c.idArchivo ? ' · documento adjunto' : ''}`));

    return r.doc.aBuffer();
}

/** GET /historias-clinicas/:id/pdf: { buffer, nombre }. Audita IMPRIMIR_HISTORIA_CLINICA. */
async function pdfDeHistoria(idHistoria, actor) {
    const historia = await historiaService.completa(idHistoria, actor, { accion: historiaService.ACCIONES.IMPRIMIR });
    return { buffer: generar(historia), nombre: `historia-clinica-${idHistoria}.pdf` };
}

module.exports = { pdfDeHistoria, generar, partir };
