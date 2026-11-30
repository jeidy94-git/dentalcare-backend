/**
 * Servicio de Especialistas (spec 004-especialistas · HU-24 a HU-31).
 * Reglas:
 *  RN-07 Documento y correo únicos; un especialista inactivo no recibe citas; solo se elimina un
 *        especialista inactivo sin citas ni anotaciones clínicas.
 *
 * Datos personales en USUARIO (spec 002): se validan y normalizan con las MISMAS reglas públicas de
 * usuario.service (validarDatosPersonales, normalizar, verificarDuplicados) y se escriben con usuario.model,
 * en la misma transacción que ESPECIALISTA. La contraseña solo entra (bcrypt, costo 10) y nunca sale.
 *
 * Integración (research R-01, R-04):
 *  - Configura el puerto `especialistas` de la spec 008 con su implementación (contrato §2).
 *  - usos.registrar(tipo, fn): la spec 009 registra 'historias_clinicas' para bloquear HU-30 esc. 2;
 *    la 005 registra 'asistencias'.
 *  - Registra en pendientes (spec 002) el verificador 'especialista': un usuario con ficha de especialista
 *    se elimina desde este módulo (antes la FK respondía 500).
 */

const bcrypt = require('bcryptjs');
const db = require('../config/database');
const especialistaModel = require('../models/especialista.model');
const usuarioModel = require('../models/usuario.model');
const rolModel = require('../models/rol.model');
const usuarioService = require('./usuario.service');
const citaService = require('./cita.service');
const pendientes = require('./pendientes.service');
const { configurar } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');
const { ahoraBogota, sumarDias } = require('../utils/fechas');
const { crearRegistro } = require('../utils/registro-verificadores');

const ROL_ESPECIALISTA = 'ESPECIALISTA';
const ESTADOS = ['ACTIVO', 'INACTIVO'];
const TIPOS = ['ODONTOLOGO', 'ESPECIALISTA', 'HIGIENISTA', 'AUXILIAR'];
const TIPOS_CON_REGISTRO = ['ODONTOLOGO', 'ESPECIALISTA']; // HU-24: el higienista y el auxiliar no lo requieren
const TIPOS_DOCUMENTO = ['CC', 'CE']; //                     HU-24: tipo_documento (CC, CE)
const EDAD_MINIMA = 18;
const DIAS_CONTRATO_FUTURO = 30; //                          HU-24 esc. 3
const COLOR_POR_DEFECTO = '#0F766E'; //                      docs/branding (color primario)
const MAX_PROXIMAS_CITAS = 10;
const COSTO_BCRYPT = 10;
const TIPO_PENDIENTE = 'especialista';

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const mayusculas = (v) => texto(v).toUpperCase();

/** Edad cumplida en `hoy` ('YYYY-MM-DD') de alguien nacido en `fecha`. */
function edadEn(fecha, hoy) {
    const [a, m, d] = fecha.split('-').map(Number);
    const [ah, mh, dh] = hoy.split('-').map(Number);
    return ah - a - (mh < m || (mh === m && dh < d) ? 1 : 0);
}

/** Lo que devuelve la API: sin el estado interno del usuario. */
function publico(especialista) {
    if (!especialista) return especialista;
    const { estadoUsuario, ...resto } = especialista;
    return resto;
}

class EspecialistaService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
        /** Verificadores de uso que bloquean la eliminación (HU-30): 009 'historias_clinicas', 005 'asistencias'. */
        this.usos = crearRegistro('usos de especialista');

        configurar('especialistas', {
            obtener: (id) => this.#paraPuerto(especialistaModel.buscarPorId(id)),
            idPorUsuario: async (idUsuario) => (await especialistaModel.buscarPorUsuario(idUsuario))?.idEspecialista ?? null,
            listarActivos: async () =>
                (await especialistaModel.listar({ estado: 'ACTIVO', limit: 1000, offset: 0 })).map((e) => this.#aPuerto(e)),
        });

        pendientes.registrarVerificador(TIPO_PENDIENTE, async (idUsuario) => {
            const e = await especialistaModel.buscarPorUsuario(idUsuario);
            return e ? [{ idEspecialista: e.idEspecialista, accion: 'Elimínelo desde el módulo de especialistas' }] : [];
        });
    }

    // ------------------------------------------------------------------ consultas

    /** Lista paginada y búsqueda (HU-25, HU-26 · FR-003, FR-004). filtros: { q, estado, tipo, page, limit } */
    async listar(filtros = {}) {
        new Validador()
            .enLista('estado', filtros.estado, ESTADOS, { obligatorio: false })
            .enLista('tipo', filtros.tipo, TIPOS, { obligatorio: false })
            .validar();
        const { page, limit, offset } = paginar(filtros);
        const criterios = {
            q: texto(filtros.q) || undefined,
            estado: mayusculas(filtros.estado) || undefined,
            tipo: mayusculas(filtros.tipo) || undefined,
        };
        const [data, total] = await Promise.all([
            especialistaModel.listar({ ...criterios, limit, offset }),
            especialistaModel.contar(criterios),
        ]);
        return { data: data.map((e) => ({ ...publico(e), acciones: this.#acciones(e) })), meta: { page, limit, total } };
    }

    /** Especialista por id o 404 (sin horario ni citas). */
    async obtenerPorId(idEspecialista) {
        const especialista = await especialistaModel.buscarPorId(idEspecialista);
        if (!especialista) throw new ErrorNegocio(404, 'ESPECIALISTA_NO_EXISTE', 'Especialista no encontrado');
        return especialista;
    }

    /** Detalle con horario semanal y próximas citas (HU-27 · FR-005). */
    async detalle(idEspecialista) {
        const especialista = await this.obtenerPorId(idEspecialista);
        const [horario, citas] = await Promise.all([
            especialistaModel.horarioSemanal(idEspecialista),
            citaService.pendientesFuturasDeEspecialista(idEspecialista),
        ]);
        return {
            ...publico(especialista),
            acciones: this.#acciones(especialista),
            horario,
            proximasCitas: citas.slice(0, MAX_PROXIMAS_CITAS),
        };
    }

    /** Mi información (HU-31 · FR-010): solo para un usuario con ficha de especialista. */
    async miInformacion(actor) {
        const propio = await especialistaModel.buscarPorUsuario(actor.idUsuario);
        if (!propio) throw new ErrorNegocio(403, 'SIN_PERMISO', 'Solo un especialista consulta su propia información');
        const { proximasCitas, acciones, ...resto } = await this.detalle(propio.idEspecialista);
        return resto;
    }

    // ------------------------------------------------------------------ escritura

    /** Registra el especialista ACTIVO y su usuario con rol Especialista (HU-24 · FR-001, FR-002, RN-07). */
    async crear(datos = {}) {
        this.#validar(new Validador(), datos).contrasena('contrasena', datos.contrasena).validar();
        const { personales, profesionales } = this.#normalizar(datos);
        const idRol = await this.#rolEspecialista();
        await usuarioService.verificarDuplicados(personales);

        const contrasenaHash = await bcrypt.hash(String(datos.contrasena), COSTO_BCRYPT);
        const idEspecialista = await db.transaccion(async (tx) => {
            const idUsuario = await usuarioModel.crear({ ...personales, idRol, contrasenaHash }, tx);
            return especialistaModel.crear({ ...profesionales, idUsuario }, tx);
        });
        return this.detalle(idEspecialista);
    }

    /**
     * Edita datos personales y profesionales con bloqueo optimista sobre ESPECIALISTA (HU-28 · FR-006).
     * `updatedAt` = versión del especialista leída al abrir el formulario.
     */
    async actualizar(idEspecialista, datos = {}) {
        this.#validar(new Validador(), datos).fechaHoraIso('updatedAt', datos.updatedAt).validar();
        const actual = await this.obtenerPorId(idEspecialista);
        if (actual.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ESPECIALISTA_INACTIVO', 'No se puede editar un especialista inactivo; actívelo primero');
        }
        const { personales, profesionales } = this.#normalizar(datos);
        await usuarioService.verificarDuplicados(personales, actual.idUsuario);

        await db.transaccion(async (tx) => {
            const filas = await especialistaModel.actualizarConVersion(idEspecialista, profesionales, new Date(datos.updatedAt), tx);
            if (filas === 0) {
                throw new ErrorNegocio(
                    409,
                    'DATOS_DESACTUALIZADOS',
                    'El especialista fue modificado por otra persona; recargue los datos antes de guardar'
                );
            }
            const usuario = await usuarioModel.buscarPorId(actual.idUsuario, tx);
            await usuarioModel.actualizarConVersion(actual.idUsuario, { ...personales, idRol: usuario.idRol }, new Date(usuario.updatedAt), tx);
        });
        return this.detalle(idEspecialista);
    }

    /**
     * Activa o inactiva el especialista y su usuario (HU-29 · FR-007, FR-008, RN-07).
     * Con citas pendientes futuras no se inactiva: se listan para reasignarlas o cancelarlas (409).
     */
    async cambiarEstado(idEspecialista, datos = {}) {
        new Validador().enLista('estado', datos.estado, ESTADOS).validar();
        const estado = mayusculas(datos.estado);
        const actual = await this.obtenerPorId(idEspecialista);
        if (actual.estado === estado) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El especialista ya está ${estado.toLowerCase()}`);
        }
        if (estado === 'ACTIVO') await this.#exigirRolActivo();

        await db.transaccion(async (tx) => {
            await especialistaModel.bloquear(idEspecialista, tx);
            if (estado === 'INACTIVO') await this.#exigirSinCitasPendientes(idEspecialista);
            await especialistaModel.cambiarEstado(idEspecialista, estado, tx);
            await usuarioModel.cambiarEstado(actual.idUsuario, estado, tx);
        });
        return this.detalle(idEspecialista);
    }

    /** Elimina un especialista inactivo sin citas ni anotaciones clínicas, con su usuario (HU-30 · FR-009, RN-07). */
    async eliminar(idEspecialista) {
        const actual = await this.obtenerPorId(idEspecialista);
        if (actual.estado === 'ACTIVO') {
            throw new ErrorNegocio(409, 'ESPECIALISTA_ACTIVO', 'Solo se eliminan especialistas inactivos; inactívelo primero', {
                sugerencia: 'inactivar',
            });
        }
        const citas = await especialistaModel.contarCitas(idEspecialista);
        if (citas > 0) {
            throw new ErrorNegocio(409, 'ESPECIALISTA_CON_CITAS', `El especialista tiene ${citas} cita(s) registrada(s): se conserva para el historial`, {
                citas,
            });
        }
        const usos = await this.usos.buscar(idEspecialista);
        if (usos.length > 0) {
            throw new ErrorNegocio(409, 'ESPECIALISTA_EN_USO', 'El especialista tiene registros clínicos o de asistencia: se conserva para el historial', {
                usos,
            });
        }
        await db.transaccion(async (tx) => {
            await especialistaModel.eliminar(idEspecialista, tx);
            await usuarioModel.eliminar(actual.idUsuario, tx);
        });
        return { eliminado: true };
    }

    // ------------------------------------------------------------------ privados

    /** Validaciones de HU-24 comunes a crear y editar (la contraseña solo al crear). */
    #validar(validador, d) {
        const hoy = ahoraBogota(this.ahora()).fecha;
        usuarioService.validarDatosPersonales(validador, d)
            .enLista('tipoDocumento', d.tipoDocumento, TIPOS_DOCUMENTO)
            .fecha('fechaNacimiento', d.fechaNacimiento, { pasada: true })
            .fecha('fechaContrato', d.fechaContrato)
            .enLista('tipo', d.tipo, TIPOS)
            .texto('especialidad', d.especialidad, { max: 60 })
            .texto('colorAgenda', d.colorAgenda, { obligatorio: false, max: 7 });

        const e = validador.errores;
        if (!e.fechaNacimiento && edadEn(texto(d.fechaNacimiento), hoy) < EDAD_MINIMA) {
            validador.agregar('fechaNacimiento', `Debe ser mayor de ${EDAD_MINIMA} años`);
        }
        if (!e.fechaContrato && texto(d.fechaContrato) > sumarDias(hoy, DIAS_CONTRATO_FUTURO)) {
            validador.agregar('fechaContrato', `No puede ser posterior a ${DIAS_CONTRATO_FUTURO} días desde hoy`);
        }
        if (!e.colorAgenda && texto(d.colorAgenda) && !/^#[0-9A-Fa-f]{6}$/.test(texto(d.colorAgenda))) {
            validador.agregar('colorAgenda', 'Use un color hexadecimal #RRGGBB');
        }
        const requiereRegistro = TIPOS_CON_REGISTRO.includes(mayusculas(d.tipo));
        validador.texto('registroProfesional', d.registroProfesional, { obligatorio: requiereRegistro, max: 20 });
        return validador;
    }

    #normalizar(d) {
        return {
            personales: usuarioService.normalizar(d),
            profesionales: {
                tipo: mayusculas(d.tipo),
                especialidad: texto(d.especialidad),
                registroProfesional: limpio(d.registroProfesional),
                fechaNacimiento: texto(d.fechaNacimiento),
                fechaContrato: texto(d.fechaContrato),
                colorAgenda: (limpio(d.colorAgenda) || COLOR_POR_DEFECTO).toUpperCase(),
            },
        };
    }

    async #rolEspecialista() {
        const rol = await rolModel.buscarPorNombre(ROL_ESPECIALISTA);
        if (!rol || rol.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ROL_INACTIVO', 'El rol Especialista no existe o está inactivo');
        }
        return rol.idRol;
    }

    async #exigirRolActivo() {
        await this.#rolEspecialista();
    }

    /** HU-29 esc. 2 / FR-008: lista las citas pendientes futuras para reasignarlas o cancelarlas. */
    async #exigirSinCitasPendientes(idEspecialista) {
        const citas = await citaService.pendientesFuturasDeEspecialista(idEspecialista);
        if (citas.length > 0) {
            throw new ErrorNegocio(
                409,
                'CITAS_POR_REASIGNAR',
                `El especialista tiene ${citas.length} cita(s) pendiente(s); reasígnelas o cancélelas antes de inactivarlo`,
                { citas: citas.map((c) => ({ idCita: c.idCita, fecha: c.fecha, horaInicio: c.horaInicio, paciente: c.paciente })) }
            );
        }
    }

    /** FR-003: un inactivo solo se ve, se activa o se elimina. */
    #acciones(e) {
        return e.estado === 'ACTIVO' ? ['ver', 'editar', 'cambiar_estado'] : ['ver', 'cambiar_estado', 'eliminar'];
    }

    /** Forma exacta del contrato del puerto (008 §2), igual que la implementación por defecto. */
    #aPuerto(e) {
        return { idEspecialista: e.idEspecialista, idUsuario: e.idUsuario, nombre: e.nombre, apellido: e.apellido, estado: e.estado };
    }

    async #paraPuerto(promesa) {
        const e = await promesa;
        return e ? this.#aPuerto(e) : null;
    }
}

module.exports = new EspecialistaService();
module.exports.TIPOS = TIPOS;
module.exports.TIPO_PENDIENTE = TIPO_PENDIENTE;
