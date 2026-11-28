/**
 * Servicio de Permisos (spec 001-roles-permisos · HU-08, HU-10).
 * El catálogo es fijo: aquí solo se consulta y se agrupa por módulo.
 * La asignación de permisos a roles está en rol.service.js.
 */

const permisoModel = require('../models/permiso.model');

/**
 * [{ idPermiso, modulo, accion, nombre, descripcion }] ->
 * [{ modulo, permisos: [{ idPermiso, accion, nombre, descripcion }] }], conservando el orden.
 */
function agruparPorModulo(permisos) {
    const grupos = new Map();
    for (const { modulo, ...permiso } of permisos) {
        if (!grupos.has(modulo)) grupos.set(modulo, []);
        grupos.get(modulo).push(permiso);
    }
    return [...grupos].map(([modulo, lista]) => ({ modulo, permisos: lista }));
}

class PermisoService {
    /** Catálogo completo agrupado por módulo (FR-014). */
    async listarCatalogo() {
        const permisos = await permisoModel.listarCatalogo();
        return { grupos: agruparPorModulo(permisos), total: permisos.length };
    }

    /** Nombres 'modulo.accion' de un rol (lo usa el login de la spec 003 para armar el token). */
    async nombresPorRol(idRol) {
        return permisoModel.nombresPorRol(idRol);
    }
}

module.exports = new PermisoService();
module.exports.agruparPorModulo = agruparPorModulo;
