/**
 * Servicio de Historia clínica (spec 009-historia-clinica · HU-71 y HU-75) y control de acceso del módulo.
 * Reglas:
 *  RN-17 Solo el especialista TRATANTE y el Administrador acceden a la historia (research R-03); la
 *        Recepcionista no tiene permiso `historia-clinica.*` (403 en el middleware). Cada acceso, anotación
 *        o intento denegado queda en la bitácora inalterable (RNF-SEG-07, SC-002).
 *  FR-001 Una única historia por paciente (409 HISTORIA_YA_EXISTE con su id: «me lleva a la existente»).
 *  FR-003 La anamnesis se actualiza con bloqueo optimista y cada versión queda registrada con fecha y autor.
 *  RNF-SAF-01 Configura el puerto `alertas` (contrato 008 §2): las alergias salen en la cabecera de la
 *        historia y en el detalle de las citas.
 *
 * Las anotaciones clínicas (apertura, anamnesis, evoluciones, odontograma, planes) las firma un especialista:
 * el Administrador consulta, pero no las escribe (research R-03).
 * Registra en la spec 004 el verificador `historias_clinicas` (HU-30 esc. 2).
 */

const db = require('../config/database');
const historiaModel = require('../models/historia-clinica.model');
const evolucionModel = require('../models/evolucion.model');
const odontogramaModel = require('../models/odontograma.model');
const archivoModel = require('../models/archivo-clinico.model');
const planModel = require('../models/plan-tratamiento.model');
const consentimientoModel = require('../models/consentimiento.model');
const auditoria = require('./auditoria.service');
const especialistaService = require('./especialista.service');
const { puertos, configurar } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, limpio } = require('../utils/validacion');
const { ahoraBogota } = require('../utils/fechas');

const ROL_ADMINISTRADOR = 'ADMINISTRADOR';
const ENTIDAD = 'HISTORIA_CLINICA';
const CAMPOS_ANAMNESIS = ['antecedentesMedicos', 'antecedentesOdontologicos', 'alergias', 'medicamentos', 'habitos'];

/** Acciones de bitácora del módulo (LOG_AUDITORIA.accion, ≤ 40). */
const ACCIONES = Object.freeze({
    VER: 'VER_HISTORIA_CLINICA',
    ABRIR: 'ABRIR_HISTORIA_CLINICA',
    ANAMNESIS: 'ACTUALIZAR_ANAMNESIS',
    EVOLUCION: 'REGISTRAR_EVOLUCION',
    ACLARACION: 'REGISTRAR_ACLARACION',
    ODONTOGRAMA: 'REGISTRAR_ODONTOGRAMA',
    VER_ODONTOGRAMA: 'VER_ODONTOGRAMA',
    ADJUNTAR: 'ADJUNTAR_ARCHIVO_CLINICO',
    DESCARGAR: 'DESCARGAR_ARCHIVO_CLINICO',
    IMPRIMIR: 'IMPRIMIR_HISTORIA_CLINICA',
    PLAN: 'REGISTRAR_PLAN_TRATAMIENTO',
    PLAN_ESTADO: 'CAMBIAR_ESTADO_PLAN_TRATAMIENTO',
    PLAN_AVANCE: 'MARCAR_AVANCE_PLAN_TRATAMIENTO',
    CONSENTIMIENTO: 'REGISTRAR_CONSENTIMIENTO',
    DENEGADO: 'ACCESO_DENEGADO_HISTORIA',
});

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

/** Alergias separadas por ; , o salto de línea -> [{ tipo: 'ALERGIA', descripcion }]. */
function alertasDe(alergias) {
    return texto(alergias)
        .split(/[;,\n]/)
        .map((a) => a.trim())
        .filter(Boolean)
        .map((descripcion) => ({ tipo: 'ALERGIA', descripcion }));
}

class HistoriaClinicaService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
        configurar('alertas', { dePaciente: async (idPaciente) => alertasDe(await historiaModel.alergiasDePaciente(idPaciente)) });
        especialistaService.usos.registrar('historias_clinicas', (idEspecialista) => historiaModel.deEspecialista(idEspecialista));
    }

    // ------------------------------------------------------------------ acceso (RN-17) y bitácora

    /** { tipo: 'admin' } | { tipo: 'especialista', idEspecialista } | { tipo: 'otro' } */
    async contexto(actor) {
        if (actor.nombreRol === ROL_ADMINISTRADOR) return { tipo: 'admin' };
        const idEspecialista = await puertos.especialistas.idPorUsuario(actor.idUsuario);
        return idEspecialista ? { tipo: 'especialista', idEspecialista } : { tipo: 'otro' };
    }

    /**
     * Autoriza al actor sobre la historia de un paciente. soloEspecialista: anotaciones que firma un especialista.
     * Si se niega, deja el intento en la bitácora y responde 403.
     */
    async autorizar(idPaciente, actor, { soloEspecialista = false, idHistoria = null } = {}) {
        const ctx = await this.contexto(actor);
        if (ctx.tipo === 'especialista' && (await historiaModel.esTratante(ctx.idEspecialista, idPaciente))) return ctx;
        if (ctx.tipo === 'admin' && !soloEspecialista) return ctx;

        await this.auditar(actor, ACCIONES.DENEGADO, idHistoria, `paciente ${idPaciente}`);
        if (ctx.tipo === 'admin') throw new ErrorNegocio(403, 'SIN_PERMISO', 'Las anotaciones clínicas las registra el especialista tratante');
        if (ctx.tipo === 'especialista') throw new ErrorNegocio(403, 'SIN_PERMISO', 'Solo el especialista tratante accede a la historia de este paciente');
        throw new ErrorNegocio(403, 'SIN_PERMISO', 'Solo el especialista tratante y el Administrador acceden a la historia clínica');
    }

    /** Historia o 404 + autorización. Devuelve { historia, ctx }. */
    async acceder(idHistoria, actor, opciones = {}) {
        const historia = await this.obtener(idHistoria);
        const ctx = await this.autorizar(historia.idPaciente, actor, { ...opciones, idHistoria });
        return { historia, ctx };
    }

    /** Bitácora inalterable (RNF-SEG-07). Nunca rompe la operación. */
    async auditar(actor, accion, idHistoria, detalle = null) {
        await auditoria.registrar({
            accion, idUsuario: actor.idUsuario, correo: actor.correo, entidad: ENTIDAD, idEntidad: idHistoria, detalle, ip: actor.ip,
        });
    }

    async obtener(idHistoria) {
        const historia = await historiaModel.buscarPorId(idHistoria);
        if (!historia) throw new ErrorNegocio(404, 'HISTORIA_NO_EXISTE', 'Historia clínica no encontrada');
        return historia;
    }

    // ------------------------------------------------------------------ HU-71 · apertura y anamnesis

    /** POST /pacientes/:id/historia-clinica (HU-71 · FR-001). */
    async abrir(idPaciente, datos = {}, actor) {
        this.#validarAnamnesis(new Validador(), datos).validar();
        const paciente = await this.#paciente(idPaciente);
        const ctx = await this.autorizar(idPaciente, actor, { soloEspecialista: true });
        const existente = await historiaModel.buscarPorPaciente(idPaciente);
        if (existente) {
            throw new ErrorNegocio(409, 'HISTORIA_YA_EXISTE', 'El paciente ya tiene historia clínica', { idHistoria: existente.idHistoria });
        }
        const anamnesis = this.#normalizarAnamnesis(datos);

        let idHistoria;
        try {
            idHistoria = await db.transaccion(async (tx) => {
                const id = await historiaModel.crear({
                    ...anamnesis, idPaciente, fechaApertura: ahoraBogota(this.ahora()).fecha, idEspecialista: ctx.idEspecialista,
                }, tx);
                await historiaModel.registrarAnamnesis(id, anamnesis, ctx.idEspecialista, tx);
                return id;
            });
        } catch (error) {
            if (error.code !== 'ER_DUP_ENTRY') throw error;
            const otra = await historiaModel.buscarPorPaciente(idPaciente);
            throw new ErrorNegocio(409, 'HISTORIA_YA_EXISTE', 'El paciente ya tiene historia clínica', { idHistoria: otra?.idHistoria ?? null });
        }
        await this.auditar(actor, ACCIONES.ABRIR, idHistoria, `paciente ${paciente.idPaciente}`);
        return this.#completa(await this.obtener(idHistoria), paciente);
    }

    /** PATCH /historias-clinicas/:id/anamnesis (HU-71 · FR-003). `updatedAt` = versión leída. */
    async actualizarAnamnesis(idHistoria, datos = {}, actor) {
        this.#validarAnamnesis(new Validador(), datos).fechaHoraIso('updatedAt', datos.updatedAt).validar();
        const { historia, ctx } = await this.acceder(idHistoria, actor, { soloEspecialista: true });
        const anamnesis = this.#normalizarAnamnesis(datos);
        await db.transaccion(async (tx) => {
            if ((await historiaModel.actualizarAnamnesis(idHistoria, anamnesis, new Date(datos.updatedAt), tx)) === 0) {
                throw new ErrorNegocio(409, 'DATOS_DESACTUALIZADOS', 'La historia fue actualizada por otra persona; recargue los datos antes de guardar');
            }
            await historiaModel.registrarAnamnesis(idHistoria, anamnesis, ctx.idEspecialista, tx);
        });
        await this.auditar(actor, ACCIONES.ANAMNESIS, idHistoria);
        return this.#completa(await this.obtener(idHistoria), await this.#paciente(historia.idPaciente));
    }

    // ------------------------------------------------------------------ HU-75 · consulta

    /** GET /pacientes/:id/historia-clinica (HU-71, HU-75). */
    async dePaciente(idPaciente, actor) {
        const paciente = await this.#paciente(idPaciente);
        const historia = await historiaModel.buscarPorPaciente(idPaciente);
        if (!historia) {
            await this.autorizar(idPaciente, actor);
            throw new ErrorNegocio(404, 'HISTORIA_NO_EXISTE', 'El paciente aún no tiene historia clínica; ábrala con la anamnesis', {
                sugerencia: 'abrir',
            });
        }
        await this.autorizar(idPaciente, actor, { idHistoria: historia.idHistoria });
        await this.auditar(actor, ACCIONES.VER, historia.idHistoria, `paciente ${idPaciente}`);
        return this.#completa(historia, paciente);
    }

    /** GET /historias-clinicas/:id (HU-75). */
    async completa(idHistoria, actor, { accion = ACCIONES.VER } = {}) {
        const { historia } = await this.acceder(idHistoria, actor);
        await this.auditar(actor, accion, idHistoria, `paciente ${historia.idPaciente}`);
        return this.#completa(historia, await this.#paciente(historia.idPaciente));
    }

    // ------------------------------------------------------------------ privados

    async #paciente(idPaciente) {
        const paciente = await puertos.pacientes.obtener(idPaciente);
        if (!paciente) throw new ErrorNegocio(404, 'PACIENTE_NO_EXISTE', 'Paciente no encontrado');
        return paciente;
    }

    /** FR-012: anamnesis, alertas, evoluciones cronológicas, odontograma, archivos, planes y consentimientos. */
    async #completa(historia, paciente) {
        const id = historia.idHistoria;
        const [registros, evoluciones, odontograma, archivos, planes, consentimientos] = await Promise.all([
            historiaModel.registrosAnamnesis(id),
            evolucionModel.deHistoria(id),
            odontogramaModel.vigentes(id),
            archivoModel.deHistoria(id),
            planModel.deHistoria(id),
            consentimientoModel.deHistoria(id),
        ]);
        const detalles = await planModel.detallesDe(planes.map((p) => p.idPlan));
        return {
            ...historia,
            paciente: {
                idPaciente: paciente.idPaciente, nombre: paciente.nombre, apellido: paciente.apellido,
                tipoDocumento: paciente.tipoDocumento, numeroDocumento: paciente.numeroDocumento,
            },
            alertas: alertasDe(historia.anamnesis.alergias),
            actualizacionesAnamnesis: registros,
            evoluciones: agruparAclaraciones(evoluciones),
            odontograma,
            archivos: archivos.map(publicoArchivo),
            planesTratamiento: planes.map((p) => conAvance(p, detalles.get(p.idPlan))),
            consentimientos,
            documento: 'RESERVADO',
        };
    }

    #validarAnamnesis(v, d) {
        return v
            .texto('antecedentesMedicos', d.antecedentesMedicos, { max: 2000 })
            .texto('antecedentesOdontologicos', d.antecedentesOdontologicos, { max: 2000 })
            .texto('alergias', d.alergias, { obligatorio: false, max: 300 })
            .texto('medicamentos', d.medicamentos, { obligatorio: false, max: 300 })
            .texto('habitos', d.habitos, { obligatorio: false, max: 300 });
    }

    #normalizarAnamnesis(d) {
        return Object.fromEntries(CAMPOS_ANAMNESIS.map((c) => [c, limpio(d[c])]));
    }
}

// ------------------------------------------------------------------ utilidades de presentación (compartidas)

/** Evoluciones principales en orden cronológico, cada una con sus aclaraciones (RN-18). */
function agruparAclaraciones(evoluciones) {
    const porId = new Map(evoluciones.map((e) => [e.idEvolucion, { ...e, aclaraciones: [] }]));
    const raiz = (e) => {
        let actual = e;
        while (actual.esAclaracionDe && porId.has(actual.esAclaracionDe)) actual = porId.get(actual.esAclaracionDe);
        return actual;
    };
    const principales = [];
    for (const e of porId.values()) {
        if (e.esAclaracionDe) {
            const { aclaraciones, ...nota } = e;
            raiz(e).aclaraciones.push(nota);
        } else principales.push(e);
    }
    return principales;
}

/** Metadatos del archivo sin la ruta interna, con la URL autenticada de descarga. */
function publicoArchivo(a) {
    const { rutaPrivada, ...resto } = a;
    return { ...resto, url: `/api/v1/archivos-clinicos/${a.idArchivo}` };
}

/** Plan con detalles y avance { realizados, total, porcentaje } (FR-016). */
function conAvance(plan, detalles = []) {
    const realizados = detalles.filter((d) => d.realizado).length;
    return {
        ...plan,
        detalles,
        avance: { realizados, total: detalles.length, porcentaje: detalles.length ? Math.round((realizados * 100) / detalles.length) : 0 },
    };
}

module.exports = new HistoriaClinicaService();
module.exports.ACCIONES = ACCIONES;
module.exports.alertasDe = alertasDe;
module.exports.agruparAclaraciones = agruparAclaraciones;
module.exports.publicoArchivo = publicoArchivo;
module.exports.conAvance = conAvance;
