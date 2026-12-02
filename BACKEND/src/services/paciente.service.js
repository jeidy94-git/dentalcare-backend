/**
 * Servicio de Pacientes (spec 006-pacientes · HU-42 a HU-49).
 * Contrato: specs/006-pacientes/contracts/pacientes.api.md · Decisiones: specs/006-pacientes/research.md
 *
 * Regla de inmutabilidad (R-02): no modifica ningún archivo de las specs 001, 002, 003, 007, 008 y 010;
 * solo LLAMA a sus funciones públicas:
 *   - 002: usuarioService.validarDatosPersonales / normalizar / verificarDuplicados, usuarioModel.crear
 *   - 001: rolModel.idPorNombre · 003: pacienteModel.crearFichaMinima / buscarPorUsuario, auditoria.registrar
 *   - 008: citaService.dePaciente / cambiarEstado, puertos.alertas · 010: cobroService.dePaciente
 *
 * Reglas:
 *  RN-10 Documento y correo únicos (RN-04 de USUARIO); un inactivo no recibe citas ni cobros (ya lo validan 008 y 010).
 *  RN-11 Un paciente con citas, cobros o historia clínica no se elimina: se inactiva (verificadores `usos`).
 *  Menores de 18 años: acudiente obligatorio (HU-42 esc. 3, R-06).
 *  Desviaciones heredadas de USUARIO (R-03): correo propio y único, celular único de 10–12 dígitos,
 *  tipos CC/CE/TI/PAS (sin RC) y nombre de 20 caracteres como máximo.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const gestionModel = require('../models/paciente-gestion.model');
const fichaModel = require('../models/paciente-ficha.model');
const pacienteModel = require('../models/paciente.model');
const usuarioModel = require('../models/usuario.model');
const rolModel = require('../models/rol.model');
const usuarioService = require('./usuario.service');
const citaService = require('./cita.service');
const cobroService = require('./cobro.service');
const auditoria = require('./auditoria.service');
const { puertos } = require('../integraciones');
const { crearRegistro } = require('../utils/registro-verificadores');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar } = require('../utils/validacion');
const { ahoraBogota } = require('../utils/fechas');

const ROL_PACIENTE = 'PACIENTE';
const ESTADOS = ['ACTIVO', 'INACTIVO'];
const SEXOS = ['F', 'M', 'OTRO'];
const TIPOS_DOCUMENTO_ACUDIENTE = ['CC', 'CE', 'PAS'];
const DOCUMENTOS_NUMERICOS = ['CC', 'TI'];
const MAYORIA_DE_EDAD = 18;
const EDAD_MAXIMA = 120;
const COSTO_BCRYPT = 10;
const MOTIVO_INACTIVACION = 'Paciente inactivado';

/** Campos que el paciente puede editar en «Mis datos» (HU-49, R-08). El correo y el documento son de solo lectura. */
const CAMPOS_PORTAL_USUARIO = ['celular', 'direccion', 'ciudad'];
const CAMPOS_PORTAL_FICHA = ['eps', 'contactoEmergencia', 'telefonoEmergencia'];
const CAMPOS_PORTAL = [...CAMPOS_PORTAL_USUARIO, ...CAMPOS_PORTAL_FICHA];

const MENSAJE_RC = 'El registro civil (RC) aún no está soportado: la cuenta del paciente admite CC, CE, TI o PAS';

/** Tipos de uso que impiden eliminar un paciente (RN-11). La 009 registrará HISTORIA_CLINICA. */
const TIPOS_USO = Object.freeze({ CITAS: 'citas', COBROS: 'cobros', HISTORIA_CLINICA: 'historia_clinica' });

/** Bitácora (RNF-SEG-07). */
const ACCIONES = Object.freeze({
    CREAR: 'CREAR_PACIENTE',
    EDITAR: 'EDITAR_PACIENTE',
    CAMBIAR_ESTADO: 'CAMBIAR_ESTADO_PACIENTE',
    ELIMINAR: 'ELIMINAR_PACIENTE',
    EDITAR_MIS_DATOS: 'EDITAR_MIS_DATOS_PACIENTE',
});

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const mayusculas = (v) => texto(v).toUpperCase();
const textoONulo = (v) => texto(v) || null;
const sinPermiso = (mensaje) => new ErrorNegocio(403, 'SIN_PERMISO', mensaje);

/** «1.036.555» -> «1036555» para CC y TI (caso límite de la spec); los demás tipos solo se recortan. */
function normalizarDocumento(tipo, numero) {
    if (numero === undefined || numero === null) return numero;
    const valor = String(numero).trim();
    return DOCUMENTOS_NUMERICOS.includes(mayusculas(tipo)) ? valor.replace(/[.\s-]/g, '') : valor;
}

/** Años cumplidos entre 'YYYY-MM-DD' y la fecha de referencia 'YYYY-MM-DD'. */
function edadEn(fechaNacimiento, hoy) {
    const [a, m, d] = fechaNacimiento.split('-').map(Number);
    const [ah, mh, dh] = hoy.split('-').map(Number);
    let edad = ah - a;
    if (mh < m || (mh === m && dh < d)) edad -= 1;
    return edad;
}

/** Cita resumida para el detalle y los errores (HU-45, HU-47). */
function resumenCita(c) {
    return {
        idCita: c.idCita,
        fecha: c.fecha,
        horaInicio: c.horaInicio,
        horaFin: c.horaFin,
        especialista: c.especialista,
        estado: c.estado,
    };
}

class PacienteService {
    constructor() {
        /** Reloj inyectable (pruebas): la edad se calcula con la fecha de Bogotá. */
        this.ahora = () => new Date();

        /** RN-11: verificadores de registros asociados. La 009 agregará HISTORIA_CLINICA. */
        this.usos = crearRegistro('usos de paciente');
        this.usos.registrar(TIPOS_USO.CITAS, async (idPaciente) =>
            (await citaService.dePaciente(idPaciente)).map((c) => ({ idCita: c.idCita, fecha: c.fecha, estado: c.estado }))
        );
        this.usos.registrar(TIPOS_USO.COBROS, async (idPaciente) =>
            (await cobroService.dePaciente(idPaciente)).cobros.map((c) => ({ idCobro: c.idCobro, numero: c.numero }))
        );
    }

    hoy() {
        return ahoraBogota(this.ahora()).fecha;
    }

    // ------------------------------------------------------------------ consultas

    /** GET /pacientes?page&limit&q&estado (HU-43, HU-44). */
    async listar(consulta = {}) {
        new Validador().enLista('estado', consulta.estado, ESTADOS, { obligatorio: false }).validar();
        const { page, limit, offset } = paginar(consulta);
        const filtros = { q: texto(consulta.q) || undefined, estado: mayusculas(consulta.estado) || undefined };
        const [pacientes, total] = await Promise.all([
            gestionModel.listar({ ...filtros, limit, offset }),
            gestionModel.contar(filtros),
        ]);
        const data = pacientes.map((p) => ({
            idPaciente: p.idPaciente,
            nombre: p.nombre,
            apellido: p.apellido,
            tipoDocumento: p.tipoDocumento,
            numeroDocumento: p.numeroDocumento,
            celular: p.celular,
            estado: p.estado,
            fichaCompleta: p.fichaCompleta,
        }));
        return { data, meta: { page, limit, total } };
    }

    /** GET /pacientes/:id (HU-45): datos, alertas, próximas citas, saldo y acciones. Sin datos clínicos (FR-007). */
    async obtener(idPaciente, actor) {
        const paciente = await this.#exigir(idPaciente);
        const [alertas, proximas, cobros, usos] = await Promise.all([
            puertos.alertas.dePaciente(idPaciente),
            citaService.dePaciente(idPaciente, { soloFuturas: true }),
            cobroService.dePaciente(idPaciente),
            this.usos.buscar(idPaciente),
        ]);
        const permisos = actor?.permisos instanceof Set ? actor.permisos : new Set();
        return {
            ...this.#decorar(paciente),
            alertas,
            proximasCitas: proximas.map(resumenCita),
            saldoPendiente: cobros.saldoTotal,
            acciones: {
                editar: paciente.estado === 'ACTIVO' && permisos.has('pacientes.editar'),
                cambiarEstado: permisos.has('pacientes.cambiar_estado'),
                eliminar: permisos.has('pacientes.eliminar') && usos.length === 0,
            },
        };
    }

    // ------------------------------------------------------------------ escritura (personal)

    /** POST /pacientes (HU-42): cuenta USUARIO con contraseña aleatoria + PACIENTE + satélites, en una transacción (R-04). */
    async crear(datos = {}, actor = {}, { ip = null } = {}) {
        const { identidad, ficha, acudiente } = this.#validarRegistro(datos, { exigirAutorizacion: true });
        await usuarioService.verificarDuplicados(identidad);
        const idRol = await rolModel.idPorNombre(ROL_PACIENTE); // el rol nunca viene del cliente
        // Nadie conoce esta contraseña: el paciente activa su acceso con «Olvidé mi contraseña» (spec 003, R-05).
        const contrasenaHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), COSTO_BCRYPT);

        const idPaciente = await db.transaccion(async (tx) => {
            const idUsuario = await usuarioModel.crear({ ...identidad, idRol, contrasenaHash }, tx);
            const id = await pacienteModel.crearFichaMinima(idUsuario, tx);
            await fichaModel.guardarFicha(id, ficha, tx);
            if (acudiente) await fichaModel.guardarAcudiente(id, acudiente, tx);
            return id;
        });
        await this.#auditar(ACCIONES.CREAR, actor, idPaciente, null, ip);
        return this.obtener(idPaciente, actor);
    }

    /** PUT /pacientes/:id (HU-46): mismas validaciones del registro; completa la ficha si faltaba (R-07). */
    async actualizar(idPaciente, datos = {}, actor = {}, { ip = null } = {}) {
        const actual = await this.#exigir(idPaciente);
        if (actual.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'PACIENTE_INACTIVO', 'No se puede editar un paciente inactivo');
        }
        const { identidad, ficha, acudiente } = this.#validarRegistro(datos, { exigirAutorizacion: false });
        await usuarioService.verificarDuplicados(identidad, actual.idUsuario);

        await db.transaccion(async (tx) => {
            await gestionModel.bloquear(idPaciente, tx);
            await gestionModel.actualizarIdentidad(actual.idUsuario, identidad, tx);
            await fichaModel.guardarFicha(idPaciente, ficha, tx);
            if (acudiente) await fichaModel.guardarAcudiente(idPaciente, acudiente, tx);
        });
        await this.#auditar(ACCIONES.EDITAR, actor, idPaciente, null, ip);
        return this.obtener(idPaciente, actor);
    }

    /**
     * PATCH /pacientes/:id/estado (HU-47, R-09). Inactivar con citas pendientes futuras exige confirmar: true;
     * entonces cada cita se cancela con las reglas de la 008 (citaService.cambiarEstado). La cuenta no se inactiva.
     */
    async cambiarEstado(idPaciente, datos = {}, actor = {}, { ip = null } = {}) {
        const v = new Validador().enLista('estado', datos.estado, ESTADOS);
        if (datos.confirmar !== undefined && typeof datos.confirmar !== 'boolean') v.agregar('confirmar', 'Debe ser true o false');
        v.validar();
        const estado = mayusculas(datos.estado);
        const actual = await this.#exigir(idPaciente);
        if (actual.estado === estado) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El paciente ya está ${estado.toLowerCase()}`);
        }

        const citasCanceladas = [];
        if (estado === 'INACTIVO') {
            const pendientes = await citaService.dePaciente(idPaciente, { soloFuturas: true });
            if (pendientes.length > 0 && datos.confirmar !== true) {
                throw new ErrorNegocio(
                    409,
                    'PACIENTE_CON_CITAS_PENDIENTES',
                    `El paciente tiene ${pendientes.length} cita(s) pendiente(s) que se cancelarán; envíe confirmar: true para continuar`,
                    { citas: pendientes.map(resumenCita) }
                );
            }
            for (const cita of pendientes) {
                await citaService.cambiarEstado(cita.idCita, { estado: 'CANCELADA', motivo: MOTIVO_INACTIVACION }, actor);
                citasCanceladas.push(cita.idCita);
            }
        }

        await gestionModel.cambiarEstado(idPaciente, estado);
        const detalle = citasCanceladas.length ? `${estado}; citas canceladas: ${citasCanceladas.join(', ')}` : estado;
        await this.#auditar(ACCIONES.CAMBIAR_ESTADO, actor, idPaciente, detalle, ip);
        return { ...(await this.obtener(idPaciente, actor)), citasCanceladas };
    }

    /** DELETE /pacientes/:id (HU-48, RN-11): solo sin citas, cobros ni historia clínica; borra también su cuenta. */
    async eliminar(idPaciente, actor = {}, { ip = null } = {}) {
        const actual = await this.#exigir(idPaciente);
        const usos = await this.usos.buscar(idPaciente);
        if (usos.length > 0) {
            throw new ErrorNegocio(
                409,
                'PACIENTE_CON_REGISTROS',
                'El paciente tiene citas, cobros o historia clínica, que se conservan 15 años; puede inactivarlo',
                { usos: usos.map(({ tipo, cantidad }) => ({ tipo, cantidad })), sugerencia: 'INACTIVAR' }
            );
        }
        await db.transaccion(async (tx) => {
            await gestionModel.eliminar(idPaciente, tx);
            // Solo se borra la cuenta si es de un paciente: nunca la de un empleado.
            if (actual.nombreRol === ROL_PACIENTE) await gestionModel.eliminarCuenta(actual.idUsuario, tx);
        });
        await this.#auditar(ACCIONES.ELIMINAR, actor, idPaciente, `${actual.tipoDocumento} ${actual.numeroDocumento}`, ip);
        return { eliminado: true };
    }

    // ------------------------------------------------------------------ portal del paciente (HU-49)

    /** GET /pacientes/me: la identidad sale del token, nunca del cuerpo (RNF-PRI-03). */
    async misDatos(actor) {
        const idPaciente = await this.#idDelActor(actor);
        return this.#decorar(await gestionModel.buscarPorId(idPaciente));
    }

    /** PUT /pacientes/me (R-08): celular, dirección, ciudad, EPS y contacto de emergencia; el resto es de solo lectura. */
    async actualizarMisDatos(actor, datos = {}, { ip = null } = {}) {
        const idPaciente = await this.#idDelActor(actor);
        const actual = await gestionModel.buscarPorId(idPaciente);
        const cuerpo = datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {};

        const v = new Validador();
        const recibidos = Object.keys(cuerpo);
        for (const campo of recibidos) {
            if (!CAMPOS_PORTAL.includes(campo)) v.agregar(campo, 'No puede modificar este dato');
        }
        if (!recibidos.some((c) => CAMPOS_PORTAL.includes(c))) {
            v.agregar('datos', `Envíe al menos uno de: ${CAMPOS_PORTAL.join(', ')}`);
        }
        v.validar();

        // Antes de validar los valores: sin ficha, los datos de emergencia los completa la recepción (R-07).
        const tocaFicha = CAMPOS_PORTAL_FICHA.some((c) => c in cuerpo);
        if (tocaFicha && !actual.fichaCompleta) {
            throw new ErrorNegocio(
                409,
                'FICHA_INCOMPLETA',
                'Su ficha aún no está completa: la recepción registra su EPS y contacto de emergencia en su próxima visita'
            );
        }

        const valor = (campo) => (campo in cuerpo ? cuerpo[campo] : actual[campo]);
        const nuevo = Object.fromEntries(CAMPOS_PORTAL.map((c) => [c, valor(c)]));
        v.digitos('celular', nuevo.celular, { min: 10, max: 12 })
            .texto('direccion', nuevo.direccion, { max: 50 })
            .texto('ciudad', nuevo.ciudad, { max: 40 });
        if (tocaFicha) this.#validarEmergencia(v, nuevo);
        v.validar();
        const limpios = Object.fromEntries(Object.entries(nuevo).map(([c, val]) => [c, texto(val)]));
        if (limpios.celular !== actual.celular) {
            await usuarioService.verificarDuplicados(
                { correo: actual.correo, numeroDocumento: actual.numeroDocumento, celular: limpios.celular },
                actual.idUsuario
            );
        }

        await db.transaccion(async (tx) => {
            await gestionModel.actualizarContacto(actual.idUsuario, limpios, tx);
            if (tocaFicha) await fichaModel.actualizarContactoFicha(idPaciente, limpios, tx);
        });
        await this.#auditar(ACCIONES.EDITAR_MIS_DATOS, actor, idPaciente, recibidos.join(', '), ip);
        return this.misDatos(actor);
    }

    // ------------------------------------------------------------------ privados

    async #exigir(idPaciente) {
        const paciente = await gestionModel.buscarPorId(idPaciente);
        if (!paciente) throw new ErrorNegocio(404, 'PACIENTE_NO_EXISTE', 'Paciente no encontrado');
        return paciente;
    }

    async #idDelActor(actor) {
        const ficha = await pacienteModel.buscarPorUsuario(actor?.idUsuario);
        if (!ficha) throw sinPermiso('Solo un paciente usa este portal');
        return ficha.idPaciente;
    }

    /** Objeto Paciente del contrato: agrega edad y menorDeEdad; oculta el rol interno. */
    #decorar(paciente) {
        const { nombreRol, ...resto } = paciente;
        const edad = paciente.fechaNacimiento ? edadEn(paciente.fechaNacimiento, this.hoy()) : null;
        return { ...resto, edad, menorDeEdad: edad === null ? null : edad < MAYORIA_DE_EDAD };
    }

    #validarEmergencia(v, d) {
        return v
            .texto('eps', d.eps, { min: 2, max: 60 })
            .texto('contactoEmergencia', d.contactoEmergencia, { min: 3, max: 80 })
            .digitos('telefonoEmergencia', d.telefonoEmergencia, { min: 7, max: 13 });
    }

    /**
     * Validaciones de HU-42 (registro y edición). Reutiliza las de USUARIO (002) para la identidad, porque ahí vive
     * (R-03), y agrega las de la ficha y el acudiente. Devuelve los datos limpios por tabla.
     */
    #validarRegistro(datos, { exigirAutorizacion }) {
        const d = datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {};
        const entrada = { ...d, numeroDocumento: normalizarDocumento(d.tipoDocumento, d.numeroDocumento) };

        const v = usuarioService.validarDatosPersonales(new Validador(), entrada);
        if (mayusculas(d.tipoDocumento) === 'RC') v.agregar('tipoDocumento', MENSAJE_RC);
        v.fecha('fechaNacimiento', d.fechaNacimiento, { pasada: true })
            .enLista('sexo', d.sexo, SEXOS, { obligatorio: false });
        this.#validarEmergencia(v, d);
        if (exigirAutorizacion && d.autorizaDatosSensibles !== true) {
            v.agregar('autorizaDatosSensibles', 'Debe autorizar el tratamiento de los datos sensibles (Ley 1581 de 2012)');
        }

        let menor = false;
        if (!v.errores.fechaNacimiento) {
            const edad = edadEn(texto(d.fechaNacimiento), this.hoy());
            if (edad > EDAD_MAXIMA) v.agregar('fechaNacimiento', `Revise la fecha: más de ${EDAD_MAXIMA} años`);
            menor = edad < MAYORIA_DE_EDAD;
        }
        const a = d.acudiente;
        const hayAcudiente = a && typeof a === 'object' && !Array.isArray(a);
        if (menor && !hayAcudiente) {
            v.agregar('acudiente', 'Obligatorio para menores de 18 años: nombre, documento y parentesco del acudiente');
        } else if (menor) {
            v.texto('acudiente.nombre', a.nombre, { min: 3, max: 80 })
                .enLista('acudiente.tipoDocumento', a.tipoDocumento, TIPOS_DOCUMENTO_ACUDIENTE)
                .documento('acudiente.numeroDocumento', normalizarDocumento(a.tipoDocumento, a.numeroDocumento))
                .texto('acudiente.parentesco', a.parentesco, { min: 3, max: 30 })
                .digitos('acudiente.celular', a.celular, { obligatorio: false, min: 10, max: 13 });
        }
        v.validar();

        return {
            identidad: usuarioService.normalizar(entrada),
            ficha: {
                fechaNacimiento: texto(d.fechaNacimiento),
                sexo: mayusculas(d.sexo) || null,
                eps: texto(d.eps),
                contactoEmergencia: texto(d.contactoEmergencia),
                telefonoEmergencia: texto(d.telefonoEmergencia),
            },
            // Solo los menores guardan acudiente; el de un adulto se conserva como histórico (R-06).
            acudiente: menor
                ? {
                    nombre: texto(a.nombre),
                    tipoDocumento: mayusculas(a.tipoDocumento),
                    numeroDocumento: mayusculas(normalizarDocumento(a.tipoDocumento, a.numeroDocumento)),
                    parentesco: texto(a.parentesco),
                    celular: textoONulo(a.celular),
                }
                : null,
        };
    }

    async #auditar(accion, actor, idPaciente, detalle, ip) {
        await auditoria.registrar({
            accion, idUsuario: actor?.idUsuario ?? null, correo: actor?.correo ?? null, entidad: 'PACIENTE', idEntidad: idPaciente, detalle, ip,
        });
    }
}

module.exports = new PacienteService();
module.exports.TIPOS_USO = TIPOS_USO;
module.exports.ACCIONES = ACCIONES;
module.exports.edadEn = edadEn;
module.exports.normalizarDocumento = normalizarDocumento;
