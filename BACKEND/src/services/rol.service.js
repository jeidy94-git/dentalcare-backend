/**
 * Servicio de Roles (spec 001-roles-permisos · HU-01 a HU-10).
 * Contiene las reglas de negocio; el SQL está en models/rol.model.js y models/permiso.model.js.
 *
 * Reglas:
 *  RN-01 Los roles base (ADMINISTRADOR, RECEPCIONISTA, ESPECIALISTA, PACIENTE) no se eliminan ni se inactivan.
 *  RN-02 Todo rol tiene al menos un permiso y su nombre es único.
 *  RN-03 Al inactivar un rol se inactivan sus usuarios; no se elimina un rol con usuarios.
 *  RN-04 El rol ADMINISTRADOR conserva siempre los permisos roles.*.
 *
 * Los nombres de rol se guardan en MAYÚSCULAS y sin espacios a los lados (como los roles base).
 */

const db = require('../config/database');
const rolModel = require('../models/rol.model');
const permisoModel = require('../models/permiso.model');
const { agruparPorModulo } = require('./permiso.service');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');

const ROLES_BASE = ['ADMINISTRADOR', 'RECEPCIONISTA', 'ESPECIALISTA', 'PACIENTE'];
const ESTADOS = ['ACTIVO', 'INACTIVO'];
const ROL_PROTEGIDO = 'ADMINISTRADOR';
const PERMISOS_PROTEGIDOS = ['roles.ver', 'roles.crear', 'roles.editar', 'roles.cambiar_estado', 'roles.eliminar'];

const normalizarNombre = (nombre) => String(nombre).trim().toUpperCase();
const mayusculas = (valor) => (valor === undefined || valor === null ? valor : String(valor).trim().toUpperCase());

class RolService {
    // ------------------------------------------------------------------ consultas

    /**
     * Lista paginada y búsqueda de roles (HU-03, HU-05 · FR-006, FR-008).
     * filtros: { q, estado, page, limit }; limit por defecto 10 y máximo 100.
     */
    async listar(filtros = {}) {
        new Validador().enLista('estado', filtros.estado, ESTADOS, { obligatorio: false }).validar();
        const { page, limit, offset } = paginar(filtros);
        const textoQ = filtros.q === undefined || filtros.q === null ? '' : String(filtros.q).trim();
        const criterios = { q: textoQ || undefined, estado: mayusculas(filtros.estado) || undefined };

        const [data, total] = await Promise.all([
            rolModel.listar({ ...criterios, limit, offset }),
            rolModel.contar(criterios),
        ]);
        return { data, meta: { page, limit, total } };
    }

    /** Rol por id o 404 «Rol no encontrado» (HU-04 esc. 2). */
    async obtenerPorId(idRol) {
        const rol = await rolModel.buscarPorId(idRol);
        if (!rol) {
            throw new ErrorNegocio(404, 'ROL_NO_EXISTE', 'Rol no encontrado');
        }
        return rol;
    }

    /** Detalle: datos del rol, usuarios asociados y permisos agrupados por módulo (FR-007, HU-02 esc. 1). */
    async obtenerDetalle(idRol) {
        const rol = await this.obtenerPorId(idRol);
        const [usuarios, permisos] = await Promise.all([
            rolModel.listarUsuarios(idRol),
            permisoModel.listarPorRol(idRol),
        ]);
        return {
            ...rol,
            usuarios,
            totalUsuariosActivos: usuarios.filter((u) => u.estado === 'ACTIVO').length,
            modulos: agruparPorModulo(permisos),
        };
    }

    /** Permisos del rol agrupados por módulo (FR-018). */
    async listarPermisos(idRol) {
        await this.obtenerPorId(idRol);
        return agruparPorModulo(await permisoModel.listarPorRol(idRol));
    }

    /** Id de un rol base por su nombre (lo usan usuarios, especialistas y el registro de pacientes). */
    async idPorNombre(nombreRol) {
        const idRol = await rolModel.idPorNombre(nombreRol);
        if (!idRol) {
            throw new ErrorNegocio(500, 'ROL_BASE_FALTANTE', `No existe el rol ${nombreRol} en la base de datos`);
        }
        return idRol;
    }

    // ------------------------------------------------------------------ escritura

    /** Registra un rol con sus permisos (HU-01 · FR-001, FR-002, FR-015). */
    async crear(datos = {}) {
        const validador = new Validador()
            .texto('nombreRol', datos.nombreRol, { min: 3, max: 40 })
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 120 })
            .enLista('estado', datos.estado, ESTADOS, { obligatorio: false });
        const idsPermiso = this.#leerPermisos(validador, datos.permisos);
        validador.validar();

        const nombreRol = normalizarNombre(datos.nombreRol);
        await this.#verificarNombreUnico(nombreRol);
        await this.#verificarPermisosExisten(idsPermiso);

        const idRol = await db.transaccion(async (tx) => {
            const id = await rolModel.crear(
                { nombreRol, descripcion: limpio(datos.descripcion), estado: mayusculas(datos.estado) || 'ACTIVO' },
                tx
            );
            await permisoModel.reemplazarDeRol(id, idsPermiso, tx);
            return id;
        });
        return this.obtenerDetalle(idRol);
    }

    /**
     * Edita nombre, descripción y (opcional) la lista completa de permisos (HU-02 · FR-003..FR-005).
     * Bloqueo optimista: `updatedAt` debe ser la versión leída al abrir el formulario (FR-004).
     */
    async actualizar(idRol, datos = {}) {
        const validador = new Validador()
            .texto('nombreRol', datos.nombreRol, { min: 3, max: 40 })
            .texto('descripcion', datos.descripcion, { obligatorio: false, max: 120 })
            .fechaHoraIso('updatedAt', datos.updatedAt);
        const idsPermiso = datos.permisos === undefined ? null : this.#leerPermisos(validador, datos.permisos);
        validador.validar();

        const actual = await this.obtenerPorId(idRol);
        this.#exigirActivo(actual, 'No se puede editar un rol inactivo');

        const nombreRol = normalizarNombre(datos.nombreRol);
        if (actual.esBase && nombreRol !== actual.nombreRol) {
            throw new ErrorNegocio(409, 'ROL_BASE', 'No se puede cambiar el nombre de un rol base', {
                nombreRol: 'Los roles base conservan su nombre',
            });
        }
        await this.#verificarNombreUnico(nombreRol, idRol);
        if (idsPermiso) {
            const permisos = await this.#verificarPermisosExisten(idsPermiso);
            this.#verificarProtegidos(actual, permisos);
        }

        await db.transaccion(async (tx) => {
            const filas = await rolModel.actualizarConVersion(
                idRol,
                { nombreRol, descripcion: limpio(datos.descripcion) },
                new Date(datos.updatedAt),
                tx
            );
            if (filas === 0) this.#lanzarDesactualizado();
            if (idsPermiso) await permisoModel.reemplazarDeRol(idRol, idsPermiso, tx);
        });
        return this.obtenerDetalle(idRol);
    }

    /**
     * Activa o inactiva un rol (HU-06 · FR-009..FR-011).
     * Al inactivarlo inactiva sus usuarios activos en la misma transacción (RN-03);
     * al activarlo los usuarios NO se reactivan (HU-06 esc. 2).
     */
    async cambiarEstado(idRol, datos = {}) {
        new Validador().enLista('estado', datos.estado, ESTADOS).validar();
        const estado = mayusculas(datos.estado);

        const actual = await this.obtenerPorId(idRol);
        if (actual.esBase && estado === 'INACTIVO') {
            throw new ErrorNegocio(409, 'ROL_BASE', 'No se puede inactivar un rol base');
        }
        if (actual.estado === estado) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El rol ya está ${estado.toLowerCase()}`);
        }

        const usuariosInactivados = await db.transaccion(async (tx) => {
            await rolModel.cambiarEstado(idRol, estado, tx);
            return estado === 'INACTIVO' ? rolModel.inactivarUsuarios(idRol, tx) : 0;
        });
        return { rol: await this.obtenerPorId(idRol), usuariosInactivados };
    }

    /** Reemplaza el conjunto completo de permisos del rol (HU-08 · FR-014, FR-015, RN-04). */
    async reemplazarPermisos(idRol, datos = {}) {
        const validador = new Validador().fechaHoraIso('updatedAt', datos.updatedAt, { obligatorio: false });
        const idsPermiso = this.#leerPermisos(validador, datos.permisos);
        validador.validar();

        const actual = await this.obtenerPorId(idRol);
        this.#exigirActivo(actual, 'No se pueden cambiar los permisos de un rol inactivo');
        const permisos = await this.#verificarPermisosExisten(idsPermiso);
        this.#verificarProtegidos(actual, permisos);

        await db.transaccion(async (tx) => {
            const version = datos.updatedAt ? new Date(datos.updatedAt) : null;
            const filas = await rolModel.tocar(idRol, version, tx);
            if (filas === 0) this.#lanzarDesactualizado();
            await permisoModel.reemplazarDeRol(idRol, idsPermiso, tx);
        });
        return this.listarPermisos(idRol);
    }

    /**
     * Elimina un rol que no es base y no tiene usuarios, ni activos ni inactivos (HU-07 · FR-012, FR-013).
     * ROL_PERMISO se borra en cascada.
     */
    async eliminar(idRol) {
        const actual = await this.obtenerPorId(idRol);
        if (actual.esBase) {
            throw new ErrorNegocio(409, 'ROL_BASE', 'No se puede eliminar un rol base');
        }
        const { total } = await rolModel.contarUsuarios(idRol);
        if (total > 0) {
            throw new ErrorNegocio(
                409,
                'ROL_CON_USUARIOS',
                `El rol tiene ${total} usuario(s) asociado(s); reasígnelos antes de eliminarlo`,
                { totalUsuarios: total }
            );
        }
        await rolModel.eliminar(idRol);
        return { eliminado: true };
    }

    /** Retira un permiso del rol, nunca el último ni uno protegido (HU-09 · FR-016, FR-017, RN-02, RN-04). */
    async quitarPermiso(idRol, idPermiso) {
        const actual = await this.obtenerPorId(idRol);
        this.#exigirActivo(actual, 'No se pueden cambiar los permisos de un rol inactivo');

        const permisos = await permisoModel.listarPorRol(idRol);
        const permiso = permisos.find((p) => p.idPermiso === Number(idPermiso));
        if (!permiso) {
            throw new ErrorNegocio(404, 'PERMISO_NO_ASIGNADO', 'El rol no tiene ese permiso');
        }
        if (permisos.length === 1) this.#lanzarUltimoPermiso();
        this.#verificarProtegidos(
            actual,
            permisos.filter((p) => p !== permiso)
        );

        await db.transaccion(async (tx) => {
            await permisoModel.quitarDeRol(idRol, permiso.idPermiso, tx);
            // Si otra petición simultánea retiró el resto, se revierte para no dejar el rol sin permisos.
            if ((await permisoModel.contarDeRol(idRol, tx)) === 0) this.#lanzarUltimoPermiso();
            await rolModel.tocar(idRol, null, tx);
        });
        return { eliminado: true };
    }

    // ------------------------------------------------------------------ validaciones

    /** Lee la lista de ids de permiso; los errores van al validador (RN-02, FR-015). */
    #leerPermisos(validador, permisos) {
        if (!Array.isArray(permisos) || permisos.length === 0) {
            validador.agregar('permisos', 'Seleccione al menos un permiso');
            return [];
        }
        const ids = [...new Set(permisos.map(Number))];
        if (ids.some((id) => !Number.isInteger(id) || id <= 0)) {
            validador.agregar('permisos', 'Ids de permiso inválidos');
            return [];
        }
        return ids;
    }

    async #verificarPermisosExisten(ids) {
        const encontrados = await permisoModel.buscarPorIds(ids);
        if (encontrados.length !== ids.length) {
            const existentes = new Set(encontrados.map((p) => p.idPermiso));
            const faltan = ids.filter((id) => !existentes.has(id));
            throw new ErrorNegocio(422, 'PERMISO_NO_EXISTE', `No existen los permisos: ${faltan.join(', ')}`, {
                permisos: 'Hay permisos que no existen',
            });
        }
        return encontrados;
    }

    async #verificarNombreUnico(nombreRol, idExcluir = 0) {
        if (await rolModel.buscarPorNombre(nombreRol, idExcluir)) {
            throw new ErrorNegocio(409, 'ROL_DUPLICADO', 'Ya existe un rol con ese nombre', { nombreRol: 'Ya existe' });
        }
    }

    /** RN-04: el ADMINISTRADOR no puede quedar sin ninguno de los permisos roles.*. */
    #verificarProtegidos(rol, permisosResultantes) {
        if (!rol.esBase || rol.nombreRol !== ROL_PROTEGIDO) return;
        const nombres = new Set(permisosResultantes.map((p) => p.nombre));
        const faltan = PERMISOS_PROTEGIDOS.filter((p) => !nombres.has(p));
        if (faltan.length > 0) {
            throw new ErrorNegocio(
                409,
                'PERMISO_PROTEGIDO',
                'El rol ADMINISTRADOR debe conservar los permisos de administración de roles',
                { permisos: faltan }
            );
        }
    }

    /** HU-03 esc. 2: un rol inactivo solo admite Ver y Activar. */
    #exigirActivo(rol, mensaje) {
        if (rol.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'ROL_INACTIVO', mensaje);
        }
    }

    #lanzarUltimoPermiso() {
        throw new ErrorNegocio(409, 'ULTIMO_PERMISO', 'Un rol debe tener al menos un permiso');
    }

    #lanzarDesactualizado() {
        throw new ErrorNegocio(
            409,
            'DATOS_DESACTUALIZADOS',
            'El rol fue modificado por otro usuario; recargue los datos antes de guardar'
        );
    }
}

module.exports = new RolService();
module.exports.ROLES_BASE = ROLES_BASE;
module.exports.PERMISOS_PROTEGIDOS = PERMISOS_PROTEGIDOS;
