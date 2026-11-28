// Genera postman/DentalCare.postman_collection.json y postman/DentalCare.postman_environment.json
// Uso: npm run postman:generar   (escribe en <raíz>/postman/)
// Cada spec agrega su carpeta en este archivo; no edite el JSON a mano.
const fs = require('fs');
const path = require('path');
const raiz = path.join(__dirname, '..', '..');

const TOKENS = { admin: '{{tokenAdmin}}', paciente: '{{tokenPaciente}}', vencido: '{{tokenVencido}}', invalido: 'token.mal.formado' };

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
], 'RF-ROL-12 · RF-ROL-13 · RN-01. El 409 ROL_CON_USUARIOS necesita asignar usuarios (spec 002); por ahora se prueba en Jest.');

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
    ],
    item: [
        carpeta('001 - Roles y Permisos', [seguridad, hu08catalogo, hu01, hu03y05, hu04, hu02, hu08y10, hu09, hu06, hu07],
            'Spec 001 · HU-01..HU-10 · contrato: specs/001-roles-permisos/contracts/roles-permisos.api.md'),
    ],
};

const entorno = {
    name: 'DentalCare · local',
    values: [
        { key: 'baseUrl', value: 'http://localhost:3000/api/v1', type: 'default', enabled: true },
        { key: 'jwtSecret', value: 'COPIE_AQUI_EL_JWT_SECRET_DE_BACKEND_ENV', type: 'secret', enabled: true },
        { key: 'idUsuarioAdmin', value: '1', type: 'default', enabled: true },
        { key: 'idUsuarioPaciente', value: '16', type: 'default', enabled: true },
    ],
    _postman_variable_scope: 'environment',
};

fs.mkdirSync(path.join(raiz, 'postman'), { recursive: true });
fs.writeFileSync(path.join(raiz, 'postman', 'DentalCare.postman_collection.json'), JSON.stringify(coleccion, null, 2) + '\n');
fs.writeFileSync(path.join(raiz, 'postman', 'DentalCare.postman_environment.json'), JSON.stringify(entorno, null, 2) + '\n');
const contar = (items) => items.reduce((n, i) => n + (i.item ? contar(i.item) : 1), 0);
console.log(`Colección generada: ${contar(coleccion.item)} peticiones`);
