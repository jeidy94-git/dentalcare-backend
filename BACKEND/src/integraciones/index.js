/**
 * Puertos hacia datos de otras specs (spec 008 · research R-01).
 *
 * La spec 008 (citas) necesita especialistas (004), horarios y novedades (005), pacientes (006),
 * alertas médicas (006/009) y estado de cobro (010), que se desarrollan en paralelo. Nunca consulta
 * esos datos directamente: usa estos puertos, que traen una implementación por defecto. La spec dueña
 * reemplaza la suya al fusionarse:
 *
 *   const { configurar } = require('../integraciones');
 *   configurar('agenda', { franjasDelDia: async (idEspecialista, fecha) => [...] });
 *
 * Contrato completo: specs/008-citas/contracts/integracion-004-005-006.md
 */

const CONTRATOS = Object.freeze({
    especialistas: ['obtener', 'idPorUsuario', 'listarActivos'], // 004
    agenda: ['franjasDelDia'], //                                   005
    pacientes: ['obtener', 'idPorUsuario', 'obtenerVarios'], //     006 (obtenerVarios: ampliación de la 010)
    alertas: ['dePaciente'], //                                     006 / 009 (RNF-SAF-01)
    cobros: ['estadoCobro'], //                                     010 (la configura cobro.service al cargarse)
});

const porDefecto = {
    especialistas: require('./especialistas'),
    agenda: require('./agenda'),
    pacientes: require('./pacientes'),
    alertas: require('./alertas'),
    cobros: require('./cobros'),
};

const actuales = { ...porDefecto };

/** Objeto de solo lectura: puertos.agenda.franjasDelDia(...) siempre usa la implementación vigente. */
const puertos = {};
for (const nombre of Object.keys(CONTRATOS)) {
    Object.defineProperty(puertos, nombre, { get: () => actuales[nombre], enumerable: true });
}

/** Reemplaza la implementación de un puerto (la spec dueña al fusionarse, o las pruebas). */
function configurar(nombre, implementacion) {
    const metodos = CONTRATOS[nombre];
    if (!metodos) throw new Error(`Puerto desconocido: "${nombre}"`);
    const faltan = metodos.filter((m) => typeof implementacion?.[m] !== 'function');
    if (faltan.length > 0) throw new Error(`El puerto "${nombre}" requiere los métodos: ${faltan.join(', ')}`);
    actuales[nombre] = implementacion;
}

/** Vuelve a la implementación por defecto (un puerto o todos). */
function restaurar(nombre) {
    if (nombre) actuales[nombre] = porDefecto[nombre];
    else Object.assign(actuales, porDefecto);
}

module.exports = { puertos, configurar, restaurar, CONTRATOS };
