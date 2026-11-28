/**
 * Inserta usuarios de prueba directamente en la BD (dentalcare_test) con todos los campos obligatorios
 * y datos únicos. Reutiliza el hash bcrypt válido del administrador semilla.
 */
const db = require('../../src/config/database');

let secuencia = 0;

async function insertarUsuario({ idRol, estado = 'ACTIVO', correo, nombre = 'Prueba', apellido = 'Usuario' } = {}) {
    secuencia += 1;
    const n = String(secuencia).padStart(6, '0');
    const r = await db.ejecutarConsulta(
        `INSERT INTO USUARIO (id_rol, nombre, apellido, correo, tipo_documento, numero_documento, celular,
                              direccion, ciudad, contrasena_hash, estado)
         SELECT ?, ?, ?, ?, 'CC', ?, ?, 'Calle 1 # 1-01', 'Rionegro', contrasena_hash, ?
           FROM USUARIO WHERE id_usuario = 1`,
        [idRol, nombre, apellido, correo || `prueba${n}@dentalcare.com`, `9${n}`, `320${n}0`, estado]
    );
    return r.insertId;
}

module.exports = { insertarUsuario };
