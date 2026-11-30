/**
 * Servicio de Tratamientos (spec 007-tratamientos · HU-50 a HU-55).
 * Reglas:
 *  RN-12 Precio mínimo $ 1.000 y nombre único; solo los tratamientos activos se agendan o cobran.
 *  RN-13 Un tratamiento usado en citas o cobros no se elimina: se inactiva.
 *
 * Para las specs 008 (citas) y 010 (cobros):
 *  - exigirActivo(idTratamiento) antes de crear una cita o un cobro (RN-12, SC-002).
 *  - usos.registrar('citas' | 'cobros', fn) para que HU-53 detecte el uso (RN-13).
 * El SQL está en models/tratamiento.model.js.
 */

const tratamientoModel = require('../models/tratamiento.model');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');
const { crearRegistro } = require('../utils/registro-verificadores');

const ESTADOS = ['ACTIVO', 'INACTIVO'];
const PRECIO_MINIMO = 1000;
const DURACION_POR_DEFECTO = 30;
const TIPOS_USO = Object.freeze({ CITAS: 'citas', COBROS: 'cobros' });

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const vacio = (v) => texto(v) === '';

class TratamientoService {
    constructor() {
        /** Verificadores de uso que registran las specs 008 y 010 (research R-03). */
        this.usos = crearRegistro('usos de tratamiento');
    }

    // ------------------------------------------------------------------ consultas

    /** Lista paginada y búsqueda (HU-54, HU-55 · FR-006, FR-007). filtros: { q, estado, precioMin, precioMax, page, limit } */
    async listar(filtros = {}) {
        const validador = new Validador()
            .enLista('estado', filtros.estado, ESTADOS, { obligatorio: false })
            .precio('precioMin', filtros.precioMin, { obligatorio: false })
            .precio('precioMax', filtros.precioMax, { obligatorio: false });
        if (!validador.errores.precioMin && !validador.errores.precioMax && !vacio(filtros.precioMin) && !vacio(filtros.precioMax)
            && Number(filtros.precioMin) > Number(filtros.precioMax)) {
            validador.agregar('precioMin', 'Debe ser menor o igual que el precio máximo');
        }
        validador.validar();

        const { page, limit, offset } = paginar(filtros);
        const criterios = {
            q: texto(filtros.q) || undefined,
            estado: texto(filtros.estado).toUpperCase() || undefined,
            precioMin: vacio(filtros.precioMin) ? undefined : Number(filtros.precioMin),
            precioMax: vacio(filtros.precioMax) ? undefined : Number(filtros.precioMax),
        };
        const [data, total] = await Promise.all([
            tratamientoModel.listar({ ...criterios, limit, offset }),
            tratamientoModel.contar(criterios),
        ]);
        return { data, meta: { page, limit, total } };
    }

    /** Tratamiento por id o 404 (HU-51 esc. 1). */
    async obtenerPorId(idTratamiento) {
        const tratamiento = await tratamientoModel.buscarPorId(idTratamiento);
        if (!tratamiento) {
            throw new ErrorNegocio(404, 'TRATAMIENTO_NO_EXISTE', 'Tratamiento no encontrado');
        }
        return tratamiento;
    }

    /** RN-12 / SC-002: para citas y cobros nuevos (specs 008 y 010). Devuelve el tratamiento si está activo. */
    async exigirActivo(idTratamiento) {
        const tratamiento = await this.obtenerPorId(idTratamiento);
        if (tratamiento.estado !== 'ACTIVO') {
            throw new ErrorNegocio(409, 'TRATAMIENTO_INACTIVO', `El tratamiento «${tratamiento.nombre}» está inactivo`);
        }
        return tratamiento;
    }

    // ------------------------------------------------------------------ escritura

    /** Crea un tratamiento ACTIVO (HU-50 · FR-001, FR-002, RN-12). */
    async crear(datos = {}) {
        this.#validar(new Validador(), datos).validar();
        const limpios = this.#normalizar(datos);
        await this.#verificarNombreUnico(limpios.nombre);
        const id = await tratamientoModel.crear(limpios);
        return this.obtenerPorId(id);
    }

    /** Edita con bloqueo optimista (HU-51 · FR-003, RN-12). `updatedAt` = versión leída al abrir el formulario. */
    async actualizar(idTratamiento, datos = {}) {
        this.#validar(new Validador(), datos).fechaHoraIso('updatedAt', datos.updatedAt).validar();
        await this.obtenerPorId(idTratamiento);
        const limpios = this.#normalizar(datos);
        await this.#verificarNombreUnico(limpios.nombre, idTratamiento);

        const filas = await tratamientoModel.actualizarConVersion(idTratamiento, limpios, new Date(datos.updatedAt));
        if (filas === 0) {
            throw new ErrorNegocio(
                409,
                'DATOS_DESACTUALIZADOS',
                'El tratamiento fue modificado por otra persona; recargue los datos antes de guardar'
            );
        }
        return this.obtenerPorId(idTratamiento);
    }

    /** Activa o inactiva (HU-52 · FR-004). Los inactivos no se ofrecen en citas ni cobros nuevos (exigirActivo). */
    async cambiarEstado(idTratamiento, datos = {}) {
        new Validador().enLista('estado', datos.estado, ESTADOS).validar();
        const estado = texto(datos.estado).toUpperCase();
        const actual = await this.obtenerPorId(idTratamiento);
        if (actual.estado === estado) {
            throw new ErrorNegocio(409, 'MISMO_ESTADO', `El tratamiento ya está ${estado.toLowerCase()}`);
        }
        await tratamientoModel.cambiarEstado(idTratamiento, estado);
        return this.obtenerPorId(idTratamiento);
    }

    /** Elimina solo si nunca se usó; si se usó, ofrece desactivarlo (HU-53 · FR-005, RN-13). */
    async eliminar(idTratamiento) {
        await this.obtenerPorId(idTratamiento);
        const usos = await this.usos.buscar(idTratamiento);
        if (usos.length > 0) {
            throw new ErrorNegocio(
                409,
                'TRATAMIENTO_EN_USO',
                'El tratamiento se usa en citas o cobros y no se puede eliminar; desactívelo en su lugar',
                { usos, sugerencia: 'desactivar' }
            );
        }
        await tratamientoModel.eliminar(idTratamiento);
        return { eliminado: true };
    }

    // ------------------------------------------------------------------ privados

    /** Validaciones de HU-50, comunes a crear y editar. */
    #validar(validador, d) {
        return validador
            .texto('nombre', d.nombre, { min: 3, max: 40 })
            .precio('precio', d.precio, { min: PRECIO_MINIMO })
            .texto('descripcion', d.descripcion, { obligatorio: false, max: 120 })
            .entero('duracionMin', d.duracionMin, { obligatorio: false, min: 15, max: 240 });
    }

    #normalizar(d) {
        return {
            nombre: texto(d.nombre),
            descripcion: limpio(d.descripcion),
            precio: Number(texto(d.precio)),
            duracionMin: vacio(d.duracionMin) ? DURACION_POR_DEFECTO : Number(d.duracionMin),
        };
    }

    async #verificarNombreUnico(nombre, idExcluir = 0) {
        if (await tratamientoModel.buscarPorNombre(nombre, idExcluir)) {
            throw new ErrorNegocio(409, 'TRATAMIENTO_DUPLICADO', 'Ya existe un tratamiento con ese nombre', { nombre: 'Ya existe' });
        }
    }
}

module.exports = new TratamientoService();
module.exports.TIPOS_USO = TIPOS_USO;
module.exports.PRECIO_MINIMO = PRECIO_MINIMO;
