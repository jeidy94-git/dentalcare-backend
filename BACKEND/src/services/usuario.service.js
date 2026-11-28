/**
 * Servicio de Usuarios (spec 002-gestion-usuarios · HU-11 a HU-18).
 * Reglas de negocio; el SQL está en models/usuario.model.js y models/rol.model.js.
 *
 * Reglas:
 *  RN-04 Correo, número de documento y celular son únicos; todo usuario tiene un rol.
 *  RN-05 Solo se elimina un usuario inactivo sin acciones pendientes; un inactivo no se edita.
 *  RN-26 Cambiar el rol de un usuario, o crear/editar/inactivar/eliminar una cuenta ADMINISTRADOR,
 *        exige además el permiso roles.editar (403).
 *  RN-27 Siempre queda al menos un administrador activo (409).
 *
 * Las operaciones que dependen del actor reciben `actor` = req.usuario (con su Set de permisos).
 * La contraseña solo entra (bcrypt, costo 10) y nunca sale (RNF-SEG-02).
 */

const bcrypt = require('bcryptjs');
const db = require('../config/database');
const usuarioModel = require('../models/usuario.model');
const rolModel = require('../models/rol.model');
const pendientes = require('./pendientes.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar } = require('../utils/validacion');

const ROL_ADMINISTRADOR = 'ADMINISTRADOR';
const PERMISO_ADMINISTRACION = 'roles.editar';
const ESTADOS = ['ACTIVO', 'INACTIVO'];
const TIPOS_DOCUMENTO = ['CC', 'CE', 'TI', 'PAS'];
const COSTO_BCRYPT = 10;

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const mayusculas = (v) => texto(v).toUpperCase();
const ETIQUETAS_DUPLICADO = { correo: 'correo', numeroDocumento: 'número de documento', celular: 'celular' };

class UsuarioService {
    // ------------------------------------------------------------------ consultas

    /** Lista paginada y búsqueda (HU-12, HU-13 · FR-003, FR-004). filtros: { q, rol, estado, page, limit } */
    async listar(filtros = {}) {
        const validador = new Validador().enLista('estado', filtros.estado, ESTADOS, { obligatorio: false });
        const hayRol = texto(filtros.rol) !== '';
        if (hayRol) validador.idPositivo('rol', filtros.rol);
        validador.validar();

        const { page, limit, offset } = paginar(filtros);
        const criterios = {
            q: texto(filtros.q) || undefined,
            estado: mayusculas(filtros.estado) || undefined,
            rol: hayRol ? Number(filtros.rol) : undefined,
        };
        const [data, total] = await Promise.all([
            usuarioModel.listar({ ...criterios, limit, offset }),
            usuarioModel.contar(criterios),
        ]);
        return { data, meta: { page, limit, total } };
    }

    /** Usuario por id o 404 (HU-14 esc. 2). */
    async obtenerPorId(idUsuario) {
        const usuario = await usuarioModel.buscarPorId(idUsuario);
        if (!usuario) {
            throw new ErrorNegocio(404, 'USUARIO_NO_EXISTE', 'Usuario no encontrado');
        }
        return usuario;
    }

    /** Mi perfil (HU-18 esc. 1 · FR-011). */
    async obtenerPerfil(actor) {
        return this.obtenerPorId(actor.idUsuario);
    }

    // ------------------------------------------------------------------ escritura

    /** Registra un usuario ACTIVO (HU-11 · FR-001, FR-002, RN-04, RN-26). */
    async crear(datos = {}, actor) {
        const validador = this.validarDatosPersonales(new Validador(), datos)
            .entero('idRol', datos.idRol, { min: 1 })
            .contrasena('contrasena', datos.contrasena);
        validador.validar();

        const limpios = { ...this.normalizar(datos), idRol: Number(datos.idRol) };
        const rol = await this.#rolAsignable(limpios.idRol);
        if (this.esAdministrador(rol.nombreRol)) {
            this.exigirPermisoAdministracion(actor, 'crear una cuenta de administrador');
        }
        await this.verificarDuplicados(limpios);

        const contrasenaHash = await bcrypt.hash(String(datos.contrasena), COSTO_BCRYPT);
        const idUsuario = await usuarioModel.crear({ ...limpios, contrasenaHash });
        return this.obtenerPorId(idUsuario);
    }

    /**
     * Edita datos personales y rol con bloqueo optimista (HU-15 · FR-006, FR-007, RN-04, RN-05, RN-26, RN-27).
     * `updatedAt` debe ser la versión leída al abrir el formulario.
     */
    async actualizar(idUsuario, datos = {}, actor) {
        this.validarDatosPersonales(new Validador(), datos)
            .entero('idRol', datos.idRol, { min: 1 })
            .fechaHoraIso('updatedAt', datos.updatedAt)
            .validar();

        const actual = await this.obtenerPorId(idUsuario);
        this.#exigirActivo(actual);

        const limpios = { ...this.normalizar(datos), idRol: Number(datos.idRol) };
        const cambiaRol = limpios.idRol !== actual.idRol;
        const rolNuevo = cambiaRol ? await this.#rolAsignable(limpios.idRol) : { nombreRol: actual.nombreRol };

        if (cambiaRol) {
            this.exigirPermisoAdministracion(actor, 'cambiar el rol de un usuario');
        } else if (this.esAdministrador(actual.nombreRol)) {
            this.exigirPermisoAdministracion(actor, 'editar una cuenta de administrador');
        }
        await this.verificarDuplicados(limpios, idUsuario);

        const pierdeAdministracion = this.esAdministrador(actual.nombreRol) && !this.esAdministrador(rolNuevo.nombreRol);
        await this.#guardarConVersion(idUsuario, limpios, datos.updatedAt, pierdeAdministracion);
        return this.obtenerPorId(idUsuario);
    }

    /** Actualiza mis datos personales; rol y estado no se tocan (HU-18 esc. 2-3 · FR-011). */
    async actualizarPerfil(actor, datos = {}) {
        this.validarDatosPersonales(new Validador(), datos).fechaHoraIso('updatedAt', datos.updatedAt).validar();

        const actual = await this.obtenerPorId(actor.idUsuario);
        this.#exigirActivo(actual);
        const limpios = { ...this.normalizar(datos), idRol: actual.idRol };
        await this.verificarDuplicados(limpios, actual.idUsuario);
        await this.#guardarConVersion(actual.idUsuario, limpios, datos.updatedAt, false);
        return this.obtenerPorId(actual.idUsuario);
    }

    /**
     * Activa o inactiva un usuario (HU-16 · FR-008, RN-03, RN-26, RN-27).
     * Un usuario inactivo pierde el acceso en su siguiente petición (FR-009, vía `autenticar`).
     */
    async cambiarEstado(idUsuario, datos = {}, actor) {
        new Validador().enLista('estado', datos.estado, ESTADOS).validar();
        const estado = mayusculas(datos.estado);

        const actual = await this.obtenerPorId(idUsuario);
        if (actual.estado === estado) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El usuario ya está ${estado.toLowerCase()}`);
        }
        const esAdmin = this.esAdministrador(actual.nombreRol);
        if (esAdmin) this.exigirPermisoAdministracion(actor, 'cambiar el estado de una cuenta de administrador');

        if (estado === 'ACTIVO') {
            const rol = await rolModel.buscarPorId(actual.idRol);
            if (!rol || rol.estado !== 'ACTIVO') {
                throw new ErrorNegocio(409, 'ROL_INACTIVO', 'No se puede activar el usuario porque su rol está inactivo');
            }
        } else {
            await this.#verificarSinCitasFuturas(idUsuario);
        }

        await db.transaccion(async (tx) => {
            if (estado === 'INACTIVO' && esAdmin) await this.verificarNoEsUltimoAdministrador(idUsuario, tx);
            await usuarioModel.cambiarEstado(idUsuario, estado, tx);
        });
        return this.obtenerPorId(idUsuario);
    }

    /** Elimina un usuario inactivo sin acciones pendientes (HU-17 · FR-010, RN-05, RN-26). */
    async eliminar(idUsuario, actor) {
        const actual = await this.obtenerPorId(idUsuario);
        if (this.esAdministrador(actual.nombreRol)) {
            this.exigirPermisoAdministracion(actor, 'eliminar una cuenta de administrador');
        }
        if (actual.estado === 'ACTIVO') {
            throw new ErrorNegocio(409, 'USUARIO_ACTIVO', 'Solo se pueden eliminar usuarios inactivos; inactívelo primero');
        }
        const lista = await pendientes.buscar(idUsuario);
        if (lista.length > 0) {
            const resumen = lista.map((p) => `${p.cantidad} ${p.tipo.replace('_', ' ')}`).join(', ');
            throw new ErrorNegocio(409, 'USUARIO_CON_PENDIENTES', `El usuario tiene acciones pendientes: ${resumen}`, {
                pendientes: lista,
            });
        }
        await usuarioModel.eliminar(idUsuario);
        return { eliminado: true };
    }

    // ------------------------------------------------------------------ reglas transversales

    esAdministrador(nombreRol) {
        return nombreRol === ROL_ADMINISTRADOR;
    }

    /** RN-26: sin roles.editar -> 403 SIN_PERMISO con el motivo. */
    exigirPermisoAdministracion(actor, motivo) {
        if (!actor || !(actor.permisos instanceof Set) || !actor.permisos.has(PERMISO_ADMINISTRACION)) {
            throw new ErrorNegocio(403, 'SIN_PERMISO', `No tiene permiso para ${motivo}`, {
                requeridos: [PERMISO_ADMINISTRACION],
                motivo,
            });
        }
    }

    /**
     * RN-27: dentro de una transacción, bloquea a los administradores activos (FOR UPDATE) y falla si
     * `idUsuario` es el único. Llamar antes de inactivar a un administrador o quitarle ese rol.
     */
    async verificarNoEsUltimoAdministrador(idUsuario, tx) {
        const activos = await usuarioModel.bloquearAdministradoresActivos(tx);
        if (activos.includes(idUsuario) && activos.length <= 1) {
            throw new ErrorNegocio(
                409,
                'ULTIMO_ADMINISTRADOR',
                'Debe quedar al menos un administrador activo; asigne otro antes de continuar'
            );
        }
    }

    // ------------------------------------------------------------------ privados

    // ------------------------------------------------------------------ validaciones reutilizables
    // Públicas para que auth.service (spec 003, registro de pacientes) aplique exactamente las mismas reglas.

    /** Validaciones de HU-11 comunes a registro, edición, perfil y registro en línea. */
    validarDatosPersonales(validador, d) {
        return validador
            .texto('nombre', d.nombre, { max: 20 })
            .texto('apellido', d.apellido, { max: 40 })
            .email('correo', d.correo, { max: 40 })
            .enLista('tipoDocumento', d.tipoDocumento, TIPOS_DOCUMENTO)
            .documento('numeroDocumento', d.numeroDocumento)
            .digitos('celular', d.celular, { min: 10, max: 12 })
            .texto('direccion', d.direccion, { max: 50 })
            .texto('ciudad', d.ciudad, { max: 40 });
    }

    normalizar(d) {
        return {
            nombre: texto(d.nombre),
            apellido: texto(d.apellido),
            correo: texto(d.correo).toLowerCase(),
            tipoDocumento: mayusculas(d.tipoDocumento),
            numeroDocumento: mayusculas(d.numeroDocumento),
            celular: texto(d.celular),
            direccion: texto(d.direccion),
            ciudad: texto(d.ciudad),
        };
    }

    /** El rol debe existir y estar ACTIVO (HU-11: «id_rol (activo)»). */
    async #rolAsignable(idRol) {
        const rol = await rolModel.buscarPorId(idRol);
        if (!rol || rol.estado !== 'ACTIVO') {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', {
                idRol: rol ? 'El rol está inactivo' : 'El rol no existe',
            });
        }
        return rol;
    }

    /** RN-04: 409 indicando cuál o cuáles campos ya están registrados (HU-11 esc. 2). */
    async verificarDuplicados(limpios, excluirId = 0) {
        const repetidos = await usuarioModel.buscarDuplicados(
            { correo: limpios.correo, numeroDocumento: limpios.numeroDocumento, celular: limpios.celular },
            excluirId
        );
        const campos = Object.keys(ETIQUETAS_DUPLICADO).filter((campo) => repetidos[campo]);
        if (campos.length > 0) {
            const detalles = Object.fromEntries(campos.map((c) => [c, 'Ya está registrado']));
            const lista = campos.map((c) => ETIQUETAS_DUPLICADO[c]).join(', ');
            throw new ErrorNegocio(409, 'DUPLICADO', `Ya existe un usuario con ese ${lista}`, detalles);
        }
    }

    /** RN-05 / FR-007: un usuario inactivo no se edita. */
    #exigirActivo(usuario) {
        if (usuario.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'USUARIO_INACTIVO', 'No se puede editar un usuario inactivo');
        }
    }

    /** HU-16 esc. 3: con citas futuras hay que reasignarlas antes de inactivar (verificador de la spec 008). */
    async #verificarSinCitasFuturas(idUsuario) {
        const citas = (await pendientes.buscar(idUsuario)).find((p) => p.tipo === pendientes.TIPOS.CITAS_FUTURAS);
        if (citas) {
            throw new ErrorNegocio(
                409,
                'CITAS_POR_REASIGNAR',
                `El usuario tiene ${citas.cantidad} cita(s) futura(s); reasígnelas o cancélelas antes de inactivarlo`,
                { citas: citas.detalle }
            );
        }
    }

    /** Guarda con bloqueo optimista; si pierde el rol ADMINISTRADOR, verifica RN-27 en la misma transacción. */
    async #guardarConVersion(idUsuario, limpios, updatedAt, pierdeAdministracion) {
        await db.transaccion(async (tx) => {
            if (pierdeAdministracion) await this.verificarNoEsUltimoAdministrador(idUsuario, tx);
            const filas = await usuarioModel.actualizarConVersion(idUsuario, limpios, new Date(updatedAt), tx);
            if (filas === 0) {
                throw new ErrorNegocio(
                    409,
                    'DATOS_DESACTUALIZADOS',
                    'El usuario fue modificado por otra persona; recargue los datos antes de guardar'
                );
            }
        });
    }
}

module.exports = new UsuarioService();
module.exports.ROL_ADMINISTRADOR = ROL_ADMINISTRADOR;
module.exports.TIPOS_DOCUMENTO = TIPOS_DOCUMENTO;
