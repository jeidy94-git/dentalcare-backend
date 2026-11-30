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
], 'RF-TRT-05 · RN-13. El 409 TRATAMIENTO_EN_USO necesita citas o cobros (specs 008/010); por ahora se prueba en Jest con un verificador simulado.');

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
], 'FR-027 · RN-28. En Newman (FESTIVOS_MODO=local) la fuente es calculo-local; con red y FESTIVOS_MODO=api, nager.');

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
