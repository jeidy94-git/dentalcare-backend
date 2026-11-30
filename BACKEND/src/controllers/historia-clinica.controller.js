/**
 * Controlador de Historia clínica (spec 009-historia-clinica · HU-71 a HU-77).
 * Recibe la petición, valida los parámetros de ruta y responde con el sobre C3. Excepciones justificadas
 * (como en la spec 010): el PDF y la descarga de archivos clínicos salen binarios; sus errores sí van en el sobre.
 * El actor lleva la IP para la bitácora (RNF-SEG-07).
 */

const historiaService = require('../services/historia-clinica.service');
const evolucionService = require('../services/evolucion.service');
const odontogramaService = require('../services/odontograma.service');
const archivoService = require('../services/archivo-clinico.service');
const planService = require('../services/plan-tratamiento.service');
const consentimientoService = require('../services/consentimiento.service');
const { pdfDeHistoria } = require('../services/historia-clinica-pdf.service');
const { responder } = require('../utils/respuesta');
const { leerId } = require('../utils/parametros');

const cuerpo = (req) => req.body ?? {};
const actor = (req) => ({ ...req.usuario, ip: req.ip });
const id = (req) => leerId(req.params.id);

/** Binario privado: nunca en caché (datos clínicos). */
function enviarBinario(req, res, { contenido, mime, nombre }) {
    const disposicion = String(req.query.descargar) === 'true' ? 'attachment' : 'inline';
    res.set({
        'Content-Type': mime,
        'Content-Disposition': `${disposicion}; filename="${encodeURIComponent(nombre)}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Length': contenido.length,
    });
    res.status(200).end(contenido);
}

module.exports = {
    // HU-71 / HU-75 · historia
    abrir: async (req, res) => responder(res, await historiaService.abrir(id(req), cuerpo(req), actor(req)), { status: 201 }),
    dePaciente: async (req, res) => responder(res, await historiaService.dePaciente(id(req), actor(req))),
    obtener: async (req, res) => responder(res, await historiaService.completa(id(req), actor(req))),
    anamnesis: async (req, res) => responder(res, await historiaService.actualizarAnamnesis(id(req), cuerpo(req), actor(req))),
    pdf: async (req, res) => {
        const { buffer, nombre } = await pdfDeHistoria(id(req), actor(req));
        enviarBinario(req, res, { contenido: buffer, mime: 'application/pdf', nombre });
    },

    // HU-72 · evoluciones
    evoluciones: async (req, res) => responder(res, await evolucionService.listar(id(req), actor(req))),
    registrarEvolucion: async (req, res) => responder(res, await evolucionService.registrar(id(req), cuerpo(req), actor(req)), { status: 201 }),
    aclarar: async (req, res) => responder(res, await evolucionService.aclarar(id(req), cuerpo(req), actor(req)), { status: 201 }),
    modificarEvolucion: async (req) => evolucionService.rechazarModificacion(id(req)),

    // HU-73 · odontograma
    odontograma: async (req, res) => responder(res, await odontogramaService.obtener(id(req), actor(req))),
    registrarOdontograma: async (req, res) => responder(res, await odontogramaService.registrar(id(req), cuerpo(req), actor(req)), { status: 201 }),
    pieza: async (req, res) => responder(res, await odontogramaService.historialDePieza(id(req), req.params.pieza, actor(req))),

    // HU-74 · archivos
    archivos: async (req, res) => responder(res, await archivoService.listar(id(req), actor(req))),
    subirArchivo: async (req, res) => {
        const datos = { contenido: req.body, mime: req.get('content-type'), tipo: req.query.tipo, descripcion: req.query.descripcion, nombre: req.query.nombre };
        responder(res, await archivoService.subir(id(req), datos, actor(req)), { status: 201 });
    },
    descargarArchivo: async (req, res) => enviarBinario(req, res, await archivoService.descargar(id(req), actor(req))),

    // HU-76 · planes de tratamiento
    planes: async (req, res) => responder(res, await planService.listar(id(req), actor(req))),
    crearPlan: async (req, res) => responder(res, await planService.crear(id(req), cuerpo(req), actor(req)), { status: 201 }),
    estadoPlan: async (req, res) => responder(res, await planService.cambiarEstado(id(req), cuerpo(req), actor(req))),
    detallePlan: async (req, res) =>
        responder(res, await planService.marcarDetalle(id(req), leerId(req.params.idDetalle, 'idDetalle'), cuerpo(req), actor(req))),

    // HU-77 · consentimientos
    consentimientos: async (req, res) => responder(res, await consentimientoService.listar(id(req), actor(req))),
    registrarConsentimiento: async (req, res) => responder(res, await consentimientoService.registrar(id(req), cuerpo(req), actor(req)), { status: 201 }),
};
