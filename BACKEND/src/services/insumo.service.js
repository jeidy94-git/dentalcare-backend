/**
 * Servicio de Insumos (spec 011-insumos · HU-89, HU-90). Contrato: specs/011-insumos/contracts/insumos.api.md
 *
 * Reglas:
 *  RN-23 La existencia nunca queda negativa: el insumo se bloquea (FOR UPDATE) y un consumo mayor que la
 *        existencia se rechaza (409); la base de datos lo respalda con CHECK (existencia >= 0).
 *  SC-001 La existencia es siempre la suma de las variaciones de sus movimientos (no se edita directamente).
 *  Insumo INACTIVO: no admite entradas, consumos ni ajustes (409 INSUMO_INACTIVO; primero se reactiva).
 *
 * Acceso (research R-02): el personal usa permisos insumos.*. El ESPECIALISTA no tiene permisos sembrados
 * (la prueba HU de la spec 001 fija sus módulos), así que actúa por identidad, como el PDF del paciente en la 010:
 *   - consulta el catálogo de insumos ACTIVOS;
 *   - registra CONSUMOS solo sobre una cita PROPIA y REALIZADA (obligatoria para él).
 * Usa la spec 008 solo por su API pública (citaService.obtenerCita) y el puerto `especialistas`.
 */

const db = require('../config/database');
const insumoModel = require('../models/insumo.model');
const citaService = require('./cita.service');
const { puertos } = require('../integraciones');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador, paginar, limpio } = require('../utils/validacion');
const { ahoraBogota, sumarDias } = require('../utils/fechas');

const ESTADOS = ['ACTIVO', 'INACTIVO'];
const TIPOS = ['ENTRADA', 'CONSUMO', 'AJUSTE'];
const MAXIMO = 99999999.99; // DECIMAL(10,2)
const MINIMO_POR_DEFECTO = 5;

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());
const mayusculas = (v) => texto(v).toUpperCase();
const sinPermiso = (mensaje) => new ErrorNegocio(403, 'SIN_PERMISO', mensaje);
const vacio = (v) => v === undefined || v === null || String(v).trim() === '';

/** Cantidades en centésimas enteras para no acumular errores de coma flotante. */
const aCentesimas = (n) => Math.round(Number(n) * 100);
const deCentesimas = (c) => c / 100;

/** Cantidad con hasta 2 decimales dentro de [min, MAXIMO]; rechaza booleanos, exponentes y texto. */
function validarCantidad(v, campo, valor, { obligatorio = true, min = 0, mayorQueCero = false } = {}) {
    if (vacio(valor)) {
        if (obligatorio) v.agregar(campo, 'Obligatorio');
        return;
    }
    const t = String(valor).trim();
    if ((typeof valor !== 'number' && typeof valor !== 'string') || !/^\d+(\.\d{1,2})?$/.test(t)) {
        v.agregar(campo, 'Debe ser un número con máximo 2 decimales');
    } else if (mayorQueCero && Number(t) <= 0) {
        v.agregar(campo, 'Debe ser mayor que 0');
    } else if (Number(t) < min || Number(t) > MAXIMO) {
        v.agregar(campo, `Debe estar entre ${min} y ${MAXIMO}`);
    }
}

class InsumoService {
    constructor() {
        /** Reloj inyectable (pruebas). */
        this.ahora = () => new Date();
    }

    // ------------------------------------------------------------------ acceso

    /** { tipo: 'personal' } con insumos.ver | { tipo: 'especialista', idEspecialista } | 403. */
    async alcanceDe(actor) {
        if (actor?.permisos?.has('insumos.ver')) return { tipo: 'personal' };
        const idEspecialista = await puertos.especialistas.idPorUsuario(actor?.idUsuario);
        if (idEspecialista) return { tipo: 'especialista', idEspecialista };
        throw sinPermiso('No tiene permiso para ver insumos');
    }

    // ------------------------------------------------------------------ catálogo (HU-89)

    /** GET /insumos?q&estado&bajoMinimo&page&limit (HU-89 esc. 2 · FR-002). El especialista solo ve los ACTIVOS. */
    async listar(consulta = {}, actor) {
        const alcance = await this.alcanceDe(actor);
        const v = new Validador().enLista('estado', consulta.estado, ESTADOS, { obligatorio: false });
        if (!vacio(consulta.bajoMinimo) && !['true', 'false'].includes(String(consulta.bajoMinimo))) {
            v.agregar('bajoMinimo', 'Use true o false');
        }
        v.validar();
        const { page, limit, offset } = paginar(consulta);
        const filtros = {
            q: texto(consulta.q) || undefined,
            estado: alcance.tipo === 'especialista' ? 'ACTIVO' : mayusculas(consulta.estado) || undefined,
            bajoMinimo: vacio(consulta.bajoMinimo) ? undefined : String(consulta.bajoMinimo) === 'true',
        };
        const [data, total] = await Promise.all([insumoModel.listar({ ...filtros, limit, offset }), insumoModel.contar(filtros)]);
        return { data, meta: { page, limit, total } };
    }

    /** GET /insumos/:id. Para el especialista, un insumo inactivo no existe. */
    async obtener(idInsumo, actor) {
        const alcance = await this.alcanceDe(actor);
        const insumo = await this.#exigir(idInsumo);
        if (alcance.tipo === 'especialista' && insumo.estado !== 'ACTIVO') throw this.#noExiste();
        return insumo;
    }

    /** POST /insumos (HU-89 esc. 1 · FR-001): ACTIVO con existencia 0. */
    async crear(datos = {}) {
        const limpios = this.#validarCatalogo(datos);
        await this.#exigirNombreLibre(limpios.nombre);
        const id = await insumoModel.crear(limpios);
        return insumoModel.buscarPorId(id);
    }

    /** PUT /insumos/:id (FR-001): nombre, unidad y mínimo. La existencia solo cambia con movimientos. */
    async actualizar(idInsumo, datos = {}) {
        await this.#exigir(idInsumo);
        if (datos && typeof datos === 'object' && 'existencia' in datos) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', {
                existencia: 'La existencia no se edita: registre una entrada, un consumo o un ajuste',
            });
        }
        const limpios = this.#validarCatalogo(datos);
        await this.#exigirNombreLibre(limpios.nombre, idInsumo);
        await insumoModel.actualizar(idInsumo, limpios);
        return insumoModel.buscarPorId(idInsumo);
    }

    /** PATCH /insumos/:id/estado (FR-001: desactivar). */
    async cambiarEstado(idInsumo, datos = {}) {
        new Validador().enLista('estado', datos?.estado, ESTADOS).validar();
        const estado = mayusculas(datos.estado);
        const actual = await this.#exigir(idInsumo);
        if (actual.estado === estado) throw new ErrorNegocio(409, 'MISMO_ESTADO', `El insumo ya está ${estado.toLowerCase()}`);
        await insumoModel.cambiarEstado(idInsumo, estado);
        return insumoModel.buscarPorId(idInsumo);
    }

    // ------------------------------------------------------------------ movimientos (HU-90)

    /**
     * POST /insumos/:id/movimientos (HU-90 · FR-003, FR-004, RN-23).
     *   ENTRADA { cantidad, observacion? } · CONSUMO { cantidad, idCita?, observacion? }
     *   AJUSTE  { existenciaFisica, observacion } -> la diferencia con la existencia actual (caso límite).
     * Orden: campos (422) -> permiso (403) -> cita (404/409/403) -> insumo bloqueado (404/409).
     */
    async registrarMovimiento(idInsumo, datos = {}, actor = {}) {
        const d = datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {};
        const tipo = mayusculas(d.tipo);
        const v = new Validador().enLista('tipo', d.tipo, TIPOS);
        if (tipo === 'AJUSTE') {
            validarCantidad(v, 'existenciaFisica', d.existenciaFisica);
            v.texto('observacion', d.observacion, { min: 5, max: 200 });
            if (!vacio(d.cantidad)) v.agregar('cantidad', 'En un ajuste se envía existenciaFisica, no cantidad');
        } else if (TIPOS.includes(tipo)) {
            validarCantidad(v, 'cantidad', d.cantidad, { mayorQueCero: true });
            v.texto('observacion', d.observacion, { obligatorio: false, max: 200 });
        }
        if (!vacio(d.idCita)) {
            if (tipo !== 'CONSUMO') v.agregar('idCita', 'Solo un consumo se asocia a una cita');
            else v.idPositivo('idCita', d.idCita);
        }
        v.validar();

        const personal = Boolean(actor?.permisos?.has('insumos.editar'));
        let idEspecialista = null;
        if (!personal) {
            idEspecialista = tipo === 'CONSUMO' ? await puertos.especialistas.idPorUsuario(actor?.idUsuario) : null;
            if (!idEspecialista) throw sinPermiso('No tiene permiso para registrar este movimiento de insumos');
            if (vacio(d.idCita)) {
                throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', {
                    idCita: 'Obligatoria: el especialista registra consumos de sus citas realizadas',
                });
            }
        }
        const idCita = vacio(d.idCita) ? null : Number(d.idCita);
        if (idCita) await this.#exigirCitaDelConsumo(idCita, idEspecialista);

        const idMovimiento = await db.transaccion(async (tx) => {
            const insumo = await insumoModel.bloquear(idInsumo, tx);
            if (!insumo) throw this.#noExiste();
            if (insumo.estado !== 'ACTIVO') {
                throw new ErrorNegocio(409, 'INSUMO_INACTIVO', 'El insumo está inactivo: reactívelo antes de registrar movimientos');
            }
            const existencia = aCentesimas(insumo.existencia);
            let cantidad;
            let variacion;
            if (tipo === 'AJUSTE') {
                variacion = aCentesimas(d.existenciaFisica) - existencia;
                cantidad = Math.abs(variacion);
                if (cantidad === 0) {
                    throw new ErrorNegocio(409, 'AJUSTE_SIN_DIFERENCIA', 'La existencia física es igual a la registrada: no hay nada que ajustar');
                }
            } else {
                cantidad = aCentesimas(d.cantidad);
                variacion = tipo === 'ENTRADA' ? cantidad : -cantidad;
            }
            const resultante = existencia + variacion;
            if (resultante > aCentesimas(MAXIMO)) {
                throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { cantidad: `La existencia no puede superar ${MAXIMO}` });
            }
            if (resultante < 0) {
                throw new ErrorNegocio(409, 'EXISTENCIA_INSUFICIENTE', `No hay suficiente existencia: hay ${deCentesimas(existencia)} ${insumo.unidad}`, {
                    existencia: deCentesimas(existencia), solicitado: deCentesimas(cantidad),
                });
            }
            return insumoModel.registrarMovimiento({
                idInsumo,
                tipo,
                cantidad: deCentesimas(cantidad),
                variacion: deCentesimas(variacion),
                existenciaResultante: deCentesimas(resultante),
                idCita,
                observacion: limpio(d.observacion),
                idUsuario: actor?.idUsuario ?? null,
            }, tx);
        });

        const [movimiento, insumo] = await Promise.all([insumoModel.buscarMovimiento(idMovimiento), insumoModel.buscarPorId(idInsumo)]);
        return { movimiento, insumo };
    }

    /** GET /insumos/:id/movimientos?tipo&desde&hasta&page&limit (HU-90). */
    async listarMovimientos(idInsumo, consulta = {}) {
        new Validador()
            .enLista('tipo', consulta.tipo, TIPOS, { obligatorio: false })
            .fecha('desde', consulta.desde, { obligatorio: false })
            .fecha('hasta', consulta.hasta, { obligatorio: false })
            .validar();
        if (consulta.desde && consulta.hasta && consulta.hasta < consulta.desde) {
            throw new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { hasta: 'Debe ser igual o posterior a desde' });
        }
        await this.#exigir(idInsumo);
        const { page, limit, offset } = paginar(consulta);
        const filtros = {
            idInsumo, tipo: mayusculas(consulta.tipo) || undefined, desde: consulta.desde || undefined, hasta: consulta.hasta || undefined,
        };
        const [data, total] = await Promise.all([
            insumoModel.listarMovimientos({ ...filtros, limit, offset }),
            insumoModel.contarMovimientos(filtros),
        ]);
        return { data, meta: { page, limit, total } };
    }

    // ------------------------------------------------------------------ para la spec 012 (HU-95, RF-DES-05)

    /** Insumos más consumidos entre dos fechas (por defecto, los últimos 7 días incluido hoy). */
    async masConsumidos({ desde, hasta, limite = 5 } = {}) {
        const hoy = ahoraBogota(this.ahora()).fecha;
        return insumoModel.masConsumidos(desde || sumarDias(hoy, -6), hasta || hoy, limite);
    }

    /** Insumos ACTIVOS por debajo de su mínimo, del más crítico al menos. */
    async bajoMinimo() {
        return insumoModel.bajoMinimo();
    }

    // ------------------------------------------------------------------ privados

    #noExiste() {
        return new ErrorNegocio(404, 'INSUMO_NO_EXISTE', 'Insumo no encontrado');
    }

    async #exigir(idInsumo) {
        const insumo = await insumoModel.buscarPorId(idInsumo);
        if (!insumo) throw this.#noExiste();
        return insumo;
    }

    #validarCatalogo(datos) {
        const d = datos && typeof datos === 'object' && !Array.isArray(datos) ? datos : {};
        const v = new Validador().texto('nombre', d.nombre, { min: 3, max: 60 }).texto('unidad', d.unidad, { min: 1, max: 20 });
        validarCantidad(v, 'stockMinimo', d.stockMinimo, { obligatorio: false });
        v.validar();
        return {
            nombre: texto(d.nombre),
            unidad: texto(d.unidad).toLowerCase(),
            stockMinimo: vacio(d.stockMinimo) ? MINIMO_POR_DEFECTO : Number(d.stockMinimo),
        };
    }

    async #exigirNombreLibre(nombre, excluirId = 0) {
        if (await insumoModel.nombreEnUso(nombre, excluirId)) {
            throw new ErrorNegocio(409, 'DUPLICADO', 'Ya existe un insumo con ese nombre', { nombre: 'Ya está registrado' });
        }
    }

    /** HU-90 esc. 2: la cita existe, está REALIZADA y, si registra un especialista, es suya. */
    async #exigirCitaDelConsumo(idCita, idEspecialista) {
        const cita = await citaService.obtenerCita(idCita);
        if (idEspecialista && cita.idEspecialista !== idEspecialista) {
            throw sinPermiso('Solo puede registrar consumos de sus propias citas');
        }
        if (cita.estado !== 'REALIZADA') {
            throw new ErrorNegocio(409, 'CITA_NO_REALIZADA', 'Solo se registran consumos de citas realizadas');
        }
    }
}

module.exports = new InsumoService();
module.exports.TIPOS = TIPOS;
