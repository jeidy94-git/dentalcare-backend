/**
 * Servicio de Evoluciones (spec 009-historia-clinica · HU-72, HU-77 esc. 2).
 * Reglas:
 *  FR-004 Motivo, diagnóstico (con código CIE-10 opcional), procedimiento y observaciones, asociados a la cita,
 *         con fecha y hora del SERVIDOR y el especialista autenticado.
 *  FR-005 / RN-18 Una evolución no se modifica ni se elimina: se agregan aclaraciones vinculadas (409 con sugerencia).
 *  FR-006 Si la cita estaba PENDIENTE, pasa a REALIZADA en la MISMA transacción (contrato 010 §5).
 *  HU-72 esc. 3 La cita debe ser de la agenda del especialista y de este paciente (403 / 409).
 *  RN-19 / FR-018 Si un tratamiento de la cita (o de `tratamientos`) requiere consentimiento y no hay uno
 *         aceptado en la historia -> 409 CONSENTIMIENTO_REQUERIDO.
 * Una sola evolución principal por cita (las demás notas son aclaraciones; research R-04).
 */

const db = require('../config/database');
const evolucionModel = require('../models/evolucion.model');
const historiaModel = require('../models/historia-clinica.model');
const consentimientoModel = require('../models/consentimiento.model');
const citaModel = require('../models/cita.model');
const citaService = require('./cita.service');
const historiaService = require('./historia-clinica.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, limpio } = require('../utils/validacion');
const { ahoraBogota } = require('../utils/fechas');

const { ACCIONES } = historiaService;
const CIE10 = /^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$/;
const MAX_TRATAMIENTOS = 10;

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

class EvolucionService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
    }

    /** GET /historias-clinicas/:id/evoluciones: cronológicas con sus aclaraciones (FR-012). */
    async listar(idHistoria, actor) {
        await historiaService.acceder(idHistoria, actor);
        await historiaService.auditar(actor, ACCIONES.VER, idHistoria, 'evoluciones');
        return historiaService.agruparAclaraciones(await evolucionModel.deHistoria(idHistoria));
    }

    /** POST /historias-clinicas/:id/evoluciones (HU-72 · FR-004, FR-006, RN-19). */
    async registrar(idHistoria, datos = {}, actor) {
        const v = new Validador()
            .entero('idCita', datos.idCita, { obligatorio: false })
            .texto('motivoConsulta', datos.motivoConsulta, { min: 3, max: 300 })
            .texto('diagnostico', datos.diagnostico, { min: 3, max: 5000 })
            .texto('codigoCie10', datos.codigoCie10, { obligatorio: false, max: 10 })
            .texto('procedimiento', datos.procedimiento, { min: 3, max: 5000 })
            .texto('observaciones', datos.observaciones, { obligatorio: false, max: 5000 });
        if (!v.errores.codigoCie10 && texto(datos.codigoCie10) && !CIE10.test(texto(datos.codigoCie10).toUpperCase())) {
            v.agregar('codigoCie10', 'Código CIE-10 inválido (p. ej. K02.1)');
        }
        const extras = datos.tratamientos ?? [];
        if (!Array.isArray(extras) || extras.length > MAX_TRATAMIENTOS || !extras.every((id) => /^[1-9]\d{0,9}$/.test(String(id)))) {
            v.agregar('tratamientos', `Lista de hasta ${MAX_TRATAMIENTOS} identificadores de tratamiento`);
        }
        v.validar();

        const { historia, ctx } = await historiaService.acceder(idHistoria, actor, { soloEspecialista: true });
        const idCita = texto(datos.idCita) ? Number(datos.idCita) : null;
        const cita = idCita ? await this.#citaAtendible(idCita, historia, ctx) : null;

        const idsTratamiento = [...extras.map(Number), ...(cita ? await evolucionModel.tratamientosDeCita(idCita) : [])];
        await this.#exigirConsentimientos(idHistoria, idsTratamiento);

        const idEvolucion = await db.transaccion(async (tx) => {
            const id = await evolucionModel.crear({
                idHistoria, idCita, idEspecialista: ctx.idEspecialista,
                motivoConsulta: texto(datos.motivoConsulta), diagnostico: texto(datos.diagnostico),
                codigoCie10: limpio(datos.codigoCie10)?.toUpperCase() ?? null, procedimiento: texto(datos.procedimiento),
                observaciones: limpio(datos.observaciones), esAclaracionDe: null,
            }, tx);
            if (cita && cita.estado === 'PENDIENTE' && (await citaModel.cambiarEstado(idCita, 'REALIZADA', null, tx)) === 0) {
                throw new ErrorNegocio(409, 'CITA_NO_ATENDIBLE', 'La cita cambió de estado; recargue los datos');
            }
            return id;
        });
        await historiaService.auditar(actor, ACCIONES.EVOLUCION, idHistoria, idCita ? `cita ${idCita}` : null);
        return { ...(await evolucionModel.buscarPorId(idEvolucion)), citaRealizada: Boolean(cita) };
    }

    /** POST /evoluciones/:id/aclaraciones (HU-72 esc. 2 · FR-005, RN-18). Se vincula a la evolución principal. */
    async aclarar(idEvolucion, datos = {}, actor) {
        new Validador().texto('texto', datos.texto, { min: 5, max: 5000 }).validar();
        const original = await this.#obtener(idEvolucion);
        const { ctx } = await historiaService.acceder(original.idHistoria, actor, { soloEspecialista: true });
        const principal = original.esAclaracionDe || original.idEvolucion;
        const id = await evolucionModel.crear({
            idHistoria: original.idHistoria, idCita: null, idEspecialista: ctx.idEspecialista,
            motivoConsulta: `Aclaración de la evolución ${principal}`, diagnostico: null, codigoCie10: null, procedimiento: null,
            observaciones: texto(datos.texto), esAclaracionDe: principal,
        });
        await historiaService.auditar(actor, ACCIONES.ACLARACION, original.idHistoria, `evolución ${principal}`);
        return evolucionModel.buscarPorId(id);
    }

    /** PUT / PATCH / DELETE /evoluciones/:id (HU-72 esc. 2): nunca se modifica; se ofrece la aclaración. */
    async rechazarModificacion(idEvolucion) {
        const evolucion = await this.#obtener(idEvolucion);
        throw new ErrorNegocio(409, 'EVOLUCION_INMUTABLE', 'Una evolución guardada no se modifica ni se elimina; agregue una aclaración', {
            sugerencia: 'aclaracion',
            ruta: `/api/v1/evoluciones/${evolucion.esAclaracionDe || evolucion.idEvolucion}/aclaraciones`,
        });
    }

    // ------------------------------------------------------------------ privados

    async #obtener(idEvolucion) {
        const evolucion = await evolucionModel.buscarPorId(idEvolucion);
        if (!evolucion) throw new ErrorNegocio(404, 'EVOLUCION_NO_EXISTE', 'Evolución no encontrada');
        return evolucion;
    }

    /** HU-72 esc. 1 y 3: cita del paciente, de mi agenda, pendiente o realizada, ya ocurrida y sin evolución. */
    async #citaAtendible(idCita, historia, ctx) {
        const cita = await citaService.obtenerCita(idCita);
        if (cita.idPaciente !== historia.idPaciente) {
            throw new ErrorNegocio(409, 'CITA_DE_OTRO_PACIENTE', 'La cita no corresponde al paciente de esta historia');
        }
        if (cita.idEspecialista !== ctx.idEspecialista) {
            throw new ErrorNegocio(403, 'SIN_PERMISO', 'La cita no es de su agenda');
        }
        if (cita.estado === 'CANCELADA') throw new ErrorNegocio(409, 'CITA_CANCELADA', 'La cita está cancelada');
        if (cita.fecha > ahoraBogota(this.ahora()).fecha) {
            throw new ErrorNegocio(409, 'CITA_FUTURA', 'No se registra la evolución de una cita que aún no ocurre');
        }
        const previa = await evolucionModel.principalDeCita(idCita);
        if (previa) {
            throw new ErrorNegocio(409, 'EVOLUCION_YA_REGISTRADA', 'La cita ya tiene evolución; agregue una aclaración', {
                idEvolucion: previa.idEvolucion, sugerencia: 'aclaracion',
            });
        }
        return cita;
    }

    /** RN-19 / FR-018. */
    async #exigirConsentimientos(idHistoria, idsTratamiento) {
        const requieren = await historiaModel.requierenConsentimiento(idsTratamiento);
        if (!requieren.length) return;
        const conConsentimiento = await consentimientoModel.tratamientosConConsentimiento(idHistoria, requieren.map((t) => t.idTratamiento));
        const faltan = requieren.filter((t) => !conConsentimiento.has(t.idTratamiento));
        if (faltan.length) {
            throw new ErrorNegocio(
                409,
                'CONSENTIMIENTO_REQUERIDO',
                `Falta el consentimiento informado de: ${faltan.map((t) => t.nombre).join(', ')}`,
                { tratamientos: faltan }
            );
        }
    }
}

module.exports = new EvolucionService();
