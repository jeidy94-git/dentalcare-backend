/**
 * Servicio de Reportes. Spec 002 · HU-19 (FR-012): reporte de usuarios por rol y estado.
 * El backend entrega JSON o CSV; el CSV viaja DENTRO del sobre C3 (research R-10) y el PDF lo
 * genera el frontend con su vista de impresión (aclaración del PO).
 */

const usuarioModel = require('../models/usuario.model');
const ErrorNegocio = require('../utils/ErrorNegocio');
const { Validador } = require('../utils/validacion');
const { aCsv } = require('../utils/csv');
const { isoBogota } = require('../utils/fechas');

const ESTADOS = ['ACTIVO', 'INACTIVO'];
const FORMATOS = ['json', 'csv'];
const ENCABEZADOS_USUARIOS = ['Nombre', 'Apellido', 'Tipo documento', 'Número documento', 'Correo', 'Celular', 'Dirección', 'Ciudad', 'Rol', 'Estado'];

const texto = (v) => (v === undefined || v === null ? '' : String(v).trim());

function leerFormato(valor) {
    const formato = texto(valor).toLowerCase() || 'json';
    if (formato === 'pdf') {
        throw new ErrorNegocio(422, 'FORMATO_NO_SOPORTADO', 'El PDF se genera con la vista de impresión del frontend', {
            formato: 'Use json o csv',
        });
    }
    if (!FORMATOS.includes(formato)) {
        throw new ErrorNegocio(422, 'FORMATO_NO_SOPORTADO', `Formato no soportado: ${formato}`, { formato: 'Use json o csv' });
    }
    return formato;
}

/** Totales por estado y por rol (HU-19 esc. 1). */
function calcularTotales(usuarios) {
    const porEstado = { ACTIVO: 0, INACTIVO: 0 };
    const roles = new Map();
    for (const u of usuarios) {
        porEstado[u.estado] += 1;
        if (!roles.has(u.idRol)) roles.set(u.idRol, { idRol: u.idRol, nombreRol: u.nombreRol, activos: 0, inactivos: 0, total: 0 });
        const r = roles.get(u.idRol);
        if (u.estado === 'ACTIVO') r.activos += 1;
        else r.inactivos += 1;
        r.total += 1;
    }
    return { total: usuarios.length, porEstado, porRol: [...roles.values()] };
}

class ReporteService {
    /** filtros: { rol, estado, formato } */
    async usuarios(filtros = {}) {
        const formato = leerFormato(filtros.formato);
        const validador = new Validador().enLista('estado', filtros.estado, ESTADOS, { obligatorio: false });
        const hayRol = texto(filtros.rol) !== '';
        if (hayRol) validador.idPositivo('rol', filtros.rol);
        validador.validar();

        const criterios = {
            rol: hayRol ? Number(filtros.rol) : undefined,
            estado: texto(filtros.estado).toUpperCase() || undefined,
        };
        const usuarios = await usuarioModel.listarParaReporte(criterios);

        if (formato === 'csv') {
            const filas = usuarios.map((u) => [
                u.nombre, u.apellido, u.tipoDocumento, u.numeroDocumento, u.correo, u.celular, u.direccion, u.ciudad, u.nombreRol, u.estado,
            ]);
            return {
                nombreArchivo: `usuarios-${isoBogota(new Date()).slice(0, 10)}.csv`,
                tipoContenido: 'text/csv;charset=utf-8',
                contenido: aCsv(ENCABEZADOS_USUARIOS, filas),
            };
        }
        return {
            usuarios,
            totales: calcularTotales(usuarios),
            filtros: { rol: criterios.rol ?? null, estado: criterios.estado ?? null },
        };
    }
}

module.exports = new ReporteService();
