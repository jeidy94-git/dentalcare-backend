// Genera postman/DentalCare.postman_collection.json y postman/DentalCare.postman_environment.json
// Uso: npm run postman:generar   (escribe en <raíz>/postman/)
// Cada spec agrega su carpeta en este archivo; no edite el JSON a mano.
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..', '..');

const TOKENS = {
    admin: '{{tokenAdmin}}',
    recepcion: '{{tokenRecepcion}}',
    especialista: '{{tokenEspecialista}}',
    paciente: '{{tokenPaciente}}',
    vencido: '{{tokenVencido}}',
    invalido: 'token.mal.formado',
    login: '{{tokenLogin}}', // token real obtenido de POST /auth/login (spec 003)
    nuevo: '{{tokenNuevo}}', // token real del paciente registrado en la carpeta 003
    valentina: '{{tokenValentina}}', // token real de la especialista registrada en la carpeta 002
};

/** Petición con pruebas de status y error.code. */
function peticion(nombre, metodo, ruta, { auth = 'admin', body, rawBody, status, code, tests = [], pre = [], descripcion } = {}) {
    const header = [];
    if (auth) header.push({ key: 'Authorization', value: `Bearer ${TOKENS[auth]}` });
    const item = { name: nombre, request: { method: metodo, header, url: `{{baseUrl}}${ruta}` }, event: [] };
    if (descripcion) item.request.description = descripcion;
    if (body !== undefined || rawBody !== undefined) {
        header.push({ key: 'Content-Type', value: 'application/json' });
        item.request.body = {
            mode: 'raw',
            raw: rawBody !== undefined ? rawBody : JSON.stringify(body, null, 2),
            options: { raw: { language: 'json' } },
        };
    }
    const exec = [`pm.test('HTTP ${status}', () => pm.response.to.have.status(${status}));`];
    if (code) {
        exec.push(`pm.test('error.code = ${code}', () => pm.expect(pm.response.json().error.code).to.eql('${code}'));`);
    } else {
        exec.push(`pm.test('ok = true', () => pm.expect(pm.response.json().ok).to.eql(true));`);
    }
    exec.push(...tests);
    item.event.push({ listen: 'test', script: { type: 'text/javascript', exec } });
    if (pre.length) item.event.push({ listen: 'prerequest', script: { type: 'text/javascript', exec: pre } });
    return item;
}
const carpeta = (name, item, description) => ({ name, description, item });
const datos = 'const d = pm.response.json().data;';

// ------------------------------------------------------------------ 001 - Roles y Permisos
const seguridad = carpeta('Seguridad y errores generales (400 · 401 · 403 · 404)', [
    peticion('401 · sin token', 'GET', '/roles', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
    peticion('401 · token mal formado', 'GET', '/roles', { auth: 'invalido', status: 401, code: 'TOKEN_INVALIDO' }),
    peticion('401 · token vencido', 'GET', '/roles', { auth: 'vencido', status: 401, code: 'TOKEN_VENCIDO' }),
    peticion('403 · paciente sin roles.crear', 'POST', '/roles', {
        auth: 'paciente', body: { nombreRol: 'Intruso', permisos: [31] }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('403 · paciente sin roles.ver (catálogo)', 'GET', '/permisos', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
    peticion('400 · JSON mal formado', 'POST', '/roles', { rawBody: '{"nombreRol": ', status: 400, code: 'JSON_INVALIDO' }),
    peticion('404 · ruta inexistente', 'GET', '/no-existe', { auth: null, status: 404, code: 'RUTA_NO_EXISTE' }),
], 'RNF-SEG-04 · SC-002: denegación por defecto con el sobre C3.');

const hu08catalogo = carpeta('HU-08 · Catálogo de permisos', [
    peticion('200 · catálogo agrupado por módulo', 'GET', '/permisos', {
        status: 200,
        tests: [
            `pm.test('52 permisos en 11 módulos', () => { const b = pm.response.json(); pm.expect(b.meta.total).to.eql(52); pm.expect(b.data).to.have.lengthOf(11); });`,
        ],
    }),
], 'FR-014');

const hu01 = carpeta('HU-01 · Registrar un rol', [
    peticion('201 · registrar Higienista', 'POST', '/roles', {
        body: { nombreRol: 'Higienista', descripcion: 'Profilaxis y limpieza dental', permisos: [31, 32] },
        status: 201,
        tests: [
            datos,
            `pm.test('nombre en mayúsculas y 2 permisos de citas', () => { pm.expect(d.nombreRol).to.eql('HIGIENISTA'); pm.expect(d.modulos[0].permisos).to.have.lengthOf(2); });`,
            `pm.collectionVariables.set('idRol', d.idRol);`,
            `pm.collectionVariables.set('updatedAt', d.updatedAt);`,
        ],
    }),
    peticion('409 · nombre duplicado', 'POST', '/roles', {
        body: { nombreRol: 'higienista', permisos: [31] }, status: 409, code: 'ROL_DUPLICADO',
    }),
    peticion('422 · campos vacíos y sin permisos', 'POST', '/roles', {
        body: { nombreRol: '', permisos: [] }, status: 422, code: 'VALIDACION',
        tests: [`pm.test('details por campo', () => pm.expect(pm.response.json().error.details).to.have.keys('nombreRol', 'permisos'));`],
    }),
    peticion('422 · nombre de más de 40 caracteres', 'POST', '/roles', {
        body: { nombreRol: 'x'.repeat(41), permisos: [31] }, status: 422, code: 'VALIDACION',
    }),
    peticion('422 · permiso inexistente', 'POST', '/roles', {
        body: { nombreRol: 'Asistente', permisos: [31, 999] }, status: 422, code: 'PERMISO_NO_EXISTE',
    }),
], 'RF-ROL-01 · RF-ROL-02 · RF-ROL-15 · RN-02');

const hu03y05 = carpeta('HU-03 / HU-05 · Listar y buscar roles', [
    peticion('200 · listado paginado', 'GET', '/roles', {
        status: 200,
        tests: [`pm.test('meta de paginación', () => pm.expect(pm.response.json().meta).to.eql({ page: 1, limit: 10, total: 6 }));`],
    }),
    peticion('200 · página 2 de 2 en 2', 'GET', '/roles?page=2&limit=2', {
        status: 200,
        tests: [`pm.test('2 filas de la página 2', () => { const b = pm.response.json(); pm.expect(b.data).to.have.lengthOf(2); pm.expect(b.meta.page).to.eql(2); });`],
    }),
    peticion('200 · buscar «aux» activos', 'GET', '/roles?q=aux&estado=activo', {
        status: 200,
        tests: [`pm.test('solo AUXILIAR', () => pm.expect(pm.response.json().data.map(r => r.nombreRol)).to.eql(['AUXILIAR']));`],
    }),
    peticion('200 · sin coincidencias', 'GET', '/roles?q=zzz', {
        status: 200,
        tests: [`pm.test('data vacía y total 0', () => { const b = pm.response.json(); pm.expect(b.data).to.eql([]); pm.expect(b.meta.total).to.eql(0); });`],
    }),
    peticion('422 · estado inválido', 'GET', '/roles?estado=borrado', { status: 422, code: 'VALIDACION' }),
], 'RF-ROL-06 · RF-ROL-08');

const hu04 = carpeta('HU-04 · Detalle de un rol', [
    peticion('200 · detalle con usuarios y módulos', 'GET', '/roles/{{idRol}}', {
        status: 200,
        tests: [datos, `pm.test('trae usuarios, módulos y updatedAt', () => pm.expect(d).to.include.keys('usuarios', 'modulos', 'totalUsuariosActivos', 'updatedAt'));`],
    }),
    peticion('404 · rol inexistente', 'GET', '/roles/999', { status: 404, code: 'ROL_NO_EXISTE' }),
    peticion('422 · id no numérico', 'GET', '/roles/abc', { status: 422, code: 'VALIDACION' }),
], 'RF-ROL-07');

const hu02 = carpeta('HU-02 · Editar un rol', [
    peticion('200 · editar con la versión leída', 'PUT', '/roles/{{idRol}}', {
        body: { nombreRol: 'Higienista oral', descripcion: 'Profilaxis', updatedAt: '{{updatedAt}}' },
        status: 200,
        tests: [
            datos,
            `pm.test('updatedAt cambió', () => pm.expect(d.updatedAt).to.not.eql(pm.collectionVariables.get('updatedAt')));`,
            `pm.collectionVariables.set('updatedAtViejo', pm.collectionVariables.get('updatedAt'));`,
            `pm.collectionVariables.set('updatedAt', d.updatedAt);`,
        ],
    }),
    peticion('409 · otro usuario lo modificó (versión vieja)', 'PUT', '/roles/{{idRol}}', {
        body: { nombreRol: 'Higienista B', updatedAt: '{{updatedAtViejo}}' }, status: 409, code: 'DATOS_DESACTUALIZADOS',
    }),
    peticion('422 · sin updatedAt', 'PUT', '/roles/{{idRol}}', {
        body: { nombreRol: 'Higienista C' }, status: 422, code: 'VALIDACION',
    }),
    peticion('409 · nombre duplicado', 'PUT', '/roles/{{idRol}}', {
        body: { nombreRol: 'Recepcionista', updatedAt: '{{updatedAt}}' }, status: 409, code: 'ROL_DUPLICADO',
    }),
    peticion('409 · renombrar un rol base', 'PUT', '/roles/2', {
        body: { nombreRol: 'Recepción', updatedAt: '{{updatedAt}}' }, status: 409, code: 'ROL_BASE',
    }),
    peticion('409 · quitarle roles.* al ADMINISTRADOR (RN-25)', 'PUT', '/roles/1', {
        body: { nombreRol: 'ADMINISTRADOR', permisos: [31], updatedAt: '{{updatedAt}}' }, status: 409, code: 'PERMISO_PROTEGIDO',
    }),
], 'RF-ROL-03 · RF-ROL-04 · RF-ROL-05 · RN-01 · RN-25');

const hu08y10 = carpeta('HU-08 / HU-10 · Asignar y listar permisos del rol', [
    peticion('200 · reemplazar permisos', 'PUT', '/roles/{{idRol}}/permisos', {
        body: { permisos: [31, 32, 21] },
        status: 200,
        tests: [`pm.test('3 permisos en 2 módulos', () => { const d = pm.response.json().data; pm.expect(d.map(g => g.modulo)).to.eql(['citas', 'pacientes']); });`],
    }),
    peticion('422 · sin ningún permiso', 'PUT', '/roles/{{idRol}}/permisos', { body: { permisos: [] }, status: 422, code: 'VALIDACION' }),
    peticion('409 · ADMINISTRADOR sin roles.* (RN-25)', 'PUT', '/roles/1/permisos', {
        body: { permisos: [31] }, status: 409, code: 'PERMISO_PROTEGIDO',
    }),
    peticion('200 · permisos del rol agrupados (HU-10)', 'GET', '/roles/{{idRol}}/permisos', {
        status: 200,
        tests: [`pm.test('agrupados por módulo', () => pm.expect(pm.response.json().data[0]).to.have.keys('modulo', 'permisos'));`],
    }),
], 'RF-ROL-14 · RF-ROL-15 · RF-ROL-18 · RN-02 · RN-25');

const hu09 = carpeta('HU-09 · Retirar un permiso', [
    peticion('200 · retirar pacientes.ver', 'DELETE', '/roles/{{idRol}}/permisos/21', {
        status: 200,
        tests: [`pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));`],
    }),
    peticion('404 · permiso no asignado', 'DELETE', '/roles/{{idRol}}/permisos/40', { status: 404, code: 'PERMISO_NO_ASIGNADO' }),
    peticion('409 · roles.ver del ADMINISTRADOR (RN-25)', 'DELETE', '/roles/1/permisos/1', { status: 409, code: 'PERMISO_PROTEGIDO' }),
    peticion('200 · retirar citas.crear', 'DELETE', '/roles/{{idRol}}/permisos/32', { status: 200 }),
    peticion('409 · retirar el último permiso (RN-02)', 'DELETE', '/roles/{{idRol}}/permisos/31', { status: 409, code: 'ULTIMO_PERMISO' }),
], 'RF-ROL-16 · RF-ROL-17 · RN-02 · RN-25');

const hu06 = carpeta('HU-06 · Cambiar el estado', [
    peticion('409 · inactivar un rol base', 'PATCH', '/roles/2/estado', { body: { estado: 'INACTIVO' }, status: 409, code: 'ROL_BASE' }),
    peticion('200 · inactivar el rol', 'PATCH', '/roles/{{idRol}}/estado', {
        body: { estado: 'inactivo' },
        status: 200,
        tests: [`pm.test('rol INACTIVO', () => pm.expect(pm.response.json().data.rol.estado).to.eql('INACTIVO'));`,
            `pm.collectionVariables.set('updatedAt', pm.response.json().data.rol.updatedAt);`],
    }),
    peticion('409 · mismo estado', 'PATCH', '/roles/{{idRol}}/estado', { body: { estado: 'INACTIVO' }, status: 409, code: 'MISMO_ESTADO' }),
    peticion('409 · editar un rol inactivo', 'PUT', '/roles/{{idRol}}', {
        body: { nombreRol: 'Higienista oral', updatedAt: '{{updatedAt}}' }, status: 409, code: 'ROL_INACTIVO',
    }),
    peticion('422 · estado inválido', 'PATCH', '/roles/{{idRol}}/estado', { body: { estado: 'PAUSADO' }, status: 422, code: 'VALIDACION' }),
    peticion('200 · activar el rol', 'PATCH', '/roles/{{idRol}}/estado', {
        body: { estado: 'ACTIVO' }, status: 200,
        tests: [`pm.test('rol ACTIVO', () => pm.expect(pm.response.json().data.rol.estado).to.eql('ACTIVO'));`],
    }),
], 'RF-ROL-09 · RF-ROL-10 · RF-ROL-11 · RN-01 · RN-03');

const hu07 = carpeta('HU-07 · Eliminar un rol', [
    peticion('409 · eliminar un rol base', 'DELETE', '/roles/1', { status: 409, code: 'ROL_BASE' }),
    peticion('200 · eliminar el rol sin usuarios', 'DELETE', '/roles/{{idRol}}', {
        status: 200,
        tests: [`pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));`],
    }),
    peticion('404 · ya no existe', 'DELETE', '/roles/{{idRol}}', { status: 404, code: 'ROL_NO_EXISTE' }),
], 'RF-ROL-12 · RF-ROL-13 · RN-01. El 409 ROL_CON_USUARIOS se prueba en la carpeta 002 (necesita asignar usuarios al rol).');

// ------------------------------------------------------------------ 002 - Gestión de Usuarios
const NUEVO_USUARIO = {
    nombre: 'Valentina',
    apellido: 'Ríos',
    correo: 'Valentina.Rios@gmail.com',
    tipoDocumento: 'CC',
    numeroDocumento: '1040555001',
    celular: '3105550001',
    direccion: 'Calle 5 # 6-07',
    ciudad: 'Rionegro',
    idRol: 3,
    contrasena: 'Segura2026',
};
const ADMIN_SEMILLA = {
    nombre: 'Laura', apellido: 'Gómez', correo: 'admin@dentalcare.com', tipoDocumento: 'CC', numeroDocumento: '1010101001',
    celular: '3009990001', direccion: 'Carrera 50 # 49-20', ciudad: 'Rionegro', idRol: 1,
};
const SOFIA_SEMILLA = {
    nombre: 'Sofía', apellido: 'López', correo: 'dra.sofia@dentalcare.com', tipoDocumento: 'CC', numeroDocumento: '1010101004',
    celular: '3009990004', direccion: 'Calle 43 # 55-08', ciudad: 'Rionegro', idRol: 3,
};
const PACIENTE_SEMILLA = {
    nombre: 'Andrés', apellido: 'Galvis', correo: 'andres.galvis@gmail.com', tipoDocumento: 'CC', numeroDocumento: '1036000101',
    celular: '3001110001', direccion: 'Calle 10 # 43-12', ciudad: 'Rionegro',
};
const EDICION_NUEVO = { ...NUEVO_USUARIO, contrasena: undefined };
const sinContrasena = "pm.test('sin datos de autenticación', () => pm.expect(pm.response.text()).to.not.match(/contrasena|password|\\$2[aby]\\$/i));";

const u_seguridad = carpeta('Seguridad (401 · 403)', [
    peticion('401 · sin token', 'GET', '/usuarios', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
    peticion('403 · paciente sin usuarios.ver', 'GET', '/usuarios', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · recepcionista sin usuarios.crear', 'POST', '/usuarios', {
        auth: 'recepcion', body: NUEVO_USUARIO, status: 403, code: 'SIN_PERMISO',
    }),
], 'RNF-SEG-04 · permisos por actor (research R-02)');

const u_hu11 = carpeta('HU-11 · Registrar un usuario', [
    peticion('201 · registrar Valentina (especialista)', 'POST', '/usuarios', {
        body: NUEVO_USUARIO,
        status: 201,
        tests: [
            datos,
            "pm.test('activo, correo en minúsculas', () => { pm.expect(d.estado).to.eql('ACTIVO'); pm.expect(d.correo).to.eql('valentina.rios@gmail.com'); });",
            sinContrasena,
            "pm.collectionVariables.set('idUsuario', d.idUsuario);",
            "pm.collectionVariables.set('updatedAtUsuario', d.updatedAt);",
        ],
    }),
    peticion('409 · correo y documento ya registrados', 'POST', '/usuarios', {
        body: { ...NUEVO_USUARIO, correo: 'ADMIN@dentalcare.com', numeroDocumento: '1036000101', celular: '3229998888' },
        status: 409, code: 'DUPLICADO',
        tests: ["pm.test('indica cuáles', () => pm.expect(Object.keys(pm.response.json().error.details).sort()).to.eql(['correo', 'numeroDocumento']));"],
    }),
    peticion('422 · campos vacíos y sin rol', 'POST', '/usuarios', {
        body: { nombre: 'Sin datos' }, status: 422, code: 'VALIDACION',
        tests: ["pm.test('señala idRol y contrasena', () => pm.expect(pm.response.json().error.details).to.include.keys('idRol', 'contrasena'));"],
    }),
    peticion('422 · contraseña sin mayúscula ni número', 'POST', '/usuarios', {
        body: { ...NUEVO_USUARIO, correo: 'otra@x.co', numeroDocumento: '55555', celular: '3101112222', contrasena: 'debilsiempre' },
        status: 422, code: 'VALIDACION',
    }),
], 'RF-USR-01 · RF-USR-02 · RN-04');

const u_hu12y13 = carpeta('HU-12 / HU-13 · Listar y buscar usuarios', [
    peticion('200 · listado (recepcionista)', 'GET', '/usuarios', {
        auth: 'recepcion', status: 200,
        tests: [
            "pm.test('7 usuarios paginados', () => pm.expect(pm.response.json().meta).to.eql({ page: 1, limit: 10, total: 7 }));",
            sinContrasena,
        ],
    }),
    peticion('200 · página 2 de 4 en 4', 'GET', '/usuarios?page=2&limit=4', {
        status: 200,
        tests: ["pm.test('3 filas', () => pm.expect(pm.response.json().data).to.have.lengthOf(3));"],
    }),
    peticion('200 · buscar «1036»', 'GET', '/usuarios?q=1036', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('solo los 2 pacientes', () => pm.expect(pm.response.json().data.map(u => u.idUsuario).sort()).to.eql([16, 17]));"],
    }),
    peticion('200 · filtrar inactivos', 'GET', '/usuarios?estado=inactivo', {
        status: 200,
        tests: ["pm.test('solo Sofía', () => pm.expect(pm.response.json().data.map(u => u.idUsuario)).to.eql([4]));"],
    }),
    peticion('200 · sin coincidencias', 'GET', '/usuarios?q=zzz', {
        status: 200,
        tests: ["pm.test('data vacía y total 0', () => { const b = pm.response.json(); pm.expect(b.data).to.eql([]); pm.expect(b.meta.total).to.eql(0); });"],
    }),
    peticion('422 · estado inválido', 'GET', '/usuarios?estado=borrado', { status: 422, code: 'VALIDACION' }),
], 'RF-USR-03 · RF-USR-04');

const u_hu14 = carpeta('HU-14 · Detalle de un usuario', [
    peticion('200 · detalle sin contraseña', 'GET', '/usuarios/{{idUsuario}}', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('trae datos personales y rol', () => pm.expect(d).to.include.keys('numeroDocumento', 'celular', 'direccion', 'ciudad', 'nombreRol'));", sinContrasena],
    }),
    peticion('404 · usuario inexistente', 'GET', '/usuarios/999', { status: 404, code: 'USUARIO_NO_EXISTE' }),
    peticion('422 · id no numérico', 'GET', '/usuarios/abc', { status: 422, code: 'VALIDACION' }),
], 'RF-USR-05');

const u_hu15 = carpeta('HU-15 · Editar un usuario', [
    peticion('200 · cambiar celular y ciudad', 'PUT', '/usuarios/{{idUsuario}}', {
        auth: 'recepcion',
        body: { ...EDICION_NUEVO, celular: '3125550099', ciudad: 'Medellín', updatedAt: '{{updatedAtUsuario}}' },
        status: 200,
        tests: [
            datos,
            "pm.test('datos actualizados', () => { pm.expect(d.celular).to.eql('3125550099'); pm.expect(d.ciudad).to.eql('Medellín'); });",
            "pm.collectionVariables.set('updatedAtUsuarioViejo', pm.collectionVariables.get('updatedAtUsuario'));",
            "pm.collectionVariables.set('updatedAtUsuario', d.updatedAt);",
        ],
    }),
    peticion('409 · formulario desactualizado', 'PUT', '/usuarios/{{idUsuario}}', {
        body: { ...EDICION_NUEVO, ciudad: 'Guarne', updatedAt: '{{updatedAtUsuarioViejo}}' }, status: 409, code: 'DATOS_DESACTUALIZADOS',
    }),
    peticion('409 · correo de otro usuario', 'PUT', '/usuarios/{{idUsuario}}', {
        body: { ...EDICION_NUEVO, correo: 'admin@dentalcare.com', updatedAt: '{{updatedAtUsuario}}' }, status: 409, code: 'DUPLICADO',
    }),
    peticion('403 · recepcionista cambia el rol (RN-26)', 'PUT', '/usuarios/{{idUsuario}}', {
        auth: 'recepcion', body: { ...EDICION_NUEVO, idRol: 1, updatedAt: '{{updatedAtUsuario}}' }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('409 · quitarle el rol al único administrador (RN-27)', 'PUT', '/usuarios/1', {
        body: { ...ADMIN_SEMILLA, idRol: 2, updatedAt: '{{updatedAtUsuario}}' }, status: 409, code: 'ULTIMO_ADMINISTRADOR',
    }),
    peticion('409 · editar un usuario inactivo', 'PUT', '/usuarios/4', {
        body: { ...SOFIA_SEMILLA, updatedAt: '{{updatedAtUsuario}}' }, status: 409, code: 'USUARIO_INACTIVO',
    }),
    peticion('422 · campo vacío', 'PUT', '/usuarios/{{idUsuario}}', {
        body: { ...EDICION_NUEVO, apellido: '', updatedAt: '{{updatedAtUsuario}}' }, status: 422, code: 'VALIDACION',
    }),
], 'RF-USR-06 · RF-USR-07 · RN-04 · RN-05 · RN-26 · RN-27');

const u_hu16 = carpeta('HU-16 · Cambiar el estado', [
    // Desde la spec 008 Roberto tiene citas futuras (no se puede inactivar sin reasignarlas): se usa a Valentina,
    // la especialista registrada en HU-11, con un token real de su login.
    peticion('200 · login de Valentina', 'POST', '/auth/login', {
        auth: null, body: { correo: 'valentina.rios@gmail.com', contrasena: 'Segura2026' }, status: 200,
        tests: ["pm.collectionVariables.set('tokenValentina', pm.response.json().data.token);"],
    }),
    peticion('200 · inactivar a Valentina (recepcionista)', 'PATCH', '/usuarios/{{idUsuario}}/estado', {
        auth: 'recepcion', body: { estado: 'inactivo' }, status: 200,
        tests: ["pm.test('INACTIVO', () => pm.expect(pm.response.json().data.estado).to.eql('INACTIVO'));"],
    }),
    peticion('401 · la inactivada ya no puede actuar (FR-009)', 'GET', '/usuarios/me', { auth: 'valentina', status: 401, code: 'SESION_INVALIDA' }),
    peticion('409 · mismo estado', 'PATCH', '/usuarios/{{idUsuario}}/estado', { body: { estado: 'INACTIVO' }, status: 409, code: 'MISMO_ESTADO' }),
    peticion('200 · reactivar a Valentina', 'PATCH', '/usuarios/{{idUsuario}}/estado', { auth: 'recepcion', body: { estado: 'ACTIVO' }, status: 200 }),
    peticion('200 · Valentina recupera el acceso', 'GET', '/usuarios/me', { auth: 'valentina', status: 200 }),
    peticion('409 · inactivar al único administrador (RN-27)', 'PATCH', '/usuarios/1/estado', {
        body: { estado: 'INACTIVO' }, status: 409, code: 'ULTIMO_ADMINISTRADOR',
    }),
    peticion('403 · recepcionista inactiva a un administrador (RN-26)', 'PATCH', '/usuarios/1/estado', {
        auth: 'recepcion', body: { estado: 'INACTIVO' }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('422 · estado inválido', 'PATCH', '/usuarios/3/estado', { body: { estado: 'PAUSADO' }, status: 422, code: 'VALIDACION' }),
], 'RF-USR-08 · RF-USR-09 · RN-26 · RN-27');

const u_hu18 = carpeta('HU-18 · Mi perfil', [
    peticion('200 · el paciente ve su perfil', 'GET', '/usuarios/me', {
        auth: 'paciente', status: 200,
        tests: [datos, "pm.test('es Andrés', () => pm.expect(d.idUsuario).to.eql(16));", "pm.collectionVariables.set('updatedAtPerfil', d.updatedAt);", sinContrasena],
    }),
    peticion('200 · edita celular y dirección; rol y estado no cambian', 'PUT', '/usuarios/me', {
        auth: 'paciente',
        body: { ...PACIENTE_SEMILLA, celular: '3135550016', direccion: 'Carrera 1 # 2-03', idRol: 1, estado: 'INACTIVO', updatedAt: '{{updatedAtPerfil}}' },
        status: 200,
        tests: [datos, "pm.test('sigue PACIENTE y ACTIVO', () => { pm.expect(d.idRol).to.eql(4); pm.expect(d.estado).to.eql('ACTIVO'); pm.expect(d.celular).to.eql('3135550016'); });"],
    }),
    peticion('422 · campo vacío', 'PUT', '/usuarios/me', {
        auth: 'paciente', body: { ...PACIENTE_SEMILLA, ciudad: '', updatedAt: '{{updatedAtPerfil}}' }, status: 422, code: 'VALIDACION',
    }),
], 'RF-USR-11');

const u_hu17 = carpeta('HU-17 · Eliminar un usuario', [
    peticion('409 · usuario activo', 'DELETE', '/usuarios/2', { status: 409, code: 'USUARIO_ACTIVO' }),
    peticion('403 · recepcionista sin usuarios.eliminar', 'DELETE', '/usuarios/4', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
    peticion('200 · eliminar a Sofía (inactiva, sin pendientes)', 'DELETE', '/usuarios/4', {
        status: 200,
        tests: ["pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));"],
    }),
    peticion('404 · ya no existe', 'DELETE', '/usuarios/4', { status: 404, code: 'USUARIO_NO_EXISTE' }),
], 'RF-USR-10 · RN-05');

const u_hu19 = carpeta('HU-19 · Reporte de usuarios', [
    peticion('200 · reporte con totales', 'GET', '/reportes/usuarios', {
        status: 200,
        tests: [
            datos,
            "pm.test('totales coherentes', () => { pm.expect(d.totales.total).to.eql(d.usuarios.length); pm.expect(d.totales.porEstado.ACTIVO + d.totales.porEstado.INACTIVO).to.eql(d.totales.total); });",
            sinContrasena,
        ],
    }),
    peticion('200 · filtrado por rol PACIENTE', 'GET', '/reportes/usuarios?rol=4', {
        status: 200,
        tests: ["pm.test('2 pacientes', () => pm.expect(pm.response.json().data.totales.total).to.eql(2));"],
    }),
    peticion('200 · exportar CSV dentro del sobre C3', 'GET', '/reportes/usuarios?formato=csv', {
        status: 200,
        tests: ["pm.test('CSV con BOM y encabezados', () => { const d = pm.response.json().data; pm.expect(d.tipoContenido).to.eql('text/csv;charset=utf-8'); pm.expect(d.contenido.startsWith('\\uFEFFNombre;Apellido;')).to.be.true; });"],
    }),
    peticion('422 · PDF (lo imprime el frontend)', 'GET', '/reportes/usuarios?formato=pdf', { status: 422, code: 'FORMATO_NO_SOPORTADO' }),
    peticion('403 · recepcionista', 'GET', '/reportes/usuarios', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
], 'RF-USR-12');

const u_roles = carpeta('Integración con la spec 001', [
    peticion('201 · asignar un usuario al rol AUXILIAR', 'POST', '/usuarios', {
        body: { ...NUEVO_USUARIO, correo: 'auxiliar@dentalcare.com', numeroDocumento: '1040555002', celular: '3105550002', idRol: 5 },
        status: 201,
    }),
    peticion('409 · eliminar un rol con usuarios (RN-03)', 'DELETE', '/roles/5', { status: 409, code: 'ROL_CON_USUARIOS' }),
], 'Cierra el escenario HU-07 esc. 2 de la spec 001 en Postman.');

// ------------------------------------------------------------------ 003 - Gestión de Acceso
const REGISTRO = {
    nombre: 'Mariana', apellido: 'Zapata', correo: 'mariana.zapata@outlook.com', tipoDocumento: 'CC', numeroDocumento: '1036000108',
    celular: '3001110008', direccion: 'Calle 30 # 40-50', ciudad: 'Rionegro', contrasena: 'Paciente2026*', confirmacion: 'Paciente2026*',
    autorizaDatosSensibles: true,
};
const MENSAJE_RECUPERACION = 'Si el correo corresponde a una cuenta activa, recibirá un enlace para restablecer la contraseña';
const loginCorrecto = (correo, contrasena, variable) => peticion(`200 · login de ${correo}`, 'POST', '/auth/login', {
    auth: null, body: { correo, contrasena }, status: 200,
    tests: [
        datos,
        "pm.test('token y usuario con permisos', () => { pm.expect(d.token).to.be.a('string'); pm.expect(d.usuario.permisos).to.be.an('array'); });",
        sinContrasena,
        `pm.collectionVariables.set('${variable}', d.token);`,
    ],
});
const loginFallido = (titulo, correo) => peticion(titulo, 'POST', '/auth/login', {
    auth: null, body: { correo, contrasena: 'Equivocada2026' }, status: 401, code: 'CREDENCIALES_INVALIDAS',
    tests: ["pm.test('mensaje de la spec', () => pm.expect(pm.response.json().error.message).to.eql('Correo o contraseña incorrectos'));"],
});

const a_hu20 = carpeta('HU-20 · Iniciar sesión', [
    peticion('422 · sin correo ni contraseña', 'POST', '/auth/login', { auth: null, body: {}, status: 422, code: 'VALIDACION' }),
    loginFallido('401 · contraseña incorrecta', 'andres.galvis@gmail.com'),
    loginFallido('401 · correo inexistente (mismo mensaje)', 'nadie@dentalcare.com'),
    {
        ...loginCorrecto('admin@dentalcare.com', 'Admin2026*', 'tokenLogin'),
        name: '200 · login del administrador',
    },
    peticion('200 · el token del login funciona', 'GET', '/usuarios/me', {
        auth: 'login', status: 200,
        tests: ["pm.test('es el administrador', () => pm.expect(pm.response.json().data.idUsuario).to.eql(1));"],
    }),
], 'RF-ACC-01 · RF-ACC-02 · RNF-SEG-02');

const a_bloqueo = carpeta('HU-20 esc. 4 · Bloqueo por intentos (429)', [
    ...[1, 2, 3, 4, 5].map((n) => loginFallido(`401 · intento fallido ${n} de 5`, 'carolina.villa@hotmail.com')),
    peticion('429 · bloqueado aun con la contraseña correcta', 'POST', '/auth/login', {
        auth: null, body: { correo: 'carolina.villa@hotmail.com', contrasena: 'Paciente2026*' }, status: 429, code: 'CUENTA_BLOQUEADA',
        tests: [
            "pm.test('Retry-After de hasta 15 min', () => { const s = Number(pm.response.headers.get('Retry-After')); pm.expect(s).to.be.above(0); pm.expect(s).to.be.at.most(900); });",
            "pm.test('details.minutos', () => pm.expect(pm.response.json().error.details.minutos).to.eql(15));",
        ],
    }),
], 'RF-ACC-03 · RNF-SEG-05 · 5 fallos en 15 min bloquean el correo 15 min');

const a_hu21 = carpeta('HU-21 · Crear mi cuenta como paciente', [
    peticion('201 · registro de Mariana', 'POST', '/auth/registro', {
        auth: null, body: { ...REGISTRO, idRol: 1 }, status: 201,
        tests: [
            datos,
            "pm.test('rol PACIENTE (el idRol enviado se ignora) y ficha con autorización', () => { pm.expect(d.usuario.nombreRol).to.eql('PACIENTE'); pm.expect(d.paciente.autorizaDatosSensibles).to.be.true; });",
            sinContrasena,
            "pm.collectionVariables.set('idRegistrado', d.usuario.idUsuario);",
        ],
    }),
    peticion('409 · correo y documento ya registrados', 'POST', '/auth/registro', {
        auth: null, body: REGISTRO, status: 409, code: 'DUPLICADO',
    }),
    peticion('422 · contraseña sin mayúscula (RN-06)', 'POST', '/auth/registro', {
        auth: null, body: { ...REGISTRO, correo: 'otra@x.co', contrasena: 'sinmayuscula2026', confirmacion: 'sinmayuscula2026' },
        status: 422, code: 'VALIDACION',
        tests: ["pm.test('indica la regla', () => pm.expect(pm.response.json().error.details).to.have.property('contrasena'));"],
    }),
    peticion('422 · sin autorización de datos sensibles (Ley 1581)', 'POST', '/auth/registro', {
        auth: null, body: { ...REGISTRO, correo: 'otra@x.co', autorizaDatosSensibles: false }, status: 422, code: 'VALIDACION',
        tests: ["pm.test('señala la autorización', () => pm.expect(pm.response.json().error.details).to.have.property('autorizaDatosSensibles'));"],
    }),
    loginCorrecto('mariana.zapata@outlook.com', 'Paciente2026*', 'tokenNuevo'),
], 'RF-ACC-04 · RF-ACC-05 · RF-ACC-06 · RN-06. El esc. 4 (vincular con la ficha de recepción) es de la spec 006.');

const a_inactiva = carpeta('HU-20 esc. 3 · Cuenta inactiva', [
    peticion('200 · el administrador inactiva a Mariana', 'PATCH', '/usuarios/{{idRegistrado}}/estado', { body: { estado: 'INACTIVO' }, status: 200 }),
    peticion('403 · login con la cuenta inactiva', 'POST', '/auth/login', {
        auth: null, body: { correo: 'mariana.zapata@outlook.com', contrasena: 'Paciente2026*' }, status: 403, code: 'CUENTA_INACTIVA',
        tests: ["pm.test('mensaje de la spec', () => pm.expect(pm.response.json().error.message).to.eql('Su cuenta está inactiva. Comuníquese con el consultorio'));"],
    }),
    peticion('200 · el administrador la reactiva', 'PATCH', '/usuarios/{{idRegistrado}}/estado', { body: { estado: 'ACTIVO' }, status: 200 }),
], 'RF-ACC-02');

const a_hu23 = carpeta('HU-23 · Recuperar mi contraseña', [
    peticion('200 · solicitar enlace (respuesta genérica, sin token)', 'POST', '/auth/recuperar', {
        auth: null, body: { correo: 'mariana.zapata@outlook.com' }, status: 200,
        tests: [
            `pm.test('mensaje genérico', () => pm.expect(pm.response.json().data).to.eql({ mensaje: '${MENSAJE_RECUPERACION}' }));`,
            "pm.test('el token no viaja en la respuesta', () => pm.expect(pm.response.text()).to.not.include('token='));",
        ],
    }),
    peticion('200 · correo inexistente: la misma respuesta', 'POST', '/auth/recuperar', {
        auth: null, body: { correo: 'nadie@dentalcare.com' }, status: 200,
        tests: [`pm.test('mensaje genérico', () => pm.expect(pm.response.json().data.mensaje).to.eql('${MENSAJE_RECUPERACION}'));`],
    }),
    peticion('409 · enlace inválido', 'POST', '/auth/restablecer', {
        auth: null, body: { token: 'enlace-que-no-existe', contrasena: 'Nueva2026', confirmacion: 'Nueva2026' }, status: 409, code: 'ENLACE_INVALIDO',
    }),
    peticion('422 · la confirmación no coincide', 'POST', '/auth/restablecer', {
        auth: null, body: { token: 'cualquiera', contrasena: 'Nueva2026', confirmacion: 'Otra2026' }, status: 422, code: 'VALIDACION',
    }),
], 'RF-ACC-08 · RF-ACC-09 · RN-06. El token solo llega por correo: el restablecimiento exitoso, el enlace usado y el vencido (ENLACE_USADO / ENLACE_VENCIDO) se prueban en Jest leyendo la bandeja de correo.');

const a_hu22 = carpeta('HU-22 · Cerrar sesión', [
    peticion('200 · cerrar sesión', 'POST', '/auth/logout', {
        auth: 'nuevo', status: 200,
        tests: ["pm.test('data = { sesionCerrada: true }', () => pm.expect(pm.response.json().data).to.eql({ sesionCerrada: true }));"],
    }),
    peticion('401 · el mismo token ya no sirve', 'GET', '/usuarios/me', { auth: 'nuevo', status: 401, code: 'SESION_CERRADA' }),
    peticion('401 · logout sin token', 'POST', '/auth/logout', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
], 'RF-ACC-07 · RNF-SEG-03. Va al final: invalida todas las sesiones de ese usuario.');

// ------------------------------------------------------------------ 007 - Tratamientos
const RESINA = { nombre: 'Resina en una superficie', precio: 120000, descripcion: 'Resina fotocurable en una cara', duracionMin: 45 };
const EDICION_RESINA = (extra) => ({ ...RESINA, updatedAt: '{{updatedAtTratamiento}}', ...extra });
const nombresTratamientos = (esperados) =>
    `pm.test('tratamientos: ${esperados.join(', ')}', () => pm.expect(pm.response.json().data.map(t => t.nombre)).to.eql(${JSON.stringify(esperados)}));`;

const t_seguridad = carpeta('Seguridad (401 · 403)', [
    peticion('401 · sin token', 'GET', '/tratamientos', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
    peticion('403 · paciente sin tratamientos.ver', 'GET', '/tratamientos', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · recepcionista sin tratamientos.crear', 'POST', '/tratamientos', { auth: 'recepcion', body: RESINA, status: 403, code: 'SIN_PERMISO' }),
], 'Permisos por actor (research R-05): la recepción solo consulta.');

const t_hu50 = carpeta('HU-50 · Crear un tratamiento', [
    peticion('201 · «Resina en una superficie», $ 120.000, 45 min', 'POST', '/tratamientos', {
        body: RESINA, status: 201,
        tests: [
            datos,
            "pm.test('activo y con precio numérico', () => { pm.expect(d.estado).to.eql('ACTIVO'); pm.expect(d.precio).to.eql(120000); });",
            "pm.collectionVariables.set('idTratamiento', d.idTratamiento);",
            "pm.collectionVariables.set('updatedAtTratamiento', d.updatedAt);",
        ],
    }),
    peticion('409 · nombre ya registrado (sin importar mayúsculas)', 'POST', '/tratamientos', {
        body: { ...RESINA, nombre: 'RESINA EN UNA SUPERFICIE' }, status: 409, code: 'TRATAMIENTO_DUPLICADO',
    }),
    peticion('422 · precio menor a $ 1.000 (RN-12)', 'POST', '/tratamientos', {
        body: { ...RESINA, nombre: 'Sellante', precio: 999 }, status: 422, code: 'VALIDACION',
        tests: ["pm.test('señala el precio', () => pm.expect(pm.response.json().error.details).to.have.property('precio'));"],
    }),
    peticion('422 · duración fuera de 15–240 min', 'POST', '/tratamientos', {
        body: { ...RESINA, nombre: 'Cirugía larga', duracionMin: 300 }, status: 422, code: 'VALIDACION',
    }),
], 'RF-TRT-01 · RF-TRT-02 · RN-12');

const t_hu54y55 = carpeta('HU-54 / HU-55 · Listar y buscar', [
    peticion('200 · listado (recepcionista)', 'GET', '/tratamientos', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('7 tratamientos paginados', () => pm.expect(pm.response.json().meta).to.eql({ page: 1, limit: 10, total: 7 }));"],
    }),
    peticion('200 · solo inactivos', 'GET', '/tratamientos?estado=inactivo', { status: 200, tests: [nombresTratamientos(['Blanqueamiento en consultorio'])] }),
    peticion('200 · detalle para editar', 'GET', '/tratamientos/{{idTratamiento}}', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('datos actuales', () => pm.expect(pm.response.json().data.nombre).to.eql('Resina en una superficie'));"],
    }),
    peticion('200 · «resina» hasta $ 200.000', 'GET', '/tratamientos?q=resina&precioMax=200000', {
        auth: 'recepcion', status: 200, tests: [nombresTratamientos(['Resina en una superficie', 'Resina estética'])],
    }),
    peticion('200 · rango sin resultados', 'GET', '/tratamientos?precioMin=2000000', {
        status: 200,
        tests: ["pm.test('data vacía y total 0', () => { const b = pm.response.json(); pm.expect(b.data).to.eql([]); pm.expect(b.meta.total).to.eql(0); });"],
    }),
    peticion('422 · precioMin mayor que precioMax', 'GET', '/tratamientos?precioMin=300000&precioMax=100000', { status: 422, code: 'VALIDACION' }),
    peticion('404 · tratamiento inexistente', 'GET', '/tratamientos/999', { status: 404, code: 'TRATAMIENTO_NO_EXISTE' }),
    peticion('422 · id no numérico', 'GET', '/tratamientos/abc', { status: 422, code: 'VALIDACION' }),
], 'RF-TRT-06 · RF-TRT-07');

const t_hu51 = carpeta('HU-51 · Editar un tratamiento', [
    peticion('200 · nuevo precio con la versión leída', 'PUT', '/tratamientos/{{idTratamiento}}', {
        body: EDICION_RESINA({ precio: 125000 }), status: 200,
        tests: [
            datos,
            "pm.test('precio actualizado', () => pm.expect(d.precio).to.eql(125000));",
            "pm.collectionVariables.set('updatedAtTratamientoViejo', pm.collectionVariables.get('updatedAtTratamiento'));",
            "pm.collectionVariables.set('updatedAtTratamiento', d.updatedAt);",
        ],
    }),
    peticion('409 · formulario desactualizado', 'PUT', '/tratamientos/{{idTratamiento}}', {
        body: { ...RESINA, precio: 130000, updatedAt: '{{updatedAtTratamientoViejo}}' }, status: 409, code: 'DATOS_DESACTUALIZADOS',
    }),
    peticion('409 · nombre de otro tratamiento', 'PUT', '/tratamientos/{{idTratamiento}}', {
        body: EDICION_RESINA({ nombre: 'Resina estética' }), status: 409, code: 'TRATAMIENTO_DUPLICADO',
    }),
    peticion('422 · precio menor a $ 1.000', 'PUT', '/tratamientos/{{idTratamiento}}', {
        body: EDICION_RESINA({ precio: 500 }), status: 422, code: 'VALIDACION',
    }),
], 'RF-TRT-03 · RN-12');

const t_hu52 = carpeta('HU-52 · Cambiar el estado', [
    peticion('200 · desactivar', 'PATCH', '/tratamientos/{{idTratamiento}}/estado', {
        body: { estado: 'inactivo' }, status: 200,
        tests: ["pm.test('INACTIVO', () => pm.expect(pm.response.json().data.estado).to.eql('INACTIVO'));"],
    }),
    peticion('409 · mismo estado', 'PATCH', '/tratamientos/{{idTratamiento}}/estado', { body: { estado: 'INACTIVO' }, status: 409, code: 'MISMO_ESTADO' }),
    peticion('200 · activar el blanqueamiento', 'PATCH', '/tratamientos/6/estado', {
        body: { estado: 'ACTIVO' }, status: 200,
        tests: ["pm.test('ACTIVO', () => pm.expect(pm.response.json().data.estado).to.eql('ACTIVO'));"],
    }),
], 'RF-TRT-04 · RN-12');

const t_hu53 = carpeta('HU-53 · Eliminar un tratamiento', [
    peticion('403 · recepcionista sin tratamientos.eliminar', 'DELETE', '/tratamientos/{{idTratamiento}}', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
    peticion('200 · eliminar uno nunca usado', 'DELETE', '/tratamientos/{{idTratamiento}}', {
        status: 200,
        tests: ["pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));"],
    }),
    peticion('404 · ya no existe', 'DELETE', '/tratamientos/{{idTratamiento}}', { status: 404, code: 'TRATAMIENTO_NO_EXISTE' }),
], 'RF-TRT-05 · RN-13. El 409 TRATAMIENTO_EN_USO por cobros se prueba en la carpeta 010 (DELETE /tratamientos/5) y en Jest.');

// ------------------------------------------------------------------ 008 - Citas
// Fechas dinámicas (pre-request de la carpeta): {{fechaCita}} = miércoles hábil a 14 días o más
// (un miércoles solo es festivo en fecha fija: la Ley Emiliani mueve los demás al lunes) y {{fechaNavidad}}.
const fechasCitas = [
    '(() => {',
    "const iso = (d) => d.toISOString().slice(0, 10);",
    "const fijos = ['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'];",
    'const hoy = new Date(Date.now() - 5 * 3600 * 1000); // hora de Bogotá',
    'const d = new Date(hoy.getTime()); d.setUTCDate(d.getUTCDate() + 14);',
    'while (d.getUTCDay() !== 3 || fijos.includes(iso(d).slice(5))) d.setUTCDate(d.getUTCDate() + 1);',
    "pm.collectionVariables.set('fechaCita', iso(d));",
    "const anio = hoy.getUTCFullYear() + (iso(hoy).slice(5) >= '12-25' ? 1 : 0);",
    "pm.collectionVariables.set('fechaNavidad', anio + '-12-25');",
    '})();',
];
const NUEVA_CITA = (extra = {}) => ({ idPaciente: 1, idEspecialista: 1, fecha: '{{fechaCita}}', horaInicio: '09:00', tratamientos: [2], descripcion: 'Control semestral', ...extra });
const soloDeEspecialista = "pm.test('solo citas del especialista 1', () => pm.expect(pm.response.json().data.every((c) => c.especialista.idEspecialista === 1)).to.eql(true));";

const c_festivos = carpeta('FR-027 · Calendario de festivos', [
    peticion('200 · festivos de 2026 (incluye Navidad)', 'GET', '/citas/festivos?anio=2026', {
        auth: 'recepcion', status: 200,
        tests: [
            datos,
            "pm.test('al menos los 18 festivos de ley', () => pm.expect(d.festivos.length).to.be.at.least(18));",
            "pm.test('Navidad 2026-12-25', () => pm.expect(d.festivos).to.deep.include({ fecha: '2026-12-25', nombre: 'Navidad' }));",
            "pm.test('informa la fuente', () => pm.expect(['nager', 'cache', 'calculo-local']).to.include(d.fuente));",
        ],
    }),
    peticion('200 · un paciente también lo consulta', 'GET', '/citas/festivos', { auth: 'paciente', status: 200 }),
    peticion('422 · año fuera de 2000–2100', 'GET', '/citas/festivos?anio=1990', { status: 422, code: 'VALIDACION' }),
    peticion('401 · sin token', 'GET', '/citas/festivos', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
    peticion('200 · respaldo=local acepta el cálculo local (spec 013)', 'GET', '/citas/festivos?anio=2026&respaldo=local', {
        auth: 'recepcion', status: 200,
        tests: [
            datos,
            "pm.test('errorProveedor presente (null si el proveedor respondió)', () => pm.expect(d).to.have.property('errorProveedor'));",
        ],
    }),
    peticion('422 · respaldo con un valor no permitido (spec 013)', 'GET', '/citas/festivos?anio=2026&respaldo=siempre', { status: 422, code: 'VALIDACION' }),
], 'FR-027 · RN-28 · spec 013. En Newman (FESTIVOS_MODO=local) la fuente es calculo-local; con red y FESTIVOS_MODO=api, nager. '
    + 'Los 502 / 503 / 504 del proveedor se prueban en Jest con fetch simulado (tests/*/festivos*).');

const c_hu56 = carpeta('HU-56 · Agendar una cita', [
    peticion('200 · disponibilidad de Roberto (cada 15 min)', 'GET', '/especialistas/1/disponibilidad?fecha={{fechaCita}}&tratamiento=2', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('primer espacio 08:00–08:45', () => pm.expect(d[0]).to.eql({ fecha: pm.collectionVariables.get('fechaCita'), horaInicio: '08:00', horaFin: '08:45' }));"],
    }),
    peticion('201 · agendar (hora de fin propuesta)', 'POST', '/citas', {
        auth: 'recepcion', body: NUEVA_CITA(), status: 201,
        tests: [
            datos,
            "pm.test('PENDIENTE de 09:00 a 09:45', () => { pm.expect(d.estado).to.eql('PENDIENTE'); pm.expect(d.horaFin).to.eql('09:45'); });",
            "pm.test('precio vigente y total', () => { pm.expect(d.tratamientos[0].precio).to.eql(120000); pm.expect(d.total).to.eql(120000); });",
            "pm.collectionVariables.set('idCita', d.idCita);",
            "pm.collectionVariables.set('updatedAtCita', d.updatedAt);",
        ],
    }),
    peticion('409 · se cruza con otra cita del especialista', 'POST', '/citas', {
        auth: 'recepcion', body: NUEVA_CITA({ idPaciente: 2, horaInicio: '09:30' }), status: 409, code: 'CRUCE_ESPECIALISTA',
    }),
    peticion('409 · fuera del horario (entre franjas)', 'POST', '/citas', {
        auth: 'recepcion', body: NUEVA_CITA({ horaInicio: '12:30' }), status: 409, code: 'FUERA_DE_HORARIO',
        tests: ["pm.test('muestra las franjas del día', () => pm.expect(pm.response.json().error.details.franjas).to.have.length(2));"],
    }),
    peticion('422 · en un festivo (Navidad)', 'POST', '/citas', {
        auth: 'recepcion', body: NUEVA_CITA({ fecha: '{{fechaNavidad}}' }), status: 422, code: 'FECHA_FESTIVA',
        tests: ["pm.test('nombre del festivo', () => pm.expect(pm.response.json().error.details.fecha).to.eql('Es festivo: Navidad'));"],
    }),
    peticion('422 · sin tratamientos', 'POST', '/citas', {
        auth: 'recepcion', body: NUEVA_CITA({ tratamientos: [] }), status: 422, code: 'VALIDACION',
        tests: ["pm.test('details.tratamientos', () => pm.expect(pm.response.json().error.details).to.have.property('tratamientos'));"],
    }),
    peticion('404 · paciente inexistente', 'POST', '/citas', {
        auth: 'recepcion', body: NUEVA_CITA({ idPaciente: 999, horaInicio: '15:00' }), status: 404, code: 'PACIENTE_NO_EXISTE',
    }),
    peticion('403 · un paciente no usa el registro de recepción', 'POST', '/citas', {
        auth: 'paciente', body: NUEVA_CITA({ horaInicio: '15:00' }), status: 403, code: 'SIN_PERMISO',
    }),
], 'RF-CIT-01..04 · RN-14 · RN-28');

const c_hu57a59 = carpeta('HU-57 / HU-58 / HU-59 · Agenda, detalle y búsqueda', [
    peticion('200 · agenda del día', 'GET', '/citas?fecha={{fechaCita}}', {
        auth: 'recepcion', status: 200,
        tests: [
            "const c = pm.response.json().data.find((x) => x.idCita === Number(pm.collectionVariables.get('idCita')));",
            "pm.test('incluye la cita con acciones de pendiente', () => pm.expect(c.acciones).to.eql(['ver', 'editar', 'cambiar_estado', 'tratamientos']));",
            "pm.test('recordatorio PENDIENTE', () => pm.expect(c.recordatorio).to.eql('PENDIENTE'));",
        ],
    }),
    peticion('200 · buscar por documento del paciente', 'GET', '/citas?q=1036000101&estado=pendiente&desde={{fechaCita}}', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('solo de Andrés', () => pm.expect(pm.response.json().data.every((c) => c.paciente.idPaciente === 1)).to.eql(true));"],
    }),
    peticion('422 · estado inválido', 'GET', '/citas?estado=borrada', { auth: 'recepcion', status: 422, code: 'VALIDACION' }),
    peticion('200 · detalle con alertas y cobro', 'GET', '/citas/{{idCita}}', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('alertas, cobro y total', () => { pm.expect(d.alertas).to.be.an('array'); pm.expect(d.cobro).to.eql({ cobrada: false }); pm.expect(d.total).to.eql(120000); });"],
    }),
    peticion('404 · cita inexistente', 'GET', '/citas/9999', { auth: 'recepcion', status: 404, code: 'CITA_NO_EXISTE' }),
], 'RF-CIT-05..08 · RNF-SAF-01');

const c_hu60 = carpeta('HU-60 · Editar una cita', [
    peticion('200 · mover a las 10:00 con la versión leída', 'PUT', '/citas/{{idCita}}', {
        auth: 'recepcion', body: { fecha: '{{fechaCita}}', horaInicio: '10:00', descripcion: 'Control movido', updatedAt: '{{updatedAtCita}}' }, status: 200,
        tests: [
            datos,
            "pm.test('10:00 a 10:45', () => pm.expect([d.horaInicio, d.horaFin]).to.eql(['10:00', '10:45']));",
            "pm.collectionVariables.set('updatedAtCitaViejo', pm.collectionVariables.get('updatedAtCita'));",
            "pm.collectionVariables.set('updatedAtCita', d.updatedAt);",
        ],
    }),
    peticion('409 · formulario desactualizado', 'PUT', '/citas/{{idCita}}', {
        auth: 'recepcion', body: { fecha: '{{fechaCita}}', horaInicio: '11:00', updatedAt: '{{updatedAtCitaViejo}}' }, status: 409, code: 'DATOS_DESACTUALIZADOS',
    }),
    peticion('422 · mover a un festivo', 'PUT', '/citas/{{idCita}}', {
        auth: 'recepcion', body: { fecha: '{{fechaNavidad}}', horaInicio: '10:00', updatedAt: '{{updatedAtCita}}' }, status: 422, code: 'FECHA_FESTIVA',
    }),
], 'RF-CIT-09, RF-CIT-10 · RN-15 (la ventana de 48 h se prueba en Jest con reloj simulado)');

const c_hu63a65 = carpeta('HU-63 / HU-64 / HU-65 · Tratamientos de la cita', [
    peticion('200 · agregar Resina estética', 'POST', '/citas/{{idCita}}/tratamientos', {
        auth: 'recepcion', body: { tratamientos: [3] }, status: 200,
        tests: ["pm.test('total 210.000', () => pm.expect(pm.response.json().data.total).to.eql(210000));"],
    }),
    peticion('409 · ya está en la cita', 'POST', '/citas/{{idCita}}/tratamientos', {
        auth: 'recepcion', body: { tratamientos: [3] }, status: 409, code: 'TRATAMIENTO_REPETIDO',
    }),
    peticion('200 · tratamientos con precio y total', 'GET', '/citas/{{idCita}}/tratamientos', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('2 tratamientos, 210.000', () => { pm.expect(d.tratamientos).to.have.length(2); pm.expect(d.total).to.eql(210000); });"],
    }),
    peticion('200 · quitar la resina', 'DELETE', '/citas/{{idCita}}/tratamientos/3', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));"],
    }),
    peticion('409 · el único tratamiento no se quita', 'DELETE', '/citas/{{idCita}}/tratamientos/2', { auth: 'recepcion', status: 409, code: 'ULTIMO_TRATAMIENTO' }),
    peticion('404 · tratamiento no asignado', 'DELETE', '/citas/{{idCita}}/tratamientos/4', { auth: 'recepcion', status: 404, code: 'TRATAMIENTO_NO_ASIGNADO' }),
], 'RF-CIT-15..17 · RN-12 · RN-14');

const c_portales = carpeta('HU-66 / HU-67 · Mi agenda y mis citas', [
    peticion('200 · el especialista ve solo su agenda', 'GET', '/especialistas/me/citas?desde={{fechaCita}}&hasta={{fechaCita}}', {
        auth: 'especialista', status: 200, tests: [soloDeEspecialista],
    }),
    peticion('403 · la recepción no tiene agenda propia', 'GET', '/especialistas/me/citas', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
    peticion('200 · el paciente ve solo sus citas', 'GET', '/pacientes/me/citas', {
        auth: 'paciente', status: 200,
        tests: ["pm.test('solo del paciente 1', () => pm.expect(pm.response.json().data.every((c) => c.paciente.idPaciente === 1)).to.eql(true));"],
    }),
    peticion('403 · la cita de otro paciente', 'GET', '/citas/2', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
], 'RF-CIT-18, RF-CIT-19 · RNF-PRI-03');

const c_hu68y69 = carpeta('HU-68 / HU-69 · Solicitar, reprogramar y cancelar (paciente)', [
    peticion('200 · espacios libres por tratamiento', 'GET', '/disponibilidad?tratamiento=1&especialista=1&desde={{fechaCita}}&hasta={{fechaCita}}', {
        auth: 'paciente', status: 200,
        tests: ["pm.test('las 10:00 están ocupadas', () => pm.expect(pm.response.json().data.map((e) => e.horaInicio)).to.not.include('10:00'));"],
    }),
    peticion('422 · sin tratamiento', 'GET', '/disponibilidad?especialista=1', { auth: 'paciente', status: 422, code: 'VALIDACION' }),
    peticion('201 · solicitar a las 15:00', 'POST', '/pacientes/me/citas', {
        auth: 'paciente', body: { idEspecialista: 1, idTratamiento: 1, fecha: '{{fechaCita}}', horaInicio: '15:00' }, status: 201,
        tests: [
            datos,
            "pm.test('origen PACIENTE, 15:00 a 15:30', () => { pm.expect(d.origen).to.eql('PACIENTE'); pm.expect(d.horaFin).to.eql('15:30'); });",
            "pm.collectionVariables.set('idCitaPaciente', d.idCita);",
            "pm.collectionVariables.set('updatedAtCitaPaciente', d.updatedAt);",
        ],
    }),
    peticion('409 · espacio ocupado: ofrece alternativas', 'POST', '/pacientes/me/citas', {
        auth: 'paciente', body: { idEspecialista: 1, idTratamiento: 1, fecha: '{{fechaCita}}', horaInicio: '10:00' }, status: 409, code: 'CRUCE_ESPECIALISTA',
        tests: ["pm.test('details.alternativas', () => pm.expect(pm.response.json().error.details.alternativas.length).to.be.above(0));"],
    }),
    peticion('422 · solicitar en un festivo', 'POST', '/pacientes/me/citas', {
        auth: 'paciente', body: { idEspecialista: 1, idTratamiento: 1, fecha: '{{fechaNavidad}}', horaInicio: '09:00' }, status: 422, code: 'FECHA_FESTIVA',
    }),
    peticion('403 · la recepción no usa el portal', 'POST', '/pacientes/me/citas', {
        auth: 'recepcion', body: { idEspecialista: 1, idTratamiento: 1, fecha: '{{fechaCita}}', horaInicio: '16:00' }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('200 · reprogramar a las 16:00', 'PUT', '/pacientes/me/citas/{{idCitaPaciente}}', {
        auth: 'paciente', body: { fecha: '{{fechaCita}}', horaInicio: '16:00', updatedAt: '{{updatedAtCitaPaciente}}' }, status: 200,
        tests: ["pm.test('16:00 a 16:30', () => pm.expect(pm.response.json().data.horaFin).to.eql('16:30'));"],
    }),
    peticion('200 · cancelar con motivo', 'PATCH', '/pacientes/me/citas/{{idCitaPaciente}}/cancelacion', {
        auth: 'paciente', body: { motivo: 'Tengo un viaje de trabajo' }, status: 200,
        tests: ["pm.test('CANCELADA', () => pm.expect(pm.response.json().data.estado).to.eql('CANCELADA'));"],
    }),
    peticion('409 · ya está cancelada', 'PATCH', '/pacientes/me/citas/{{idCitaPaciente}}/cancelacion', {
        auth: 'paciente', body: { motivo: 'Otra vez' }, status: 409, code: 'CITA_NO_EDITABLE',
    }),
], 'RF-CIT-20..23 · RN-16 (la ventana de 24 h se prueba en Jest con reloj simulado) · RN-28');

const c_hu62y61 = carpeta('HU-62 / HU-61 · Estado y eliminación', [
    peticion('422 · cancelar sin motivo', 'PATCH', '/citas/{{idCita}}/estado', { auth: 'especialista', body: { estado: 'CANCELADA' }, status: 422, code: 'VALIDACION' }),
    peticion('200 · el especialista la marca REALIZADA', 'PATCH', '/citas/{{idCita}}/estado', {
        auth: 'especialista', body: { estado: 'realizada' }, status: 200,
        tests: ["pm.test('REALIZADA y solo ver', () => { const d = pm.response.json().data; pm.expect(d.estado).to.eql('REALIZADA'); pm.expect(d.acciones).to.eql(['ver']); });"],
    }),
    peticion('409 · ya no cambia de estado', 'PATCH', '/citas/{{idCita}}/estado', {
        auth: 'recepcion', body: { estado: 'CANCELADA', motivo: 'Por error' }, status: 409, code: 'CITA_NO_EDITABLE',
    }),
    peticion('409 · una cita pendiente no se elimina (sugiere cancelar)', 'DELETE', '/citas/1', {
        status: 409, code: 'CITA_PENDIENTE',
        tests: ["pm.test('sugerencia cancelar', () => pm.expect(pm.response.json().error.details).to.eql({ sugerencia: 'cancelar' }));"],
    }),
    peticion('409 · una cita realizada no se elimina', 'DELETE', '/citas/{{idCita}}', { status: 409, code: 'CITA_NO_ELIMINABLE' }),
    peticion('403 · recepcionista sin citas.eliminar', 'DELETE', '/citas/{{idCitaPaciente}}', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
    peticion('200 · eliminar la cita cancelada', 'DELETE', '/citas/{{idCitaPaciente}}', {
        status: 200,
        tests: ["pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));"],
    }),
    peticion('404 · ya no existe', 'GET', '/citas/{{idCitaPaciente}}', { status: 404, code: 'CITA_NO_EXISTE' }),
], 'RF-CIT-11..14 · RN-15');

const carpetaCitas = {
    ...carpeta('008 - Citas', [c_festivos, c_hu56, c_hu57a59, c_hu60, c_hu63a65, c_portales, c_hu68y69, c_hu62y61],
        'Spec 008 · HU-56..HU-70 · contratos: specs/008-citas/contracts/citas.api.md e integracion-004-005-006.md. ' +
        'Fechas dinámicas: {{fechaCita}} (miércoles hábil a 14 días o más) y {{fechaNavidad}}. El recordatorio (HU-70) se prueba en Jest.'),
    event: [{ listen: 'prerequest', script: { type: 'text/javascript', exec: fechasCitas } }],
};

// ------------------------------------------------------------------ 010 - Cobros y planes de pago
// Corre después de la 008: usa la cita {{idCita}} que esa carpeta dejó REALIZADA y la semilla
// (CB-000001..CB-000005; el siguiente número es CB-000006). Fechas relativas a hoy (Bogotá).
const fechasCobros = [
    '(() => {',
    "const iso = (d) => d.toISOString().slice(0, 10);",
    'const hoy = new Date(Date.now() - 5 * 3600 * 1000); // hora de Bogotá',
    'const primera = new Date(hoy.getTime()); primera.setUTCDate(primera.getUTCDate() + 20);',
    "pm.collectionVariables.set('fechaPrimeraCuota', iso(primera));",
    '})();',
];

/** Petición de un PDF: sin las pruebas de JSON (la de C3 de la colección también lo omite). */
function peticionPdf(nombre, ruta, { auth = 'recepcion', contiene = [] } = {}) {
    const exec = [
        "pm.test('HTTP 200', () => pm.response.to.have.status(200));",
        "pm.test('application/pdf', () => pm.expect(pm.response.headers.get('Content-Type')).to.eql('application/pdf'));",
        "pm.test('empieza por %PDF-1.4', () => pm.expect(pm.response.text().slice(0, 8)).to.eql('%PDF-1.4'));",
        ...contiene.map((t) => `pm.test('contiene «${t}»', () => pm.expect(pm.response.text()).to.include('${t}'));`),
    ];
    return {
        name: nombre,
        request: { method: 'GET', header: [{ key: 'Authorization', value: `Bearer ${TOKENS[auth]}` }], url: `{{baseUrl}}${ruta}` },
        event: [{ listen: 'test', script: { type: 'text/javascript', exec } }],
    };
}

const EJEMPLO_PLAN = {
    idPaciente: 2, descuento: 30000, formaPago: 'PLAN_PAGO',
    tratamientos: [{ idTratamiento: 5 }, { idTratamiento: 4, cantidad: 2 }, { idTratamiento: 3, cantidad: 2 }, { idTratamiento: 1 }],
};
const CONTADO = (extra = {}) => ({ idPaciente: 1, tratamientos: [{ idTratamiento: 3 }], formaPago: 'CONTADO', pagos: [{ metodo: 'EFECTIVO', valor: 90000 }], ...extra });

const p_hu78 = carpeta('HU-78 · Registrar un cobro', [
    peticion('201 · contado en efectivo (total del servidor)', 'POST', '/cobros', {
        auth: 'recepcion', body: CONTADO({ tratamientos: [{ idTratamiento: 3, precioUnitario: 1 }] }), status: 201,
        tests: [
            datos,
            "pm.test('CB-000006 PAGADO por 90.000', () => { pm.expect(d.numero).to.eql('CB-000006'); pm.expect(d.estado).to.eql('PAGADO'); pm.expect(d.total).to.eql(90000); pm.expect(d.saldo).to.eql(0); });",
            "pm.collectionVariables.set('idCobroContado', d.idCobro);",
        ],
    }),
    peticion('201 · dos métodos de pago (caso límite)', 'POST', '/cobros', {
        auth: 'recepcion', status: 201,
        body: CONTADO({ tratamientos: [{ idTratamiento: 3, cantidad: 2 }], pagos: [{ metodo: 'EFECTIVO', valor: 80000 }, { metodo: 'TARJETA', valor: 100000, referencia: 'VOUCHER-1' }] }),
        tests: [datos, "pm.test('2 pagos, total 180.000', () => { pm.expect(d.pagos).to.have.length(2); pm.expect(d.total).to.eql(180000); });"],
    }),
    peticion('201 · a plazos: 2.400.000 PENDIENTE (HU-86)', 'POST', '/cobros', {
        auth: 'recepcion', body: EJEMPLO_PLAN, status: 201,
        tests: [
            datos,
            "pm.test('PENDIENTE y ofrece crear el plan', () => { pm.expect(d.total).to.eql(2400000); pm.expect(d.estado).to.eql('PENDIENTE'); pm.expect(d.acciones.crearPlan).to.eql(true); });",
            "pm.collectionVariables.set('idCobroPlan', d.idCobro);",
        ],
    }),
    peticion('201 · otro a plazos (endodoncia, 350.000)', 'POST', '/cobros', {
        auth: 'recepcion', body: { idPaciente: 1, tratamientos: [{ idTratamiento: 4 }], formaPago: 'PLAN_PAGO' }, status: 201,
        tests: [datos, "pm.collectionVariables.set('idCobroPlan2', d.idCobro);"],
    }),
    peticion('422 · descuento mayor que el subtotal', 'POST', '/cobros', {
        auth: 'recepcion', body: CONTADO({ descuento: 100000 }), status: 422, code: 'VALIDACION',
        tests: ["pm.test('details.descuento', () => pm.expect(pm.response.json().error.details).to.have.property('descuento'));"],
    }),
    peticion('422 · los pagos no suman el total', 'POST', '/cobros', {
        auth: 'recepcion', body: CONTADO({ pagos: [{ metodo: 'EFECTIVO', valor: 80000 }] }), status: 422, code: 'PAGOS_NO_CUADRAN',
        tests: ["pm.test('total y pagado', () => pm.expect(pm.response.json().error.details).to.eql({ total: 90000, pagado: 80000 }));"],
    }),
    peticion('422 · tarjeta sin referencia', 'POST', '/cobros', {
        auth: 'recepcion', body: CONTADO({ pagos: [{ metodo: 'TARJETA', valor: 90000 }] }), status: 422, code: 'VALIDACION',
    }),
    peticion('404 · paciente inexistente', 'POST', '/cobros', { auth: 'recepcion', body: CONTADO({ idPaciente: 999 }), status: 404, code: 'PACIENTE_NO_EXISTE' }),
    peticion('403 · el especialista no cobra', 'POST', '/cobros', { auth: 'especialista', body: CONTADO(), status: 403, code: 'SIN_PERMISO' }),
], 'RF-PAG-01..03 · FR-001..FR-003');

const p_hu79 = carpeta('HU-79 · La cita del cobro', [
    peticion('200 · citas realizadas sin cobrar', 'GET', '/pacientes/1/citas?estado=REALIZADA&cobrada=false', {
        auth: 'recepcion', status: 200,
        tests: [
            "const c = pm.response.json().data.find((x) => x.idCita === Number(pm.collectionVariables.get('idCita')));",
            "pm.test('la cita realizada en la carpeta 008 está por cobrar', () => { pm.expect(c).to.be.an('object'); pm.expect(c.cobro).to.eql({ cobrada: false }); });",
            "pm.collectionVariables.set('totalCita', c.total);",
        ],
    }),
    peticion('201 · cobrar la cita (carga sus tratamientos)', 'POST', '/cobros', {
        auth: 'recepcion', status: 201,
        rawBody: '{\n  "idPaciente": 1,\n  "idCita": {{idCita}},\n  "formaPago": "CONTADO",\n  "pagos": [{ "metodo": "EFECTIVO", "valor": {{totalCita}} }]\n}',
        tests: [datos, "pm.test('ligado a la cita', () => { pm.expect(d.cita.idCita).to.eql(Number(pm.collectionVariables.get('idCita'))); pm.expect(d.detalle.length).to.be.at.least(1); });"],
    }),
    peticion('409 · la cita ya fue cobrada (RN-20)', 'POST', '/cobros', {
        auth: 'recepcion', status: 409, code: 'CITA_YA_COBRADA',
        rawBody: '{ "idPaciente": 1, "idCita": {{idCita}}, "formaPago": "PLAN_PAGO" }',
    }),
    peticion('200 · la 008 la muestra cobrada', 'GET', '/citas/{{idCita}}', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('cobro.cobrada', () => pm.expect(pm.response.json().data.cobro.cobrada).to.eql(true));"],
    }),
    peticion('409 · una cita cancelada no se cobra', 'POST', '/cobros', {
        auth: 'recepcion', body: { idPaciente: 2, idCita: 6, formaPago: 'PLAN_PAGO' }, status: 409, code: 'CITA_CANCELADA',
    }),
    peticion('409 · una cita pendiente no se cobra', 'POST', '/cobros', {
        auth: 'recepcion', body: { idPaciente: 2, idCita: 2, formaPago: 'PLAN_PAGO' }, status: 409, code: 'CITA_NO_REALIZADA',
    }),
    peticion('422 · la cita es de otro paciente', 'POST', '/cobros', {
        auth: 'recepcion', status: 422, code: 'VALIDACION', rawBody: '{ "idPaciente": 2, "idCita": {{idCita}}, "formaPago": "PLAN_PAGO" }',
    }),
    peticion('422 · las canceladas no se listan', 'GET', '/pacientes/1/citas?estado=CANCELADA', { auth: 'recepcion', status: 422, code: 'VALIDACION' }),
], 'RF-PAG-04..06 · RN-20');

const p_hu80 = carpeta('HU-80 · Tratamientos del cobro', [
    peticion('200 · buscar «resina» entre los activos', 'GET', '/tratamientos?q=resina&estado=ACTIVO', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('Resina estética con precio', () => pm.expect(pm.response.json().data.map((t) => t.nombre)).to.include('Resina estética'));"],
    }),
    peticion('409 · un tratamiento cobrado no se elimina (RN-13)', 'DELETE', '/tratamientos/5', {
        status: 409, code: 'TRATAMIENTO_EN_USO',
        tests: ["pm.test('usado en cobros', () => pm.expect(pm.response.json().error.details.usos.map((u) => u.tipo)).to.include('cobros'));"],
    }),
    peticion('404 · tratamiento inexistente', 'POST', '/cobros', {
        auth: 'recepcion', body: CONTADO({ tratamientos: [{ idTratamiento: 999 }] }), status: 404, code: 'TRATAMIENTO_NO_EXISTE',
    }),
], 'RF-PAG-07 · RF-PAG-08 · RN-12 · RN-13');

const p_hu81y82 = carpeta('HU-81 / HU-82 · Listar, ver y buscar cobros', [
    peticion('200 · listado con saldo, anulados marcados y totales', 'GET', '/cobros', {
        auth: 'recepcion', status: 200,
        tests: [
            "const b = pm.response.json();",
            "pm.test('meta.totales sin anulados', () => pm.expect(b.meta.totales).to.have.keys('facturado', 'recaudado', 'saldo'));",
            "pm.test('CB-000005 anulado', () => pm.expect(b.data.find((c) => c.numero === 'CB-000005').anulado).to.eql(true));",
        ],
    }),
    peticion('200 · detalle con pagos y cronograma', 'GET', '/cobros/3', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('4 cuotas y se puede abonar', () => { pm.expect(d.plan.cuotas).to.have.length(4); pm.expect(d.acciones.abonar).to.eql(true); pm.expect(d.saldo).to.eql(1500000); });"],
    }),
    peticion('200 · buscar por paciente y rango de fechas', 'GET', '/cobros?paciente=2&desde=2026-10-01&hasta=2026-10-31', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('solo CB-000004', () => pm.expect(pm.response.json().data.map((c) => c.numero)).to.eql(['CB-000004']));"],
    }),
    peticion('200 · buscar por número', 'GET', '/cobros?q=CB-000003', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('solo CB-000003', () => pm.expect(pm.response.json().data.map((c) => c.numero)).to.eql(['CB-000003']));"],
    }),
    peticion('200 · sin coincidencias', 'GET', '/cobros?q=zzz', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('data vacía y total 0', () => { const b = pm.response.json(); pm.expect(b.data).to.eql([]); pm.expect(b.meta.total).to.eql(0); });"],
    }),
    peticion('422 · estado inválido', 'GET', '/cobros?estado=X', { auth: 'recepcion', status: 422, code: 'VALIDACION' }),
    peticion('404 · cobro inexistente', 'GET', '/cobros/9999', { auth: 'recepcion', status: 404, code: 'COBRO_NO_EXISTE' }),
    peticion('403 · el paciente usa su portal', 'GET', '/cobros', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
], 'RF-PAG-09..11 · FR-012');

const p_hu86 = carpeta('HU-86 · Plan de pago', [
    peticion('201 · inicial 400.000 y 4 cuotas mensuales de 500.000', 'POST', '/cobros/{{idCobroPlan}}/plan-pago', {
        auth: 'recepcion', status: 201,
        body: { cuotaInicial: 400000, metodo: 'EFECTIVO', numeroCuotas: 4, periodicidad: 'MENSUAL', fechaPrimeraCuota: '{{fechaPrimeraCuota}}' },
        tests: [
            datos,
            "pm.test('VIGENTE, saldo 2.000.000, 4 × 500.000', () => { pm.expect(d.estado).to.eql('VIGENTE'); pm.expect(d.saldo).to.eql(2000000); pm.expect(d.cuotas.map((q) => q.valor)).to.eql([500000, 500000, 500000, 500000]); });",
            "pm.test('primera cuota en la fecha pedida', () => pm.expect(d.cuotas[0].fechaVencimiento).to.eql(pm.collectionVariables.get('fechaPrimeraCuota')));",
            "pm.test('la cuota inicial es el primer pago', () => pm.expect(d.pagos[0]).to.include({ concepto: 'CUOTA_INICIAL', valor: 400000 }));",
            "pm.collectionVariables.set('idPlanPago', d.idPlanPago);",
        ],
    }),
    peticion('422 · más cuotas que el máximo (12)', 'POST', '/cobros/{{idCobroPlan2}}/plan-pago', {
        auth: 'recepcion', body: { numeroCuotas: 13, periodicidad: 'MENSUAL' }, status: 422, code: 'VALIDACION',
    }),
    peticion('422 · cuota inicial igual al total', 'POST', '/cobros/{{idCobroPlan2}}/plan-pago', {
        auth: 'recepcion', body: { cuotaInicial: 350000, metodo: 'EFECTIVO', numeroCuotas: 2, periodicidad: 'MENSUAL' }, status: 422, code: 'VALIDACION',
    }),
    peticion('201 · quincenal sin inicial: la última cuota ajusta', 'POST', '/cobros/{{idCobroPlan2}}/plan-pago', {
        auth: 'recepcion', body: { numeroCuotas: 3, periodicidad: 'QUINCENAL' }, status: 201,
        tests: [datos, "pm.test('116.666 + 116.666 + 116.668', () => pm.expect(d.cuotas.map((q) => q.valor)).to.eql([116666, 116666, 116668]));"],
    }),
    peticion('409 · el cobro ya tiene plan', 'POST', '/cobros/{{idCobroPlan}}/plan-pago', {
        auth: 'recepcion', body: { numeroCuotas: 2, periodicidad: 'MENSUAL' }, status: 409, code: 'PLAN_YA_EXISTE',
    }),
    peticion('409 · un cobro de contado no lleva plan', 'POST', '/cobros/1/plan-pago', {
        auth: 'recepcion', body: { numeroCuotas: 2, periodicidad: 'MENSUAL' }, status: 409, code: 'COBRO_DE_CONTADO',
    }),
    peticion('200 · cronograma del plan', 'GET', '/planes-pago/{{idPlanPago}}', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('valor, vencimiento y estado', () => pm.expect(d.cuotas[0]).to.include.keys('valor', 'fechaVencimiento', 'estado'));"],
    }),
    peticion('404 · plan inexistente', 'GET', '/planes-pago/9999', { auth: 'recepcion', status: 404, code: 'PLAN_NO_EXISTE' }),
], 'RF-PAG-17..19 · TBD-04 (PLAN_MAX_CUOTAS=12)');

const p_hu87 = carpeta('HU-87 · Abonos', [
    peticion('201 · 700.000 cubre la cuota 1 y abona 200.000 a la 2', 'POST', '/planes-pago/{{idPlanPago}}/abonos', {
        auth: 'recepcion', body: { metodo: 'TRANSFERENCIA', valor: 700000, referencia: 'TRF-2001' }, status: 201,
        tests: [
            datos,
            "pm.test('aplicado a las cuotas 1 y 2', () => pm.expect(d.aplicado.map((a) => [a.numeroCuota, a.valor])).to.eql([[1, 500000], [2, 200000]]));",
            "pm.test('saldo 1.300.000 y comprobante', () => { pm.expect(d.saldo).to.eql(1300000); pm.expect(d.comprobante).to.eql('/api/v1/pagos/' + d.pago.idPago + '/pdf'); });",
            "pm.collectionVariables.set('idPago', d.pago.idPago);",
        ],
    }),
    peticion('422 · un abono mayor que el saldo (RN-21)', 'POST', '/planes-pago/{{idPlanPago}}/abonos', {
        auth: 'recepcion', body: { metodo: 'EFECTIVO', valor: 1300001 }, status: 422, code: 'ABONO_MAYOR_AL_SALDO',
    }),
    peticion('422 · tarjeta sin referencia', 'POST', '/planes-pago/{{idPlanPago}}/abonos', {
        auth: 'recepcion', body: { metodo: 'TARJETA', valor: 1000 }, status: 422, code: 'VALIDACION',
    }),
    peticion('201 · el último abono deja plan y cobro PAGADOS', 'POST', '/planes-pago/{{idPlanPago}}/abonos', {
        auth: 'recepcion', body: { metodo: 'EFECTIVO', valor: 1300000 }, status: 201,
        tests: [datos, "pm.test('PAGADO y PAGADO', () => { pm.expect(d.saldo).to.eql(0); pm.expect(d.estadoPlan).to.eql('PAGADO'); pm.expect(d.estadoCobro).to.eql('PAGADO'); });"],
    }),
    peticion('409 · un plan pagado no recibe abonos', 'POST', '/planes-pago/{{idPlanPago}}/abonos', {
        auth: 'recepcion', body: { metodo: 'EFECTIVO', valor: 1000 }, status: 409, code: 'PLAN_NO_VIGENTE',
    }),
], 'RF-PAG-20..22 · RN-21');

const p_hu84 = carpeta('HU-84 · Comprobantes en PDF', [
    peticionPdf('200 · PDF del cobro', '/cobros/{{idCobroPlan}}/pdf', { contiene: ['Comprobante de cobro', 'Plan de pago'] }),
    peticionPdf('200 · PDF del abono (FR-022)', '/pagos/{{idPago}}/pdf', { contiene: ['Comprobante de pago', 'Cuota 1'] }),
    peticionPdf('200 · el paciente descarga el suyo', '/cobros/1/pdf', { auth: 'paciente', contiene: ['CB-000001'] }),
    peticion('403 · el paciente no descarga uno ajeno', 'GET', '/cobros/2/pdf', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
    peticion('404 · cobro inexistente (error en el sobre)', 'GET', '/cobros/9999/pdf', { auth: 'recepcion', status: 404, code: 'COBRO_NO_EXISTE' }),
], 'RF-PAG-14 · RF-PAG-15 · RF-PAG-22');

const p_hu88 = carpeta('HU-88 · Pagos pendientes', [
    peticion('200 · vencidas y de hoy, con celular y días de mora', 'GET', '/cuotas', {
        auth: 'recepcion', status: 200,
        tests: [
            "const q = pm.response.json().data.find((x) => x.idCuota === 5);",
            "pm.test('cuota 1 de CB-000004 vencida', () => { pm.expect(q.estado).to.eql('VENCIDA'); pm.expect(q.diasMora).to.be.above(0); pm.expect(q.paciente.celular).to.eql('3001110002'); pm.expect(q.cobro.numero).to.eql('CB-000004'); });",
        ],
    }),
    peticion('201 · recordar por correo', 'POST', '/cuotas/6/recordatorio', {
        auth: 'recepcion', status: 201,
        tests: [datos, "pm.test('enviado al paciente', () => { pm.expect(d.enviado).to.eql(true); pm.expect(d.cuota.pendiente).to.eql(100000); });"],
    }),
    peticion('409 · una cuota pagada no se recuerda', 'POST', '/cuotas/1/recordatorio', { auth: 'recepcion', status: 409, code: 'CUOTA_PAGADA' }),
    peticion('422 · estado inválido', 'GET', '/cuotas?estado=X', { auth: 'recepcion', status: 422, code: 'VALIDACION' }),
    peticion('403 · el especialista no ve la cartera', 'GET', '/cuotas', { auth: 'especialista', status: 403, code: 'SIN_PERMISO' }),
], 'RF-PAG-23..25 · la pasada de mora también corre con npm run cartera');

const p_hu85 = carpeta('HU-85 · Mis pagos (paciente)', [
    peticion('200 · solo mis cobros, sin anular', 'GET', '/pacientes/me/cobros', {
        auth: 'paciente', status: 200,
        tests: [
            "const b = pm.response.json();",
            "pm.test('incluye CB-000003 con próximas cuotas', () => pm.expect(b.data.find((c) => c.numero === 'CB-000003').proximasCuotas.length).to.be.above(0));",
            "pm.test('no incluye los de Carolina', () => pm.expect(b.data.map((c) => c.numero)).to.not.include('CB-000002'));",
            "pm.test('sin acción de anular', () => pm.expect(b.data.every((c) => c.acciones.anular === false)).to.eql(true));",
        ],
    }),
    peticion('403 · la recepción no usa el portal', 'GET', '/pacientes/me/cobros', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
], 'RF-PAG-16 · RNF-PRI-03');

const p_hu83 = carpeta('HU-83 · Anular un cobro', [
    peticion('403 · la recepción no anula', 'PATCH', '/cobros/{{idCobroContado}}/anulacion', {
        auth: 'recepcion', body: { motivo: 'Error de digitación' }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('200 · anular un contado', 'PATCH', '/cobros/{{idCobroContado}}/anulacion', {
        body: { motivo: 'Error de digitación' }, status: 200,
        tests: [datos, "pm.test('ANULADO con motivo', () => { pm.expect(d.anulado).to.eql(true); pm.expect(d.anulacion.motivo).to.eql('Error de digitación'); });"],
    }),
    peticion('409 · ya está anulado', 'PATCH', '/cobros/{{idCobroContado}}/anulacion', {
        body: { motivo: 'Otra vez' }, status: 409, code: 'COBRO_YA_ANULADO',
    }),
    peticion('409 · con abonos exige la devolución (RN-22)', 'PATCH', '/cobros/3/anulacion', {
        body: { motivo: 'El paciente desiste' }, status: 409, code: 'DEVOLUCION_REQUERIDA',
        tests: ["pm.test('abonado 900.000', () => pm.expect(pm.response.json().error.details).to.eql({ abonado: 900000 }));"],
    }),
    peticion('200 · anular registrando la devolución', 'PATCH', '/cobros/3/anulacion', {
        body: { motivo: 'El paciente desiste', devolucion: { metodo: 'TRANSFERENCIA', valor: 900000, referencia: 'DEV-001' } }, status: 200,
        tests: [datos, "pm.test('plan ANULADO y devolución guardada', () => { pm.expect(d.plan.estado).to.eql('ANULADO'); pm.expect(d.anulacion.devolucion.valor).to.eql(900000); });"],
    }),
    peticion('422 · motivo muy corto', 'PATCH', '/cobros/1/anulacion', { body: { motivo: 'no' }, status: 422, code: 'VALIDACION' }),
], 'RF-PAG-12 · RF-PAG-13 · RN-22');

const carpetaCobros = {
    ...carpeta('010 - Cobros', [p_hu78, p_hu79, p_hu80, p_hu81y82, p_hu86, p_hu87, p_hu84, p_hu88, p_hu85, p_hu83],
        'Spec 010 · HU-78..HU-88 · contratos: specs/010-cobros-pagos/contracts/cobros.api.md e integracion-006-009-012.md. ' +
        'Usa la cita {{idCita}} que la carpeta 008 dejó REALIZADA. Fecha dinámica: {{fechaPrimeraCuota}} (hoy + 20 días).'),
    event: [{ listen: 'prerequest', script: { type: 'text/javascript', exec: fechasCobros } }],
};

// ------------------------------------------------------------------ 011 - Insumos
// Crea sus propios insumos. Roberto (tokenEspecialista) consume en la cita 5 de la semilla (REALIZADA, suya);
// la cita 1 sigue PENDIENTE (la 008 solo intenta eliminarla y recibe 409).
const ANESTESIA = { nombre: 'Anestesia lidocaína', unidad: 'unidad', stockMinimo: 5 };
const MOVIMIENTOS_INSUMO = '/insumos/{{idInsumo}}/movimientos';

const in_seguridad = carpeta('Seguridad (401 · 403)', [
    peticion('401 · sin token', 'GET', '/insumos', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
    peticion('403 · la recepción no ve insumos', 'GET', '/insumos', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · el especialista no crea insumos', 'POST', '/insumos', { auth: 'especialista', body: ANESTESIA, status: 403, code: 'SIN_PERMISO' }),
], 'RNF-SEG-04 · research R-02: el especialista actúa por identidad (catálogo activo y consumos de sus citas).');

const in_hu89 = carpeta('HU-89 · Registrar y consultar insumos', [
    peticion('201 · registrar Anestesia lidocaína (existencia 0)', 'POST', '/insumos', {
        body: ANESTESIA, status: 201,
        tests: [
            datos,
            "pm.test('ACTIVO con existencia 0 y bajo el mínimo', () => { pm.expect(d.estado).to.eql('ACTIVO'); pm.expect(d.existencia).to.eql(0); pm.expect(d.bajoMinimo).to.eql(true); });",
            "pm.collectionVariables.set('idInsumo', d.idInsumo);",
        ],
    }),
    peticion('409 · nombre repetido', 'POST', '/insumos', { body: { ...ANESTESIA, nombre: 'ANESTESIA LIDOCAINA' }, status: 409, code: 'DUPLICADO' }),
    peticion('422 · campos vacíos', 'POST', '/insumos', { body: {}, status: 422, code: 'VALIDACION' }),
    peticion('200 · listado resaltando los que están bajo el mínimo', 'GET', '/insumos?bajoMinimo=true', {
        status: 200,
        tests: ["pm.test('todos bajo el mínimo', () => pm.expect(pm.response.json().data.every((i) => i.bajoMinimo)).to.eql(true));"],
    }),
    peticion('200 · el especialista consulta el catálogo activo', 'GET', '/insumos', {
        auth: 'especialista', status: 200,
        tests: ["pm.test('solo activos', () => pm.expect(pm.response.json().data.every((i) => i.estado === 'ACTIVO')).to.eql(true));"],
    }),
    peticion('200 · editar unidad y mínimo', 'PUT', '/insumos/{{idInsumo}}', {
        body: { ...ANESTESIA, unidad: 'cartucho', stockMinimo: 8 }, status: 200,
        tests: [datos, "pm.test('cartucho, mínimo 8', () => { pm.expect(d.unidad).to.eql('cartucho'); pm.expect(d.stockMinimo).to.eql(8); });"],
    }),
    peticion('422 · la existencia no se edita', 'PUT', '/insumos/{{idInsumo}}', { body: { ...ANESTESIA, existencia: 100 }, status: 422, code: 'VALIDACION' }),
    peticion('404 · inexistente', 'GET', '/insumos/999', { status: 404, code: 'INSUMO_NO_EXISTE' }),
], 'RF-INS-01 · RF-INS-02');

const in_hu90 = carpeta('HU-90 · Entradas, consumos y ajustes', [
    peticion('201 · entrada de 50 unidades', 'POST', MOVIMIENTOS_INSUMO, {
        body: { tipo: 'ENTRADA', cantidad: 50, observacion: 'Factura 1234' }, status: 201,
        tests: [datos, "pm.test('existencia 50', () => pm.expect(d.insumo.existencia).to.eql(50));"],
    }),
    peticion('201 · el especialista consume 2 en su cita realizada', 'POST', MOVIMIENTOS_INSUMO, {
        auth: 'especialista', body: { tipo: 'CONSUMO', cantidad: 2, idCita: 5 }, status: 201,
        tests: [datos, "pm.test('existencia 48 y cita 5', () => { pm.expect(d.insumo.existencia).to.eql(48); pm.expect(d.movimiento.idCita).to.eql(5); });"],
    }),
    peticion('409 · consumo en una cita pendiente', 'POST', MOVIMIENTOS_INSUMO, {
        auth: 'especialista', body: { tipo: 'CONSUMO', cantidad: 1, idCita: 1 }, status: 409, code: 'CITA_NO_REALIZADA',
    }),
    peticion('403 · el especialista no registra entradas', 'POST', MOVIMIENTOS_INSUMO, {
        auth: 'especialista', body: { tipo: 'ENTRADA', cantidad: 1 }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('409 · consumo mayor que la existencia (RN-23)', 'POST', MOVIMIENTOS_INSUMO, {
        body: { tipo: 'CONSUMO', cantidad: 1000 }, status: 409, code: 'EXISTENCIA_INSUFICIENTE',
        tests: ["pm.test('informa la existencia', () => pm.expect(pm.response.json().error.details.existencia).to.eql(48));"],
    }),
    peticion('201 · ajuste por inventario físico', 'POST', MOVIMIENTOS_INSUMO, {
        body: { tipo: 'AJUSTE', existenciaFisica: 45.5, observacion: 'Conteo físico de fin de mes' }, status: 201,
        tests: [datos, "pm.test('variación -2.5', () => { pm.expect(d.movimiento.variacion).to.eql(-2.5); pm.expect(d.insumo.existencia).to.eql(45.5); });"],
    }),
    peticion('422 · ajuste sin observación', 'POST', MOVIMIENTOS_INSUMO, {
        body: { tipo: 'AJUSTE', existenciaFisica: 40 }, status: 422, code: 'VALIDACION',
    }),
    peticion('200 · historial de movimientos', 'GET', MOVIMIENTOS_INSUMO, {
        status: 200,
        tests: ["pm.test('3 movimientos, el más reciente primero', () => { const b = pm.response.json(); pm.expect(b.meta.total).to.eql(3); pm.expect(b.data[0].tipo).to.eql('AJUSTE'); });"],
    }),
    peticion('200 · desactivar', 'PATCH', '/insumos/{{idInsumo}}/estado', { body: { estado: 'INACTIVO' }, status: 200 }),
    peticion('409 · un insumo inactivo no admite movimientos', 'POST', MOVIMIENTOS_INSUMO, {
        body: { tipo: 'ENTRADA', cantidad: 1 }, status: 409, code: 'INSUMO_INACTIVO',
    }),
    peticion('200 · reactivar', 'PATCH', '/insumos/{{idInsumo}}/estado', { body: { estado: 'ACTIVO' }, status: 200 }),
], 'RF-INS-03 · RF-INS-04 · RN-23 · caso límite de ajuste');

const carpetaInsumos = carpeta('011 - Insumos', [in_seguridad, in_hu89, in_hu90],
    'Spec 011 · HU-89..HU-90 · contrato: specs/011-insumos/contracts/insumos.api.md. Crea sus propios insumos; ' +
    'el especialista consume en la cita 5 de la semilla (REALIZADA y suya).');
// ------------------------------------------------------------------ 006 - Pacientes
// {{fechaPacientes}} = miércoles hábil a 21 días o más (como {{fechaCita}} de la 008, una semana después).
const fechasPacientes = [
    '(() => {',
    "const iso = (d) => d.toISOString().slice(0, 10);",
    "const fijos = ['01-01', '05-01', '07-20', '08-07', '12-08', '12-25'];",
    'const d = new Date(Date.now() - 5 * 3600 * 1000); d.setUTCDate(d.getUTCDate() + 21);',
    'while (d.getUTCDay() !== 3 || fijos.includes(iso(d).slice(5))) d.setUTCDate(d.getUTCDate() + 1);',
    "pm.collectionVariables.set('fechaPacientes', iso(d));",
    '})();',
];
const PACIENTE_NUEVO = {
    nombre: 'Lucía', apellido: 'Restrepo Gil', tipoDocumento: 'CC', numeroDocumento: '1.036.000.601', fechaNacimiento: '1990-05-14',
    sexo: 'F', correo: 'lucia.restrepo@gmail.com', celular: '3005550601', direccion: 'Calle 49 # 50-12', ciudad: 'Rionegro',
    eps: 'Sura', contactoEmergencia: 'Mario Restrepo', telefonoEmergencia: '3005550602', autorizaDatosSensibles: true,
};
const MENOR_NUEVO = {
    ...PACIENTE_NUEVO, nombre: 'Sara', apellido: 'Ríos Mejía', tipoDocumento: 'TI', numeroDocumento: '1036000602', fechaNacimiento: '2014-03-08',
    correo: 'sara.rios@gmail.com', celular: '3005550603',
};
const ACUDIENTE_NUEVO = { nombre: 'Diana Mejía', tipoDocumento: 'CC', numeroDocumento: '43000111', parentesco: 'Madre', celular: '3004440001' };

const pa_seguridad = carpeta('Seguridad (401 · 403)', [
    peticion('401 · sin token', 'GET', '/pacientes', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
    peticion('403 · el paciente no lista pacientes', 'GET', '/pacientes', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · la recepción no elimina pacientes', 'DELETE', '/pacientes/1', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
], 'RNF-SEG-04 · el rol PACIENTE no recibe pacientes.* (usa /pacientes/me).');

const pa_hu42 = carpeta('HU-42 · Registrar un paciente', [
    peticion('201 · adulto (documento normalizado a dígitos)', 'POST', '/pacientes', {
        auth: 'recepcion', body: PACIENTE_NUEVO, status: 201,
        tests: [
            datos,
            "pm.test('ACTIVO, ficha completa y documento 1036000601', () => { pm.expect(d.estado).to.eql('ACTIVO'); pm.expect(d.fichaCompleta).to.eql(true); pm.expect(d.numeroDocumento).to.eql('1036000601'); });",
            "pm.test('sin acudiente ni saldo', () => { pm.expect(d.acudiente).to.eql(null); pm.expect(d.saldoPendiente).to.eql(0); });",
            "pm.collectionVariables.set('idPacienteNuevo', d.idPaciente);",
        ],
    }),
    peticion('409 · documento ya registrado', 'POST', '/pacientes', {
        auth: 'recepcion', body: { ...PACIENTE_NUEVO, correo: 'otro.correo@gmail.com', celular: '3005550699' }, status: 409, code: 'DUPLICADO',
        tests: ["pm.test('details.numeroDocumento', () => pm.expect(pm.response.json().error.details).to.have.property('numeroDocumento'));"],
    }),
    peticion('422 · menor sin acudiente', 'POST', '/pacientes', {
        auth: 'recepcion', body: MENOR_NUEVO, status: 422, code: 'VALIDACION',
        tests: ["pm.test('details.acudiente', () => pm.expect(pm.response.json().error.details).to.have.property('acudiente'));"],
    }),
    peticion('201 · menor con acudiente', 'POST', '/pacientes', {
        auth: 'recepcion', body: { ...MENOR_NUEVO, acudiente: ACUDIENTE_NUEVO }, status: 201,
        tests: [
            datos,
            "pm.test('menor con su acudiente', () => { pm.expect(d.menorDeEdad).to.eql(true); pm.expect(d.acudiente.parentesco).to.eql('Madre'); });",
            "pm.collectionVariables.set('idPacienteMenor', d.idPaciente);",
        ],
    }),
    peticion('422 · registro civil (RC) no soportado por USUARIO (R-03)', 'POST', '/pacientes', {
        auth: 'recepcion', body: { ...MENOR_NUEVO, tipoDocumento: 'RC', acudiente: ACUDIENTE_NUEVO }, status: 422, code: 'VALIDACION',
        tests: ["pm.test('mensaje claro', () => pm.expect(pm.response.json().error.details.tipoDocumento).to.match(/registro civil/));"],
    }),
    peticion('422 · campos vacíos', 'POST', '/pacientes', { auth: 'recepcion', body: {}, status: 422, code: 'VALIDACION' }),
], 'RF-PAC-01..03 · RN-10 · Ley 1581');

const pa_hu43y44 = carpeta('HU-43 / HU-44 · Listar y buscar', [
    peticion('200 · listado paginado', 'GET', '/pacientes?page=1&limit=50', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('meta y al menos 4 pacientes', () => { const b = pm.response.json(); pm.expect(b.meta.page).to.eql(1); pm.expect(b.meta.total).to.be.at.least(4); });"],
    }),
    peticion('200 · buscar por documento con puntos', 'GET', '/pacientes?q=1.036.000.601', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('solo Lucía', () => pm.expect(pm.response.json().data.map((p) => p.idPaciente)).to.eql([Number(pm.collectionVariables.get('idPacienteNuevo'))]));"],
    }),
    peticion('200 · sin coincidencias', 'GET', '/pacientes?q=zzzz', {
        auth: 'recepcion', status: 200, tests: ["pm.test('lista vacía', () => pm.expect(pm.response.json().data).to.eql([]));"],
    }),
    peticion('422 · estado inválido', 'GET', '/pacientes?estado=BORRADO', { auth: 'recepcion', status: 422, code: 'VALIDACION' }),
], 'RF-PAC-04 · RF-PAC-05');

const pa_hu45 = carpeta('HU-45 · Detalle del paciente', [
    peticion('200 · detalle con saldo y próximas citas', 'GET', '/pacientes/1', {
        auth: 'recepcion', status: 200,
        tests: [
            datos,
            "pm.test('alertas, próximas citas, saldo y acciones', () => { pm.expect(d.alertas).to.be.an('array'); pm.expect(d.proximasCitas).to.be.an('array'); pm.expect(d.saldoPendiente).to.be.a('number'); pm.expect(d.acciones.eliminar).to.eql(false); });",
            "pm.test('sin datos clínicos (FR-007)', () => pm.expect(JSON.stringify(d)).to.not.match(/diagnostic|evoluci/i));",
        ],
    }),
    peticion('404 · inexistente', 'GET', '/pacientes/999', { auth: 'recepcion', status: 404, code: 'PACIENTE_NO_EXISTE' }),
    peticion('422 · id inválido', 'GET', '/pacientes/abc', { auth: 'recepcion', status: 422, code: 'VALIDACION' }),
], 'RF-PAC-06 · RF-PAC-07');

const pa_hu46 = carpeta('HU-46 · Editar un paciente', [
    peticion('200 · cambiar el celular', 'PUT', '/pacientes/{{idPacienteNuevo}}', {
        auth: 'recepcion', body: { ...PACIENTE_NUEVO, celular: '3005550699' }, status: 200,
        tests: [datos, "pm.test('celular actualizado', () => pm.expect(d.celular).to.eql('3005550699'));"],
    }),
    peticion('409 · documento de otro paciente', 'PUT', '/pacientes/{{idPacienteNuevo}}', {
        auth: 'recepcion', body: { ...PACIENTE_NUEVO, numeroDocumento: '1036000602', celular: '3005550699' }, status: 409, code: 'DUPLICADO',
    }),
    peticion('422 · campos vacíos', 'PUT', '/pacientes/{{idPacienteNuevo}}', { auth: 'recepcion', body: { nombre: '' }, status: 422, code: 'VALIDACION' }),
], 'RF-PAC-08');

const pa_hu47 = carpeta('HU-47 · Cambiar el estado', [
    peticion('201 · (preparación) cita para Lucía', 'POST', '/citas', {
        auth: 'recepcion',
        rawBody: '{ "idPaciente": {{idPacienteNuevo}}, "idEspecialista": 1, "fecha": "{{fechaPacientes}}", "horaInicio": "16:30", "tratamientos": [2], "descripcion": "Control" }',
        status: 201, tests: [datos, "pm.collectionVariables.set('idCitaPaciente006', d.idCita);"],
    }),
    peticion('409 · con citas pendientes pide confirmación', 'PATCH', '/pacientes/{{idPacienteNuevo}}/estado', {
        auth: 'recepcion', body: { estado: 'INACTIVO' }, status: 409, code: 'PACIENTE_CON_CITAS_PENDIENTES',
        tests: ["pm.test('lista la cita', () => pm.expect(pm.response.json().error.details.citas[0].idCita).to.eql(Number(pm.collectionVariables.get('idCitaPaciente006'))));"],
    }),
    peticion('200 · inactivar confirmando (cancela la cita)', 'PATCH', '/pacientes/{{idPacienteNuevo}}/estado', {
        auth: 'recepcion', body: { estado: 'INACTIVO', confirmar: true }, status: 200,
        tests: [datos, "pm.test('INACTIVO y cita cancelada', () => { pm.expect(d.estado).to.eql('INACTIVO'); pm.expect(d.citasCanceladas).to.eql([Number(pm.collectionVariables.get('idCitaPaciente006'))]); });"],
    }),
    peticion('409 · un inactivo no recibe citas (FR-010)', 'POST', '/citas', {
        auth: 'recepcion',
        rawBody: '{ "idPaciente": {{idPacienteNuevo}}, "idEspecialista": 1, "fecha": "{{fechaPacientes}}", "horaInicio": "17:15", "tratamientos": [2] }',
        status: 409, code: 'PACIENTE_INACTIVO',
    }),
    peticion('409 · un inactivo no se edita', 'PUT', '/pacientes/{{idPacienteNuevo}}', {
        auth: 'recepcion', body: PACIENTE_NUEVO, status: 409, code: 'PACIENTE_INACTIVO',
    }),
    peticion('409 · mismo estado', 'PATCH', '/pacientes/{{idPacienteNuevo}}/estado', {
        auth: 'recepcion', body: { estado: 'INACTIVO' }, status: 409, code: 'MISMO_ESTADO',
    }),
    peticion('200 · reactivar', 'PATCH', '/pacientes/{{idPacienteNuevo}}/estado', {
        auth: 'recepcion', body: { estado: 'ACTIVO' }, status: 200,
        tests: ["pm.test('ACTIVO', () => pm.expect(pm.response.json().data.estado).to.eql('ACTIVO'));"],
    }),
], 'RF-PAC-09 · RF-PAC-10 · RN-10');

const pa_hu48 = carpeta('HU-48 · Eliminar un paciente', [
    peticion('409 · con citas y cobros (se conserva 15 años)', 'DELETE', '/pacientes/1', {
        auth: 'admin', status: 409, code: 'PACIENTE_CON_REGISTROS',
        tests: ["pm.test('sugiere inactivar', () => pm.expect(pm.response.json().error.details.sugerencia).to.eql('INACTIVAR'));"],
    }),
    peticion('200 · sin registros (la menor)', 'DELETE', '/pacientes/{{idPacienteMenor}}', {
        auth: 'admin', status: 200, tests: ["pm.test('eliminado', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));"],
    }),
    peticion('404 · ya no existe', 'GET', '/pacientes/{{idPacienteMenor}}', { auth: 'admin', status: 404, code: 'PACIENTE_NO_EXISTE' }),
], 'RF-PAC-11 · RF-PAC-12 · RN-11');

const pa_hu49 = carpeta('HU-49 · Mis datos (paciente)', [
    peticion('200 · ver mis datos', 'GET', '/pacientes/me', {
        auth: 'paciente', status: 200,
        tests: [datos, "pm.test('es Andrés, sin acciones del personal', () => { pm.expect(d.idPaciente).to.eql(1); pm.expect(d).to.not.have.property('acciones'); });"],
    }),
    peticion('200 · cambiar celular y dirección', 'PUT', '/pacientes/me', {
        auth: 'paciente', body: { celular: '3001118888', direccion: 'Carrera 70 # 10-20' }, status: 200,
        tests: [datos, "pm.test('actualizados', () => { pm.expect(d.celular).to.eql('3001118888'); pm.expect(d.direccion).to.eql('Carrera 70 # 10-20'); });"],
    }),
    peticion('422 · el documento y el correo no son editables', 'PUT', '/pacientes/me', {
        auth: 'paciente', body: { numeroDocumento: '999999', correo: 'otro@x.co' }, status: 422, code: 'VALIDACION',
    }),
    peticion('403 · el personal no usa este portal', 'GET', '/pacientes/me', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
], 'RF-PAC-13 · RNF-PRI-03 · research R-08');

const carpetaPacientes = {
    ...carpeta('006 - Pacientes', [pa_seguridad, pa_hu42, pa_hu43y44, pa_hu45, pa_hu46, pa_hu47, pa_hu48, pa_hu49],
        'Spec 006 · HU-42..HU-49 · contrato: specs/006-pacientes/contracts/pacientes.api.md. ' +
        'Crea sus propios pacientes; usa al paciente 1 (Andrés) para RN-11 y el portal. Fecha dinámica: {{fechaPacientes}}.'),
    event: [{ listen: 'prerequest', script: { type: 'text/javascript', exec: fechasPacientes } }],
};
// ------------------------------------------------------------------ 004 - Especialistas
// Corre después de la 010. Crea a Mariana, la edita, la inactiva y la elimina; Roberto (1) es de la semilla.
const MARIANA = {
    nombre: 'Mariana', apellido: 'Ospina', fechaNacimiento: '1991-08-14', fechaContrato: '2026-01-15', tipoDocumento: 'CC',
    numeroDocumento: '1036888001', celular: '3106660001', correo: 'Mariana.Ospina@DentalCare.com', direccion: 'Calle 45 # 50-12',
    ciudad: 'Rionegro', contrasena: 'Especialista2026*', tipo: 'ESPECIALISTA', especialidad: 'Ortodoncia', registroProfesional: 'RP-05-888001',
};

const e_hu24 = carpeta('HU-24 · Registrar un especialista', [
    peticion('201 · registrar a Mariana (usuario con rol Especialista)', 'POST', '/especialistas', {
        body: MARIANA, status: 201,
        tests: [
            datos,
            "pm.test('activa, correo en minúsculas y color por defecto', () => { pm.expect(d.estado).to.eql('ACTIVO'); pm.expect(d.correo).to.eql('mariana.ospina@dentalcare.com'); pm.expect(d.colorAgenda).to.eql('#0F766E'); });",
            sinContrasena,
            "pm.collectionVariables.set('idEspecialista', d.idEspecialista);",
            "pm.collectionVariables.set('updatedAtEspecialista', d.updatedAt);",
        ],
    }),
    peticion('409 · documento y correo ya registrados', 'POST', '/especialistas', { body: MARIANA, status: 409, code: 'DUPLICADO' }),
    peticion('422 · menor de edad y contrato a más de 30 días', 'POST', '/especialistas', {
        body: { ...MARIANA, correo: 'otra@dentalcare.com', numeroDocumento: '1036888002', celular: '3106660002', fechaNacimiento: '2015-01-01', fechaContrato: '2099-01-01' },
        status: 422, code: 'VALIDACION',
        tests: ["pm.test('fechaNacimiento y fechaContrato', () => pm.expect(pm.response.json().error.details).to.include.keys('fechaNacimiento', 'fechaContrato'));"],
    }),
    peticion('422 · odontólogo sin registro profesional', 'POST', '/especialistas', {
        body: { ...MARIANA, correo: 'otra@dentalcare.com', numeroDocumento: '1036888002', celular: '3106660002', tipo: 'ODONTOLOGO', registroProfesional: '' },
        status: 422, code: 'VALIDACION',
    }),
    peticion('403 · el Recepcionista no registra', 'POST', '/especialistas', { auth: 'recepcion', body: MARIANA, status: 403, code: 'SIN_PERMISO' }),
], 'RF-ESP-01, RF-ESP-02 · RN-07');

const e_hu25a27 = carpeta('HU-25 / HU-26 / HU-27 · Listar, buscar y ver', [
    peticion('200 · listado con acciones', 'GET', '/especialistas', {
        status: 200,
        tests: ["pm.test('Roberto y Mariana', () => pm.expect(pm.response.json().meta.total).to.eql(2));"],
    }),
    peticion('200 · buscar por documento', 'GET', '/especialistas?q=1036888001', {
        status: 200, tests: ["pm.test('solo Mariana', () => pm.expect(pm.response.json().data.map((e) => e.nombre)).to.eql(['Mariana']));"],
    }),
    peticion('200 · filtrar por tipo sin coincidencias', 'GET', '/especialistas?tipo=higienista', {
        status: 200, tests: ["pm.test('vacío', () => pm.expect(pm.response.json().data).to.eql([]));"],
    }),
    peticion('422 · tipo inválido', 'GET', '/especialistas?tipo=cirujano', { status: 422, code: 'VALIDACION' }),
    peticion('200 · detalle de Roberto con horario y próximas citas', 'GET', '/especialistas/1', {
        status: 200,
        tests: [datos, "pm.test('10 franjas y próximas citas', () => { pm.expect(d.horario).to.have.lengthOf(10); pm.expect(d.proximasCitas).to.be.an('array'); });"],
    }),
    peticion('404 · no existe', 'GET', '/especialistas/999', { status: 404, code: 'ESPECIALISTA_NO_EXISTE' }),
    peticion('403 · el Recepcionista no lista', 'GET', '/especialistas', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
], 'RF-ESP-03..05');

const e_hu31 = carpeta('HU-31 · Mi información', [
    peticion('200 · Roberto ve sus datos y su horario', 'GET', '/especialistas/me', {
        auth: 'especialista', status: 200, tests: [datos, "pm.test('es Roberto', () => pm.expect(d.idEspecialista).to.eql(1));"],
    }),
    peticion('403 · el administrador no es especialista', 'GET', '/especialistas/me', { status: 403, code: 'SIN_PERMISO' }),
], 'RF-ESP-10 · RNF-PRI-03');

const e_hu28 = carpeta('HU-28 · Editar un especialista', [
    peticion('200 · cambiar celular y especialidad', 'PUT', '/especialistas/{{idEspecialista}}', {
        body: { ...MARIANA, contrasena: undefined, celular: '3106660009', especialidad: 'Periodoncia', updatedAt: '{{updatedAtEspecialista}}' },
        status: 200,
        tests: [datos, "pm.test('guardado', () => { pm.expect(d.celular).to.eql('3106660009'); pm.expect(d.especialidad).to.eql('Periodoncia'); });"],
    }),
    peticion('409 · versión vieja', 'PUT', '/especialistas/{{idEspecialista}}', {
        body: { ...MARIANA, contrasena: undefined, updatedAt: '{{updatedAtEspecialista}}' }, status: 409, code: 'DATOS_DESACTUALIZADOS',
    }),
    peticion('422 · campos vacíos', 'PUT', '/especialistas/{{idEspecialista}}', { body: { nombre: '' }, status: 422, code: 'VALIDACION' }),
], 'RF-ESP-06');

const e_hu29y30 = carpeta('HU-29 / HU-30 · Estado y eliminación', [
    peticion('409 · eliminar a una activa', 'DELETE', '/especialistas/{{idEspecialista}}', { status: 409, code: 'ESPECIALISTA_ACTIVO' }),
    peticion('200 · inactivar a Mariana (sin citas)', 'PATCH', '/especialistas/{{idEspecialista}}/estado', {
        body: { estado: 'INACTIVO' }, status: 200,
        tests: [datos, "pm.test('inactiva y con acción eliminar', () => { pm.expect(d.estado).to.eql('INACTIVO'); pm.expect(d.acciones).to.include('eliminar'); });"],
    }),
    peticion('409 · ya está inactiva', 'PATCH', '/especialistas/{{idEspecialista}}/estado', { body: { estado: 'INACTIVO' }, status: 409, code: 'MISMO_ESTADO' }),
    peticion('409 · su usuario no se borra desde /usuarios', 'DELETE', '/usuarios/{{idUsuarioEspecialistaNueva}}', {
        status: 409, code: 'USUARIO_CON_PENDIENTES',
        pre: ["pm.sendRequest({ url: pm.variables.replaceIn('{{baseUrl}}/especialistas/{{idEspecialista}}'), header: { Authorization: 'Bearer ' + pm.variables.get('tokenAdmin') } }, (e, r) => pm.collectionVariables.set('idUsuarioEspecialistaNueva', r.json().data.idUsuario));"],
    }),
    peticion('200 · eliminar a Mariana', 'DELETE', '/especialistas/{{idEspecialista}}', {
        status: 200, tests: ["pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));"],
    }),
    peticion('404 · ya no existe', 'GET', '/especialistas/{{idEspecialista}}', { status: 404, code: 'ESPECIALISTA_NO_EXISTE' }),
], 'RF-ESP-07..09 · RN-07. El 409 CITAS_POR_REASIGNAR y ESPECIALISTA_CON_CITAS se prueban en Jest.');

const carpetaEspecialistas = carpeta('004 - Especialistas', [e_hu24, e_hu25a27, e_hu31, e_hu28, e_hu29y30],
    'Spec 004 · HU-24..HU-31 · contrato: specs/004-especialistas/contracts/especialistas.api.md');

// ------------------------------------------------------------------ 005 - Horarios, novedades y asistencia
// Corre después de la 004. {{fechaNovedad}} = día hábil (lunes a viernes) a 35 días o más; {{fechaNovedad2}} = el siguiente.
const fechasNovedades = [
    '(() => {',
    "const iso = (d) => d.toISOString().slice(0, 10);",
    'const d = new Date(Date.now() - 5 * 3600 * 1000); d.setUTCDate(d.getUTCDate() + 35);',
    'while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);',
    "pm.collectionVariables.set('fechaNovedad', iso(d));",
    'd.setUTCDate(d.getUTCDate() + 1); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1);',
    "pm.collectionVariables.set('fechaNovedad2', iso(d));",
    '})();',
];
const NOVEDAD_ROBERTO = (extra = {}) => ({ idEspecialista: 1, fecha: '{{fechaNovedad}}', horaEntrada: '13:00', horaSalida: '18:00', motivo: 'Capacitación en la mañana', ...extra });

const h_hu32y33 = carpeta('HU-32 / HU-33 · Horario semanal', [
    peticion('201 · franja del domingo de Roberto', 'POST', '/horarios', {
        body: { idEspecialista: 1, diaSemana: 7, horaInicio: '08:00', horaFin: '12:00', consultorio: 'Consultorio 2' }, status: 201,
        tests: [datos, "pm.collectionVariables.set('idHorario', d.idHorario);", "pm.collectionVariables.set('updatedAtHorario', d.updatedAt);"],
    }),
    peticion('409 · se superpone (10:00–13:00)', 'POST', '/horarios', {
        body: { idEspecialista: 1, diaSemana: 7, horaInicio: '10:00', horaFin: '13:00' }, status: 409, code: 'HORARIO_SUPERPUESTO',
    }),
    peticion('422 · fin igual al inicio y fuera de 06:00–21:00', 'POST', '/horarios', {
        body: { idEspecialista: 1, diaSemana: 7, horaInicio: '05:00', horaFin: '05:00' }, status: 422, code: 'VALIDACION',
    }),
    peticion('403 · el especialista no configura horarios', 'POST', '/horarios', {
        auth: 'especialista', body: { idEspecialista: 1, diaSemana: 7, horaInicio: '14:00', horaFin: '16:00' }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('200 · filtrar por especialista y día', 'GET', '/horarios?especialista=1&dia=1', {
        auth: 'recepcion', status: 200, tests: ["pm.test('mañana y tarde del lunes', () => pm.expect(pm.response.json().meta.total).to.eql(2));"],
    }),
    peticion('200 · la recepción ajusta la hora de fin', 'PUT', '/horarios/{{idHorario}}', {
        auth: 'recepcion', body: { diaSemana: 7, horaInicio: '08:00', horaFin: '11:00', consultorio: 'Consultorio 2', updatedAt: '{{updatedAtHorario}}' }, status: 200,
        tests: ["pm.test('fin 11:00', () => pm.expect(pm.response.json().data.horaFin).to.eql('11:00'));"],
    }),
    peticion('409 · versión vieja', 'PUT', '/horarios/{{idHorario}}', {
        body: { diaSemana: 7, horaInicio: '08:00', horaFin: '10:00', updatedAt: '{{updatedAtHorario}}' }, status: 409, code: 'DATOS_DESACTUALIZADOS',
    }),
    peticion('200 · inactivar (DELETE lógico)', 'DELETE', '/horarios/{{idHorario}}', {
        status: 200, tests: ["pm.test('INACTIVO', () => pm.expect(pm.response.json().data.estado).to.eql('INACTIVO'));"],
    }),
    peticion('409 · ya está inactiva', 'PATCH', '/horarios/{{idHorario}}/estado', { body: { estado: 'INACTIVO' }, status: 409, code: 'MISMO_ESTADO' }),
    peticion('200 · el especialista solo ve sus franjas', 'GET', '/horarios', {
        auth: 'especialista', status: 200,
        tests: ["pm.test('todas de Roberto', () => pm.expect(pm.response.json().data.every((h) => h.idEspecialista === 1)).to.eql(true));"],
    }),
    peticion('403 · el paciente no ve horarios', 'GET', '/horarios', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
], 'RF-HOR-01..04 · RN-08. El 409 CITAS_AFECTADAS se prueba en Jest.');

const h_hu34a40 = carpeta('HU-34..HU-40 · Novedades', [
    peticion('201 · novedad PENDIENTE (entrada 13:00, salida 18:00)', 'POST', '/novedades', {
        body: NOVEDAD_ROBERTO(), status: 201,
        tests: [datos, "pm.test('pendiente', () => pm.expect(d.estado).to.eql('PENDIENTE'));", "pm.collectionVariables.set('idNovedad', d.idNovedad);", "pm.collectionVariables.set('updatedAtNovedad', d.updatedAt);"],
    }),
    peticion('200 · la agenda de ese día usa la novedad', 'GET', '/especialistas/1/disponibilidad?fecha={{fechaNovedad}}&tratamiento=1', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('sin horas de la mañana', () => pm.expect(JSON.stringify(pm.response.json().data)).to.not.include('\"09:00\"'));"],
    }),
    peticion('422 · jornada menor a 3 horas', 'POST', '/novedades', { body: NOVEDAD_ROBERTO({ fecha: '{{fechaNovedad2}}', horaSalida: '15:30' }), status: 422, code: 'VALIDACION' }),
    peticion('409 · ya hay una activa ese día', 'POST', '/novedades', { body: NOVEDAD_ROBERTO(), status: 409, code: 'NOVEDAD_DUPLICADA' }),
    peticion('200 · listar (activas primero)', 'GET', '/novedades', { status: 200 }),
    peticion('200 · buscar por especialista, rango y estado', 'GET', '/novedades?especialista=1&desde={{fechaNovedad}}&hasta={{fechaNovedad}}&estado=pendiente', {
        status: 200, tests: ["pm.test('una', () => pm.expect(pm.response.json().meta.total).to.eql(1));"],
    }),
    peticion('200 · mis novedades (Roberto)', 'GET', '/especialistas/me/novedades', { auth: 'especialista', status: 200 }),
    peticion('403 · el administrador no tiene «mis novedades»', 'GET', '/especialistas/me/novedades', { status: 403, code: 'SIN_PERMISO' }),
    peticion('200 · detalle con las citas del día', 'GET', '/novedades/{{idNovedad}}', {
        status: 200, tests: ["pm.test('citasDelDia', () => pm.expect(pm.response.json().data.citasDelDia).to.be.an('array'));"],
    }),
    peticion('200 · editar la hora de salida', 'PUT', '/novedades/{{idNovedad}}', {
        body: { ...NOVEDAD_ROBERTO({ horaSalida: '17:00' }), updatedAt: '{{updatedAtNovedad}}' }, status: 200,
    }),
    peticion('409 · editar una terminada', 'PUT', '/novedades/2', {
        body: { ...NOVEDAD_ROBERTO({ fecha: '{{fechaNovedad2}}' }), updatedAt: '2026-11-01T00:00:00.000-05:00' }, status: 409, code: 'NOVEDAD_NO_EDITABLE',
    }),
    peticion('200 · pasar a VIGENTE', 'PATCH', '/novedades/{{idNovedad}}/estado', { body: { estado: 'VIGENTE' }, status: 200 }),
    peticion('409 · volver a PENDIENTE', 'PATCH', '/novedades/{{idNovedad}}/estado', { body: { estado: 'PENDIENTE' }, status: 409, code: 'TRANSICION_INVALIDA' }),
    peticion('409 · una vigente no se elimina (sugiere cancelar)', 'DELETE', '/novedades/{{idNovedad}}', { status: 409, code: 'NOVEDAD_NO_ELIMINABLE' }),
    peticion('200 · terminarla', 'PATCH', '/novedades/{{idNovedad}}/estado', { body: { estado: 'TERMINADA' }, status: 200 }),
    peticion('201 · otra novedad pendiente', 'POST', '/novedades', {
        body: NOVEDAD_ROBERTO({ fecha: '{{fechaNovedad2}}', motivo: 'Registrada por error' }), status: 201,
        tests: ["pm.collectionVariables.set('idNovedad2', pm.response.json().data.idNovedad);"],
    }),
    peticion('200 · eliminar la pendiente', 'DELETE', '/novedades/{{idNovedad2}}', {
        status: 200, tests: ["pm.test('data = { eliminado: true }', () => pm.expect(pm.response.json().data).to.eql({ eliminado: true }));"],
    }),
    peticion('403 · el especialista no registra novedades', 'POST', '/novedades', { auth: 'especialista', body: NOVEDAD_ROBERTO(), status: 403, code: 'SIN_PERMISO' }),
], 'RF-HOR-05..14 · RN-09');

const h_hu41 = carpeta('HU-41 · Asistencia', [
    peticion('201 · la recepción registra la llegada de Roberto (hora del servidor)', 'POST', '/asistencias/llegada', {
        auth: 'recepcion', body: { idEspecialista: 1, horaLlegada: '03:00' }, status: 201,
        tests: [datos, "pm.test('hora del servidor', () => { pm.expect(d.horaLlegada).to.not.eql('03:00'); pm.expect(d.retraso).to.be.a('boolean'); });"],
    }),
    peticion('409 · Roberto ya tiene la llegada de hoy', 'POST', '/asistencias/llegada', { auth: 'especialista', body: {}, status: 409, code: 'LLEGADA_YA_REGISTRADA' }),
    peticion('200 · salida con el tiempo trabajado', 'POST', '/asistencias/salida', {
        auth: 'recepcion', body: { idEspecialista: 1 }, status: 200,
        tests: ["pm.test('minutosTrabajados', () => pm.expect(pm.response.json().data.minutosTrabajados).to.be.at.least(0));"],
    }),
    peticion('409 · la salida no se repite', 'POST', '/asistencias/salida', { auth: 'recepcion', body: { idEspecialista: 1 }, status: 409, code: 'SALIDA_YA_REGISTRADA' }),
    peticion('200 · resumen de la semana del 20 al 27 de noviembre de 2026', 'GET', '/asistencias?especialista=1&desde=2026-11-20&hasta=2026-11-27', {
        status: 200,
        tests: [datos, "pm.test('5 trabajados, 1 retraso, 1 inasistencia', () => pm.expect(d.resumen[0]).to.include({ diasTrabajados: 5, retrasos: 1, inasistencias: 1 }));"],
    }),
    peticion('422 · periodo mayor a 92 días', 'GET', '/asistencias?desde=2026-01-01&hasta=2026-11-27', { status: 422, code: 'VALIDACION' }),
    peticion('403 · el paciente no registra asistencia', 'POST', '/asistencias/llegada', { auth: 'paciente', body: { idEspecialista: 1 }, status: 403, code: 'SIN_PERMISO' }),
], 'RF-HOR-15, RF-HOR-16');

const carpetaHorarios = {
    ...carpeta('005 - Horarios y novedades', [h_hu32y33, h_hu34a40, h_hu41],
        'Spec 005 · HU-32..HU-41 · contrato: specs/005-horarios-novedades/contracts/horarios-novedades.api.md. ' +
        'Fechas dinámicas: {{fechaNovedad}} y {{fechaNovedad2}} (días hábiles a 35 días o más).'),
    event: [{ listen: 'prerequest', script: { type: 'text/javascript', exec: fechasNovedades } }],
};

// ------------------------------------------------------------------ 009 - Historia clínica
// Corre después de la 005. Semilla: historias 1 (Andrés, sin alergias) y 2 (Carolina, penicilina y látex), abiertas
// por Roberto; evolución 1 (cita 5) con su aclaración; odontograma de Andrés. {{idCita}} es la cita FUTURA que la
// carpeta 008 dejó REALIZADA (sirve para probar CITA_FUTURA).
const EVOLUCION_SIN_CITA = (extra = {}) => ({ motivoConsulta: 'Control posoperatorio', diagnostico: 'Evolución favorable', codigoCie10: 'K02.1', procedimiento: 'Revisión clínica', ...extra });

/** Carga binaria de un archivo clínico (HU-74): el cuerpo es el contenido, no JSON. */
function peticionArchivo(nombre, idHistoria, { contenido, tipoMime, query, auth = 'especialista', status, code, tests = [] }) {
    const exec = [`pm.test('HTTP ${status}', () => pm.response.to.have.status(${status}));`];
    exec.push(code
        ? `pm.test('error.code = ${code}', () => pm.expect(pm.response.json().error.code).to.eql('${code}'));`
        : "pm.test('ok = true', () => pm.expect(pm.response.json().ok).to.eql(true));");
    exec.push(...tests);
    return {
        name: nombre,
        request: {
            method: 'POST',
            header: [{ key: 'Authorization', value: `Bearer ${TOKENS[auth]}` }, { key: 'Content-Type', value: tipoMime }],
            url: `{{baseUrl}}/historias-clinicas/${idHistoria}/archivos?${query}`,
            body: { mode: 'raw', raw: contenido },
        },
        event: [{ listen: 'test', script: { type: 'text/javascript', exec } }],
    };
}

const hc_hu75 = carpeta('HU-75 · Consultar la historia (RN-17)', [
    peticion('200 · Roberto (tratante) ve la historia de Andrés', 'GET', '/pacientes/1/historia-clinica', {
        auth: 'especialista', status: 200,
        tests: [datos, "pm.test('sin alertas, evolución con aclaración y odontograma', () => { pm.expect(d.alertas).to.eql([]); pm.expect(d.evoluciones[0].aclaraciones).to.have.lengthOf(1); pm.expect(d.odontograma.length).to.be.at.least(4); pm.expect(d.documento).to.eql('RESERVADO'); });"],
    }),
    peticion('200 · el Administrador ve la de Carolina con sus alergias', 'GET', '/historias-clinicas/2', {
        status: 200,
        tests: [datos, "pm.test('alertas de alergia', () => pm.expect(d.alertas.map((a) => a.descripcion)).to.eql(['Penicilina', 'látex']));", "pm.collectionVariables.set('updatedAtHistoria', d.updatedAt);"],
    }),
    peticion('200 · RNF-SAF-01: la alerta sale en el detalle de su cita', 'GET', '/citas/2', {
        auth: 'recepcion', status: 200, tests: ["pm.test('alertas en la cita', () => pm.expect(pm.response.json().data.alertas).to.have.lengthOf(2));"],
    }),
    peticion('403 · la Recepcionista no ve historias clínicas', 'GET', '/historias-clinicas/1', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · el paciente tampoco', 'GET', '/historias-clinicas/1', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
    peticion('404 · no existe', 'GET', '/historias-clinicas/999', { status: 404, code: 'HISTORIA_NO_EXISTE' }),
    peticionPdf('200 · PDF con la marca «Documento reservado»', '/historias-clinicas/1/pdf', { auth: 'especialista', contiene: ['DOCUMENTO RESERVADO', 'EVOLUCIONES'] }),
], 'RF-HCL-12..14 · RN-17 · RNF-PRI-02 · RNF-SEG-07 (cada acceso queda en LOG_AUDITORIA).');

const hc_hu71 = carpeta('HU-71 · Historia y anamnesis', [
    peticion('409 · Andrés ya tiene historia (lleva a la existente)', 'POST', '/pacientes/1/historia-clinica', {
        auth: 'especialista', body: { antecedentesMedicos: 'x', antecedentesOdontologicos: 'y' }, status: 409, code: 'HISTORIA_YA_EXISTE',
        tests: ["pm.test('details.idHistoria = 1', () => pm.expect(pm.response.json().error.details.idHistoria).to.eql(1));"],
    }),
    peticion('403 · la apertura la firma el especialista', 'POST', '/pacientes/2/historia-clinica', {
        body: { antecedentesMedicos: 'x', antecedentesOdontologicos: 'y' }, status: 403, code: 'SIN_PERMISO',
    }),
    peticion('200 · Roberto actualiza la anamnesis de Carolina', 'PATCH', '/historias-clinicas/2/anamnesis', {
        auth: 'especialista',
        body: { antecedentesMedicos: 'Sin antecedentes de importancia', antecedentesOdontologicos: 'Sensibilidad al frío', alergias: 'Penicilina; látex; lidocaína', habitos: 'No fuma', updatedAt: '{{updatedAtHistoria}}' },
        status: 200, tests: [datos, "pm.test('3 alertas y 2 versiones de la anamnesis', () => { pm.expect(d.alertas).to.have.lengthOf(3); pm.expect(d.actualizacionesAnamnesis).to.have.lengthOf(2); });"],
    }),
    peticion('409 · versión vieja', 'PATCH', '/historias-clinicas/2/anamnesis', {
        auth: 'especialista', body: { antecedentesMedicos: 'x', antecedentesOdontologicos: 'y', updatedAt: '{{updatedAtHistoria}}' }, status: 409, code: 'DATOS_DESACTUALIZADOS',
    }),
    peticion('422 · antecedentes vacíos', 'PATCH', '/historias-clinicas/2/anamnesis', { auth: 'especialista', body: { updatedAt: '{{updatedAtHistoria}}' }, status: 422, code: 'VALIDACION' }),
], 'RF-HCL-01..03');

const hc_hu72y77 = carpeta('HU-72 / HU-77 · Evoluciones y consentimientos', [
    peticion('201 · evolución sin cita (hora del servidor y firma de Roberto)', 'POST', '/historias-clinicas/1/evoluciones', {
        auth: 'especialista', body: EVOLUCION_SIN_CITA(), status: 201,
        tests: [datos, "pm.test('firmada por Roberto', () => pm.expect(d.especialista.idEspecialista).to.eql(1));", "pm.collectionVariables.set('idEvolucion', d.idEvolucion);"],
    }),
    peticion('409 · la cita aún no ocurre', 'POST', '/historias-clinicas/1/evoluciones', {
        auth: 'especialista', body: EVOLUCION_SIN_CITA({ idCita: '{{idCita}}' }), status: 409, code: 'CITA_FUTURA',
    }),
    peticion('409 · una evolución no se modifica (sugiere aclaración)', 'PUT', '/evoluciones/1', {
        auth: 'especialista', body: { diagnostico: 'Otro' }, status: 409, code: 'EVOLUCION_INMUTABLE',
    }),
    peticion('201 · aclaración vinculada', 'POST', '/evoluciones/{{idEvolucion}}/aclaraciones', {
        auth: 'especialista', body: { texto: 'El paciente refiere menos sensibilidad que en la consulta anterior' }, status: 201,
        tests: ["pm.test('vinculada', () => pm.expect(pm.response.json().data.esAclaracionDe).to.eql(Number(pm.collectionVariables.get('idEvolucion'))));"],
    }),
    peticion('403 · el Administrador no firma evoluciones', 'POST', '/historias-clinicas/1/evoluciones', { body: EVOLUCION_SIN_CITA(), status: 403, code: 'SIN_PERMISO' }),
    peticion('409 · endodoncia sin consentimiento (RN-19)', 'POST', '/historias-clinicas/1/evoluciones', {
        auth: 'especialista', body: EVOLUCION_SIN_CITA({ tratamientos: [4], procedimiento: 'Endodoncia de la 46' }), status: 409, code: 'CONSENTIMIENTO_REQUERIDO',
    }),
    peticion('201 · consentimiento informado aceptado', 'POST', '/historias-clinicas/1/consentimientos', {
        auth: 'especialista', body: { idTratamiento: 4, textoVersion: 'v2026.1', aceptadoPor: 'Andrés Galvis (paciente)' }, status: 201,
    }),
    peticion('201 · ahora sí se registra la evolución', 'POST', '/historias-clinicas/1/evoluciones', {
        auth: 'especialista', body: EVOLUCION_SIN_CITA({ tratamientos: [4], procedimiento: 'Endodoncia de la 46' }), status: 201,
    }),
], 'RF-HCL-04..06 · RF-HCL-17, 18 · RN-18, RN-19');

const hc_hu73 = carpeta('HU-73 · Odontograma', [
    peticion('200 · odontograma FDI con leyenda accesible', 'GET', '/historias-clinicas/1/odontograma', {
        auth: 'especialista', status: 200,
        tests: [datos, "pm.test('32 permanentes y leyenda', () => { pm.expect(d.piezas.filter((p) => p.tipo === 'PERMANENTE')).to.have.lengthOf(32); pm.expect(d.leyenda.CARIES).to.include.keys('color', 'simbolo', 'etiqueta'); });"],
    }),
    peticion('201 · corona en la 36 (reemplaza la obturación vigente)', 'POST', '/historias-clinicas/1/odontograma', {
        auth: 'especialista', body: { pieza: 36, superficie: 'OCLUSAL', hallazgo: 'CORONA' }, status: 201,
    }),
    peticion('200 · historial de la 36', 'GET', '/historias-clinicas/1/odontograma/piezas/36', {
        auth: 'especialista', status: 200,
        tests: [datos, "pm.test('CORONA vigente; los anteriores en el historial', () => { pm.expect(d.historial.map((h) => h.hallazgo)).to.eql(['CORONA', 'OBTURADO', 'CARIES']); pm.expect(d.historial.filter((h) => h.vigente)).to.have.lengthOf(1); });"],
    }),
    peticion('422 · la pieza 19 no existe en FDI', 'POST', '/historias-clinicas/1/odontograma', {
        auth: 'especialista', body: { pieza: 19, superficie: 'OCLUSAL', hallazgo: 'CARIES' }, status: 422, code: 'VALIDACION',
    }),
], 'RF-HCL-07..09');

const hc_hu74 = carpeta('HU-74 · Radiografías e imágenes', [
    peticionArchivo('201 · adjuntar un PDF escaneado', 1, {
        contenido: '%PDF-1.4\n% consentimiento firmado escaneado', tipoMime: 'application/pdf', query: 'tipo=OTRO&descripcion=Consentimiento%20firmado', status: 201,
        tests: [datos, "pm.test('sin ruta interna, con url', () => { pm.expect(d).to.not.have.property('rutaPrivada'); pm.expect(d.url).to.include('/archivos-clinicos/'); });", "pm.collectionVariables.set('idArchivo', d.idArchivo);"],
    }),
    peticionArchivo('422 · formato no permitido (GIF)', 1, { contenido: 'GIF89a', tipoMime: 'image/gif', query: 'tipo=FOTO', status: 422, code: 'VALIDACION' }),
    peticionArchivo('422 · el contenido no es un PNG', 1, { contenido: 'no soy un png', tipoMime: 'image/png', query: 'tipo=FOTO', status: 422, code: 'VALIDACION' }),
    peticionPdf('200 · el tratante descarga el archivo', '/archivos-clinicos/{{idArchivo}}', { auth: 'especialista' }),
    peticion('403 · la Recepcionista no descarga archivos clínicos', 'GET', '/archivos-clinicos/{{idArchivo}}', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
], 'RF-HCL-10, 11 · RNF-PRI-04. El rechazo de más de 10 MB se prueba en Jest.');

const hc_hu76 = carpeta('HU-76 · Plan de tratamiento', [
    peticion('201 · endodoncia de la 36 y diseño de sonrisa: PROPUESTO con el total', 'POST', '/historias-clinicas/1/planes-tratamiento', {
        auth: 'especialista', body: { tratamientos: [{ idTratamiento: 4, pieza: 36 }, { idTratamiento: 5 }] }, status: 201,
        tests: [
            datos,
            "pm.test('total 1.850.000 y propuesto', () => { pm.expect(d.total).to.eql(1850000); pm.expect(d.estado).to.eql('PROPUESTO'); });",
            "pm.collectionVariables.set('idPlan', d.idPlan);",
            "pm.collectionVariables.set('idDetalle1', d.detalles[0].idDetalle);",
            "pm.collectionVariables.set('idDetalle2', d.detalles[1].idDetalle);",
        ],
    }),
    peticion('409 · un plan propuesto no avanza', 'PATCH', '/planes-tratamiento/{{idPlan}}/detalles/{{idDetalle1}}', {
        auth: 'especialista', body: { realizado: true }, status: 409, code: 'PLAN_NO_EN_EJECUCION',
    }),
    peticion('200 · el paciente lo acepta', 'PATCH', '/planes-tratamiento/{{idPlan}}/estado', { auth: 'especialista', body: { estado: 'ACEPTADO' }, status: 200 }),
    peticion('200 · endodoncia realizada: EN_CURSO al 50 %', 'PATCH', '/planes-tratamiento/{{idPlan}}/detalles/{{idDetalle1}}', {
        auth: 'especialista', body: { realizado: true }, status: 200,
        tests: [datos, "pm.test('en curso', () => { pm.expect(d.estado).to.eql('EN_CURSO'); pm.expect(d.avance.porcentaje).to.eql(50); });"],
    }),
    peticion('200 · el último ítem termina el plan', 'PATCH', '/planes-tratamiento/{{idPlan}}/detalles/{{idDetalle2}}', {
        auth: 'especialista', body: { realizado: true }, status: 200,
        tests: ["pm.test('terminado', () => pm.expect(pm.response.json().data.estado).to.eql('TERMINADO'));"],
    }),
    peticion('409 · un plan terminado no retrocede', 'PATCH', '/planes-tratamiento/{{idPlan}}/estado', {
        auth: 'especialista', body: { estado: 'PROPUESTO' }, status: 409, code: 'TRANSICION_INVALIDA',
    }),
], 'RF-HCL-15, 16');

const carpetaHistoria = carpeta('009 - Historia clínica', [hc_hu75, hc_hu71, hc_hu72y77, hc_hu73, hc_hu74, hc_hu76],
    'Spec 009 · HU-71..HU-77 · contrato: specs/009-historia-clinica/contracts/historia-clinica.api.md');

// ------------------------------------------------------------------ 012 - Tablero de indicadores
// Corre al final: las carpetas 008, 010 y 011 ya crearon y anularon cobros, así que valida estructura y reglas
// (RN-24, series completas, sinDatos) en lugar de montos fijos; los montos exactos los cubre Jest con la semilla.
const metodosCompletos = "pm.test('los tres métodos', () => pm.expect(d.porMetodo.map((m) => m.metodo)).to.eql(['EFECTIVO', 'TARJETA', 'TRANSFERENCIA']));";
const ix_seguridad = carpeta('Seguridad (401 · 403)', [
    peticion('401 · sin token', 'GET', '/indicadores/ingresos-dia', { auth: null, status: 401, code: 'TOKEN_REQUERIDO' }),
    peticion('403 · el paciente no ve el tablero', 'GET', '/indicadores/ingresos-dia', { auth: 'paciente', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · el especialista no ve el tablero', 'GET', '/indicadores/tratamientos-top', { auth: 'especialista', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · la recepción no ve el tablero mensual', 'GET', '/indicadores/mensual', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
    peticion('403 · la recepción no ve los insumos', 'GET', '/indicadores/insumos', { auth: 'recepcion', status: 403, code: 'SIN_PERMISO' }),
], 'research R-01: HU-91..93 con tablero.ver o cobros.ver; HU-95 con tablero.ver + insumos.ver; HU-96 con tablero.ver.');

const ix_hu91a94 = carpeta('HU-91 a HU-94 · Tablero del día', [
    peticion('200 · tratamientos por especialista (recepción)', 'GET', '/indicadores/tratamientos-por-especialista', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('a lo sumo un grupo destacado y con el máximo', () => { const max = Math.max(0, ...d.especialistas.map((e) => e.tratamientos)); pm.expect(d.especialistas.filter((e) => e.esMayor).every((e) => e.tratamientos === max && max > 0)).to.eql(true); });"],
    }),
    peticion('200 · día sin cobros -> 0 y sin datos', 'GET', '/indicadores/tratamientos-por-especialista?fecha=2025-01-02', {
        status: 200, tests: [datos, "pm.test('Sin datos para el periodo', () => { pm.expect(d.total).to.eql(0); pm.expect(d.mensaje).to.eql('Sin datos para el periodo'); });"],
    }),
    peticion('200 · top 5 del mes', 'GET', '/indicadores/tratamientos-top', {
        auth: 'recepcion', status: 200,
        tests: [datos, "pm.test('máximo 5, ordenado por cantidad', () => { pm.expect(d.tratamientos.length).to.be.at.most(5); const c = d.tratamientos.map((t) => t.cantidad); pm.expect(c).to.eql([...c].sort((a, b) => b - a)); });"],
    }),
    peticion('422 · mes inválido', 'GET', '/indicadores/tratamientos-top?mes=2026-13', { status: 422, code: 'VALIDACION' }),
    peticion('200 · ingresos del día por método', 'GET', '/indicadores/ingresos-dia', {
        auth: 'recepcion', status: 200,
        tests: [datos, metodosCompletos, "pm.test('total = suma de los métodos', () => pm.expect(d.total).to.be.closeTo(d.porMetodo.reduce((s, m) => s + m.total, 0), 0.001));"],
    }),
    peticion('200 · RN-24: el 2026-11-20 no suma el cobro anulado CB-000005', 'GET', '/indicadores/ingresos-dia?fecha=2026-11-20', {
        status: 200, tests: [datos, metodosCompletos, "pm.test('el pago del anulado no aparece', () => pm.expect(d.pagos).to.be.below(2));"],
    }),
    peticion('200 · HU-94 tratamientos activos (spec 007)', 'GET', '/tratamientos?estado=activo', {
        auth: 'recepcion', status: 200,
        tests: ["pm.test('solo activos y meta.total', () => { const b = pm.response.json(); pm.expect(b.data.every((t) => t.estado === 'ACTIVO')).to.eql(true); pm.expect(b.meta.total).to.be.a('number'); });"],
    }),
], 'RF-DES-01..04 · RN-24 · SC-002');

const ix_hu95y96 = carpeta('HU-95 / HU-96 · Insumos y tablero mensual (administrador)', [
    peticion('200 · insumos de la semana y alerta (umbral = mayor entre 5 y el mínimo)', 'GET', '/indicadores/insumos', {
        status: 200,
        tests: [datos, "pm.test('cada alerta está bajo su umbral', () => pm.expect(d.enAlerta.every((i) => i.existencia < i.umbral && i.umbral >= 5)).to.eql(true));"],
    }),
    peticion('200 · tablero del mes', 'GET', '/indicadores/mensual', {
        status: 200,
        tests: [datos, metodosCompletos.replace('d.porMetodo', 'd.pagosTotales.porMetodo'),
            "pm.test('series para los gráficos', () => { pm.expect(d.ganancias).to.have.property('facturadoNeto'); pm.expect(d.pagosPorEspecialista).to.be.an('array'); pm.expect(d.tratamientosTop).to.be.an('array'); pm.expect(d.insumos).to.be.an('array'); });"],
    }),
    peticion('200 · FR-007: mes sin datos', 'GET', '/indicadores/mensual?mes=2025-01', {
        status: 200, tests: [datos, "pm.test('sinDatos', () => { pm.expect(d.sinDatos).to.eql(true); pm.expect(d.mensaje).to.eql('Sin datos para el periodo'); });"],
    }),
    peticion('422 · mes inválido', 'GET', '/indicadores/mensual?mes=noviembre', { status: 422, code: 'VALIDACION' }),
], 'RF-DES-05..07');

const carpetaIndicadores = carpeta('012 - Tablero de indicadores', [ix_seguridad, ix_hu91a94, ix_hu95y96],
    'Spec 012 · HU-91..HU-96 · contrato: specs/012-tablero-indicadores/contracts/indicadores.api.md. Solo lectura; ' +
    'los montos exactos con la semilla se verifican en Jest (indicadores.api.test.js).');

// ------------------------------------------------------------------ scripts de colección
const firmarJwt = [
    '// Firma JWT HS256 con jwtSecret (el mismo JWT_SECRET de BACKEND/.env). Nunca guarde tokens ni el secreto en el repositorio.',
    '(() => { // función autoejecutable: Newman reutiliza el contexto entre peticiones',
    "const CryptoJS = require('crypto-js');",
    "const secreto = pm.variables.get('jwtSecret');",
    "if (!secreto || secreto.startsWith('COPIE_AQUI')) { throw new Error('Defina jwtSecret en el entorno (valor de JWT_SECRET en BACKEND/.env)'); }",
    "const b64url = (palabras) => CryptoJS.enc.Base64.stringify(palabras).replace(/=+$/, '').replace(/\\+/g, '-').replace(/\\//g, '_');",
    "const json = (obj) => b64url(CryptoJS.enc.Utf8.parse(JSON.stringify(obj)));",
    'function firmar(sub, segundos) {',
    '    const ahora = Math.floor(Date.now() / 1000);',
    "    const datos = json({ alg: 'HS256', typ: 'JWT' }) + '.' + json({ sub, iat: ahora, exp: ahora + segundos });",
    "    return datos + '.' + b64url(CryptoJS.HmacSHA256(datos, secreto));",
    '}',
    "pm.collectionVariables.set('tokenAdmin', firmar(Number(pm.variables.get('idUsuarioAdmin')), 3600));",
    "pm.collectionVariables.set('tokenRecepcion', firmar(Number(pm.variables.get('idUsuarioRecepcion')), 3600));",
    "pm.collectionVariables.set('tokenEspecialista', firmar(Number(pm.variables.get('idUsuarioEspecialista')), 3600));",
    "pm.collectionVariables.set('tokenPaciente', firmar(Number(pm.variables.get('idUsuarioPaciente')), 3600));",
    "pm.collectionVariables.set('tokenVencido', firmar(Number(pm.variables.get('idUsuarioAdmin')), -60));",
    '})();',
];
const contratoC3 = [
    "// Los PDF (spec 010) son binarios: la prueba de C3 aplica solo a las respuestas JSON.",
    "if (!String(pm.response.headers.get('Content-Type') || '').startsWith('application/pdf'))",
    "pm.test('Contrato C3: { ok, data, meta, error }', () => {",
    '    const b = pm.response.json();',
    "    pm.expect(Object.keys(b).sort()).to.eql(['data', 'error', 'meta', 'ok']);",
    "    if (b.ok) { pm.expect(b.error).to.eql(null); } else { pm.expect(b.data).to.eql(null); pm.expect(b.error).to.include.keys('code', 'message'); }",
    '});',
];

const coleccion = {
    info: {
        name: 'DentalCare API',
        description:
            'Colección de pruebas C8 de DentalCare (API REST /api/v1, sobre C3 { ok, data, meta, error }).\n\n' +
            '**Uso**: importe la colección y el entorno, ponga en `jwtSecret` el valor de `JWT_SECRET` de `BACKEND/.env` ' +
            '(no lo suba a Git) y recargue la base con `npm run db:cargar`: las carpetas dependen de la semilla y se ejecutan en orden.\n\n' +
            '**Newman**: `cd BACKEND && npm run test:postman` (recrea dentalcare_test, levanta la API y ejecuta la colección).',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    },
    event: [
        { listen: 'prerequest', script: { type: 'text/javascript', exec: firmarJwt } },
        { listen: 'test', script: { type: 'text/javascript', exec: contratoC3 } },
    ],
    variable: [
        { key: 'tokenAdmin', value: '' },
        { key: 'tokenPaciente', value: '' },
        { key: 'tokenVencido', value: '' },
        { key: 'idRol', value: '' },
        { key: 'updatedAt', value: '' },
        { key: 'updatedAtViejo', value: '' },
        { key: 'tokenRecepcion', value: '' },
        { key: 'tokenEspecialista', value: '' },
        { key: 'idUsuario', value: '' },
        { key: 'updatedAtUsuario', value: '' },
        { key: 'updatedAtUsuarioViejo', value: '' },
        { key: 'updatedAtPerfil', value: '' },
        { key: 'tokenLogin', value: '' },
        { key: 'tokenNuevo', value: '' },
        { key: 'tokenValentina', value: '' },
        { key: 'idRegistrado', value: '' },
        { key: 'idTratamiento', value: '' },
        { key: 'updatedAtTratamiento', value: '' },
        { key: 'updatedAtTratamientoViejo', value: '' },
        { key: 'fechaCita', value: '' },
        { key: 'fechaNavidad', value: '' },
        { key: 'idCita', value: '' },
        { key: 'updatedAtCita', value: '' },
        { key: 'updatedAtCitaViejo', value: '' },
        { key: 'idCitaPaciente', value: '' },
        { key: 'updatedAtCitaPaciente', value: '' },
        { key: 'fechaPrimeraCuota', value: '' },
        { key: 'totalCita', value: '' },
        { key: 'idCobroContado', value: '' },
        { key: 'idCobroPlan', value: '' },
        { key: 'idCobroPlan2', value: '' },
        { key: 'idPlanPago', value: '' },
        { key: 'idPago', value: '' },
        { key: 'idInsumo', value: '' },
        { key: 'fechaPacientes', value: '' },
        { key: 'idPacienteNuevo', value: '' },
        { key: 'idPacienteMenor', value: '' },
        { key: 'idCitaPaciente006', value: '' },
        { key: 'idEspecialista', value: '' },
        { key: 'updatedAtEspecialista', value: '' },
        { key: 'idUsuarioEspecialistaNueva', value: '' },
        { key: 'idHorario', value: '' },
        { key: 'updatedAtHorario', value: '' },
        { key: 'fechaNovedad', value: '' },
        { key: 'fechaNovedad2', value: '' },
        { key: 'idNovedad', value: '' },
        { key: 'updatedAtNovedad', value: '' },
        { key: 'idNovedad2', value: '' },
        { key: 'updatedAtHistoria', value: '' },
        { key: 'idEvolucion', value: '' },
        { key: 'idArchivo', value: '' },
        { key: 'idPlan', value: '' },
        { key: 'idDetalle1', value: '' },
        { key: 'idDetalle2', value: '' },
    ],
    item: [
        carpeta('001 - Roles y Permisos', [seguridad, hu08catalogo, hu01, hu03y05, hu04, hu02, hu08y10, hu09, hu06, hu07],
            'Spec 001 · HU-01..HU-10 · contrato: specs/001-roles-permisos/contracts/roles-permisos.api.md'),
        carpeta('002 - Gestión de Usuarios', [u_seguridad, u_hu11, u_hu12y13, u_hu14, u_hu15, u_hu16, u_hu18, u_hu17, u_hu19, u_roles],
            'Spec 002 · HU-11..HU-19 · contrato: specs/002-gestion-usuarios/contracts/usuarios.api.md'),
        carpeta('003 - Gestión de Acceso', [a_hu20, a_bloqueo, a_hu21, a_inactiva, a_hu23, a_hu22],
            'Spec 003 · HU-20..HU-23 · contrato: specs/003-gestion-acceso/contracts/acceso.api.md'),
        carpeta('007 - Tratamientos', [t_seguridad, t_hu50, t_hu54y55, t_hu51, t_hu52, t_hu53],
            'Spec 007 · HU-50..HU-55 · contrato: specs/007-tratamientos/contracts/tratamientos.api.md'),
        carpetaCitas,
        carpetaCobros,
        carpetaInsumos,
        carpetaIndicadores,
        carpetaPacientes,
        carpetaEspecialistas,
        carpetaHorarios,
        carpetaHistoria,
    ],
};

const entorno = {
    name: 'DentalCare · local',
    values: [
        { key: 'baseUrl', value: 'http://localhost:3000/api/v1', type: 'default', enabled: true },
        { key: 'jwtSecret', value: 'COPIE_AQUI_EL_JWT_SECRET_DE_BACKEND_ENV', type: 'secret', enabled: true },
        { key: 'idUsuarioAdmin', value: '1', type: 'default', enabled: true },
        { key: 'idUsuarioRecepcion', value: '2', type: 'default', enabled: true },
        { key: 'idUsuarioEspecialista', value: '3', type: 'default', enabled: true },
        { key: 'idUsuarioPaciente', value: '16', type: 'default', enabled: true },
    ],
    _postman_variable_scope: 'environment',
};

fs.mkdirSync(path.join(raiz, 'postman'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'postman', 'DentalCare.postman_collection.json'), JSON.stringify(coleccion, null, 2) + '\n');
fs.writeFileSync(path.join(raiz, 'postman', 'DentalCare.postman_environment.json'), JSON.stringify(entorno, null, 2) + '\n');
const contar = (items) => items.reduce((n, i) => n + (i.item ? contar(i.item) : 1), 0);
console.log(`Colección generada: ${contar(coleccion.item)} peticiones`);
