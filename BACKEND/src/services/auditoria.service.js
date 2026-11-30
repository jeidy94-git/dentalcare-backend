/**
 * Servicio de auditoría (spec 003 · research R-02/R-03).
 *  - registrar(evento): bitácora inalterable. Nunca recibe contraseñas ni tokens. Si falla,
 *    no rompe la operación principal (se informa en la consola de errores).
 *  - estadoBloqueo(correo): RNF-SEG-05 / FR-003. 5 intentos fallidos en 15 min -> 15 min de bloqueo
 *    contados desde el quinto fallo.
 */

const auditoriaModel = require('../models/auditoria.model');

const INTENTOS_MAXIMOS = 5;
const VENTANA_MS = 15 * 60 * 1000;
const BLOQUEO_MS = 15 * 60 * 1000;
// Un fallo puede pesar hasta VENTANA + BLOQUEO (el primero de una serie cuyo quinto bloquea 15 min).
const VENTANA_CONSULTA_MIN = (VENTANA_MS + BLOQUEO_MS) / 60000;

const ACCIONES = Object.freeze({
    LOGIN_OK: 'LOGIN_OK',
    LOGIN_FALLIDO: 'LOGIN_FALLIDO',
    LOGOUT: 'LOGOUT',
    REGISTRO_PACIENTE: 'REGISTRO_PACIENTE',
    SOLICITUD_RECUPERACION: 'SOLICITUD_RECUPERACION',
    CAMBIO_CONTRASENA: 'CAMBIO_CONTRASENA',
    // Spec 010 (RNF-SEG-07): cobros, planes, abonos, anulaciones y recordatorios de cuota.
    CREAR_COBRO: 'CREAR_COBRO',
    CREAR_PLAN_PAGO: 'CREAR_PLAN_PAGO',
    REGISTRAR_ABONO: 'REGISTRAR_ABONO',
    ANULAR_COBRO: 'ANULAR_COBRO',
    RECORDAR_CUOTA: 'RECORDAR_CUOTA',
});

const recortar = (valor, max) => (valor === undefined || valor === null ? null : String(valor).slice(0, max));

/**
 * edadesMs: antigüedad de cada fallo (del más antiguo al más reciente), posteriores al último ingreso exitoso.
 * Bloqueado si existen 5 fallos consecutivos que caben en 15 min y el quinto ocurrió hace menos de 15 min.
 */
function calcularBloqueo(edadesMs) {
    for (let i = edadesMs.length - 1; i >= INTENTOS_MAXIMOS - 1; i -= 1) {
        const quinto = edadesMs[i];
        const primero = edadesMs[i - (INTENTOS_MAXIMOS - 1)];
        if (primero - quinto <= VENTANA_MS && quinto < BLOQUEO_MS) {
            return { bloqueado: true, segundosRestantes: Math.ceil((BLOQUEO_MS - quinto) / 1000) };
        }
    }
    return { bloqueado: false };
}

async function estadoBloqueo(correo) {
    const edades = await auditoriaModel.edadesFallosRecientes(correo, VENTANA_CONSULTA_MIN);
    return calcularBloqueo(edades);
}

async function registrar({ accion, idUsuario = null, correo = null, entidad = null, idEntidad = null, detalle = null, ip = null }) {
    try {
        await auditoriaModel.registrar({
            accion,
            idUsuario,
            correo: recortar(correo, 40),
            entidad,
            idEntidad,
            detalle: recortar(detalle, 255),
            ip: recortar(ip, 45),
        });
    } catch (error) {
        if (process.env.NODE_ENV !== 'test') {
            console.error(`[auditoría] No se pudo registrar ${accion}: ${error.message}`);
        }
    }
}

module.exports = { ACCIONES, registrar, estadoBloqueo, calcularBloqueo, INTENTOS_MAXIMOS };
