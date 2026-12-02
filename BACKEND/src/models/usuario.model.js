/**
 * Modelo USUARIO (solo SQL). Specs 001 (autenticación) y 002 (gestión de usuarios).
 * Cada función recibe un ejecutor opcional: `db` (por defecto) o el `tx` de db.transaccion().
 *
 * Seguridad (RNF-SEG-02): ninguna lectura selecciona `contrasena_hash`, salvo `buscarCredenciales`,
 * que solo usa auth.service para verificar la contraseña del login (spec 003).
 */

const db = require('../config/database');
const { isoBogota } = require('../utils/fechas');

const COLUMNAS = `u.id_usuario, u.id_rol, r.nombre_rol, u.nombre, u.apellido, u.correo, u.tipo_documento,
                  u.numero_documento, u.celular, u.direccion, u.ciudad, u.estado, u.created_at, u.updated_at`;
const DESDE = 'FROM USUARIO u JOIN ROL r ON r.id_rol = u.id_rol';

/** Fila de MySQL (snake_case) -> objeto de la API (camelCase). */
function aUsuario(f) {
    return {
        idUsuario: f.id_usuario,
        nombre: f.nombre,
        apellido: f.apellido,
        correo: f.correo,
        tipoDocumento: f.tipo_documento,
        numeroDocumento: f.numero_documento,
        celular: f.celular,
        direccion: f.direccion,
        ciudad: f.ciudad,
        idRol: f.id_rol,
        nombreRol: f.nombre_rol,
        estado: f.estado,
        createdAt: isoBogota(f.created_at),
        updatedAt: isoBogota(f.updated_at),
    };
}

const escaparLike = (texto) => String(texto).replace(/[\\%_]/g, (c) => `\\${c}`);

/** WHERE del listado: q en datos personales y nombre del rol; rol y estado exactos (FR-004). */
function construirFiltro({ q, rol, estado } = {}) {
    const condiciones = [];
    const parametros = [];
    if (q) {
        const patron = `%${escaparLike(q)}%`;
        condiciones.push(
            `(u.nombre LIKE ? OR u.apellido LIKE ? OR u.numero_documento LIKE ? OR u.correo LIKE ?
              OR u.celular LIKE ? OR r.nombre_rol LIKE ?)`
        );
        parametros.push(patron, patron, patron, patron, patron, patron);
    }
    if (rol) {
        condiciones.push('u.id_rol = ?');
        parametros.push(rol);
    }
    if (estado) {
        condiciones.push('u.estado = ?');
        parametros.push(estado);
    }
    return { where: condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '', parametros };
}

// ------------------------------------------------------------------ autenticación (spec 001)

/** Usuario con su rol y los estados de ambos, o null si no existe (lo usa `autenticar`). */
async function buscarSesion(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT u.id_usuario, u.correo, u.estado, u.version_sesion, u.id_rol, r.nombre_rol, r.estado AS estado_rol ${DESDE}
          WHERE u.id_usuario = ?`,
        [idUsuario]
    );
    if (filas.length === 0) return null;
    const f = filas[0];
    return {
        idUsuario: f.id_usuario,
        correo: f.correo,
        estado: f.estado,
        versionSesion: Number(f.version_sesion),
        idRol: f.id_rol,
        nombreRol: f.nombre_rol,
        estadoRol: f.estado_rol,
    };
}

/**
 * Datos para verificar el login (spec 003). ÚNICA lectura que trae el hash de la contraseña:
 * solo la usa auth.service y nunca se devuelve al cliente.
 */
async function buscarCredenciales(correo, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT u.id_usuario, u.correo, u.contrasena_hash, u.estado, u.version_sesion, u.id_rol, r.estado AS estado_rol
           ${DESDE} WHERE u.correo = ?`,
        [correo]
    );
    if (filas.length === 0) return null;
    const f = filas[0];
    return {
        idUsuario: f.id_usuario,
        correo: f.correo,
        contrasenaHash: f.contrasena_hash,
        estado: f.estado,
        versionSesion: Number(f.version_sesion),
        idRol: f.id_rol,
        estadoRol: f.estado_rol,
    };
}

// ------------------------------------------------------------------ consultas (spec 002)

/** Página de usuarios. filtros: { q, rol, estado, limit, offset } (FR-003, FR-004). */
async function listar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where}
          ORDER BY u.apellido, u.nombre, u.id_usuario
          LIMIT ? OFFSET ?`,
        [...parametros, filtros.limit, filtros.offset]
    );
    return filas.map(aUsuario);
}

async function contar(filtros = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro(filtros);
    const [{ total }] = await ejecutor.ejecutarConsulta(`SELECT COUNT(*) AS total ${DESDE} ${where}`, parametros);
    return Number(total);
}

async function buscarPorId(idUsuario, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(`SELECT ${COLUMNAS} ${DESDE} WHERE u.id_usuario = ?`, [idUsuario]);
    return filas.length ? aUsuario(filas[0]) : null;
}

/**
 * Qué campos únicos ya usa OTRO usuario (RN-04).
 * Devuelve { correo, numeroDocumento, celular } con true en los repetidos.
 */
async function buscarDuplicados({ correo, numeroDocumento, celular }, excluirId = 0, ejecutor = db) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT correo, numero_documento, celular FROM USUARIO
          WHERE (correo = ? OR numero_documento = ? OR celular = ?) AND id_usuario <> ?`,
        [correo, numeroDocumento, celular, excluirId]
    );
    const igual = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
    return {
        correo: filas.some((f) => igual(f.correo, correo)),
        numeroDocumento: filas.some((f) => igual(f.numero_documento, numeroDocumento)),
        celular: filas.some((f) => f.celular === celular),
    };
}

/** Todos los usuarios que cumplen los filtros, sin paginar (reporte HU-19). */
async function listarParaReporte({ rol, estado } = {}, ejecutor = db) {
    const { where, parametros } = construirFiltro({ rol, estado });
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT ${COLUMNAS} ${DESDE} ${where} ORDER BY r.nombre_rol, u.apellido, u.nombre, u.id_usuario`,
        parametros
    );
    return filas.map(aUsuario);
}

// ------------------------------------------------------------------ escritura (spec 002)

/** Inserta un usuario ACTIVO. Devuelve el id nuevo. */
async function crear(d, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `INSERT INTO USUARIO (id_rol, nombre, apellido, correo, tipo_documento, numero_documento, celular,
                              direccion, ciudad, contrasena_hash, estado)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVO')`,
        [d.idRol, d.nombre, d.apellido, d.correo, d.tipoDocumento, d.numeroDocumento, d.celular, d.direccion, d.ciudad,
            d.contrasenaHash]
    );
    return r.insertId;
}

/**
 * Actualiza datos personales y rol solo si la versión no cambió (bloqueo optimista, FR-007).
 * Devuelve affectedRows: 0 significa que otro usuario lo modificó.
 * @param {Date} updatedAt versión leída al abrir el formulario
 */
async function actualizarConVersion(idUsuario, d, updatedAt, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE USUARIO
            SET id_rol = ?, nombre = ?, apellido = ?, correo = ?, tipo_documento = ?, numero_documento = ?,
                celular = ?, direccion = ?, ciudad = ?, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_usuario = ? AND updated_at = ?`,
        [d.idRol, d.nombre, d.apellido, d.correo, d.tipoDocumento, d.numeroDocumento, d.celular, d.direccion, d.ciudad,
            idUsuario, updatedAt]
    );
    return r.affectedRows;
}

async function cambiarEstado(idUsuario, estado, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE USUARIO SET estado = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id_usuario = ?',
        [estado, idUsuario]
    );
    return r.affectedRows;
}

async function eliminar(idUsuario, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta('DELETE FROM USUARIO WHERE id_usuario = ?', [idUsuario]);
    return r.affectedRows;
}

/** Invalida todas las sesiones del usuario (logout, spec 003 · R-01). */
async function incrementarVersionSesion(idUsuario, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        'UPDATE USUARIO SET version_sesion = version_sesion + 1 WHERE id_usuario = ?',
        [idUsuario]
    );
    return r.affectedRows;
}

/** Nueva contraseña (hash bcrypt) y cierre de todas las sesiones (restablecimiento, spec 003 · R-05). */
async function actualizarContrasena(idUsuario, contrasenaHash, ejecutor = db) {
    const r = await ejecutor.ejecutarConsulta(
        `UPDATE USUARIO
            SET contrasena_hash = ?, version_sesion = version_sesion + 1, updated_at = CURRENT_TIMESTAMP(3)
          WHERE id_usuario = ?`,
        [contrasenaHash, idUsuario]
    );
    return r.affectedRows;
}

/**
 * Bloquea (FOR UPDATE) y devuelve los ids de los administradores activos (RN-27).
 * Debe llamarse dentro de una transacción para que dos operaciones simultáneas no dejen el sistema sin administrador.
 */
async function bloquearAdministradoresActivos(ejecutor) {
    const filas = await ejecutor.ejecutarConsulta(
        `SELECT u.id_usuario ${DESDE}
          WHERE r.nombre_rol = 'ADMINISTRADOR' AND r.es_base = 1 AND u.estado = 'ACTIVO'
          FOR UPDATE`
    );
    return filas.map((f) => f.id_usuario);
}

module.exports = {
    buscarSesion,
    buscarCredenciales,
    incrementarVersionSesion,
    actualizarContrasena,
    listar,
    contar,
    buscarPorId,
    buscarDuplicados,
    listarParaReporte,
    crear,
    actualizarConVersion,
    cambiarEstado,
    eliminar,
    bloquearAdministradoresActivos,
};
