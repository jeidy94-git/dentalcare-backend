# Contrato de API: Pacientes

Base `/api/v1`. Todas las respuestas usan el sobre `{ ok, data, meta, error }` (C3). Las fechas y horas van en ISO-8601 con la zona de Bogotá; `fechaNacimiento` va como `AAAA-MM-DD`. Los enumerados se aceptan sin distinguir mayúsculas y se devuelven en MAYÚSCULAS.

> **Regla de inmutabilidad (research R-02, R-03)**: La identidad del paciente (nombre, apellido, documento, correo, celular, dirección y ciudad) vive en USUARIO, con las validaciones **reales** de la spec 002: `usuarioService.validarDatosPersonales` y `verificarDuplicados`.
> Por eso el correo es obligatorio y único, el celular es único (10–12 dígitos), no se acepta `RC` y el nombre tiene máximo 20 caracteres.

## Resumen

| Método | Ruta | Permiso | Éxito | HU |
|---|---|---|---|---|
| POST | `/pacientes` | `pacientes.crear` | 201 | HU-42 |
| GET | `/pacientes?page&limit&q&estado` | `pacientes.ver` | 200 | HU-43, HU-44 |
| GET | `/pacientes/me` | sesión + identidad (paciente) | 200 | HU-49 |
| PUT | `/pacientes/me` | sesión + identidad (paciente) | 200 | HU-49 |
| GET | `/pacientes/:id` | `pacientes.ver` | 200 | HU-45 |
| PUT | `/pacientes/:id` | `pacientes.editar` | 200 | HU-46 |
| PATCH | `/pacientes/:id/estado` | `pacientes.cambiar_estado` | 200 | HU-47 |
| DELETE | `/pacientes/:id` | `pacientes.eliminar` | 200 | HU-48 |

- `paciente.routes.js` se monta **después** de `paciente-citas` (008) y `paciente-cobros` (010). Así, `/me/citas`, `/me/cobros` y `/:id/citas` siguen siendo de esas specs.
- `/me` se declara **antes** que `/:id`.
- El rol PACIENTE **no** recibe permisos `pacientes.*`: `/me` funciona por identidad, como «Mis pagos» de la 010.
- Permisos sembrados (sin cambios): ADMINISTRADOR tiene todos; RECEPCIONISTA tiene `ver`, `crear`, `editar` y `cambiar_estado`, pero **no** `eliminar`.

**Errores comunes**:
- 401 `TOKEN_REQUERIDO` sin sesión.
- 403 `SIN_PERMISO`.
- 422 `VALIDACION`, con `details[campo]`.
- 404 `PACIENTE_NO_EXISTE` («Paciente no encontrado»).
- 409 `DUPLICADO`, con `details[campo] = 'Ya está registrado'`.

## Objetos

**Paciente (detalle)**
```json
{
  "idPaciente": 4, "idUsuario": 21,
  "nombre": "Sara", "apellido": "Ríos Mejía", "tipoDocumento": "TI", "numeroDocumento": "1036000602",
  "correo": "sara.rios@gmail.com", "celular": "3005550603", "direccion": "Calle 49 # 50-12", "ciudad": "Rionegro",
  "fechaNacimiento": "2014-03-08", "edad": 12, "menorDeEdad": true, "sexo": "F",
  "eps": "Sura", "contactoEmergencia": "Mario Restrepo", "telefonoEmergencia": "3005550602",
  "acudiente": { "nombre": "Diana Mejía", "tipoDocumento": "CC", "numeroDocumento": "43000111", "parentesco": "Madre", "celular": "3004440001" },
  "autorizaDatosSensibles": true, "fechaAutorizacion": "2026-11-29T22:40:00.000-05:00",
  "estado": "ACTIVO", "fichaCompleta": true,
  "alertas": [],
  "proximasCitas": [{ "idCita": 9, "fecha": "2026-12-16", "horaInicio": "16:30", "horaFin": "17:15", "estado": "PENDIENTE",
                      "especialista": { "idEspecialista": 1, "nombre": "Roberto", "apellido": "Martínez" } }],
  "saldoPendiente": 0,
  "acciones": { "editar": true, "cambiarEstado": true, "eliminar": false },
  "createdAt": "…", "updatedAt": "…"
}
```

**Detalles de los campos**:
- `acudiente`: `null` si no tiene. Solo se guarda para menores de edad (R-06).
- `fichaCompleta: false`: Los pacientes registrados en línea (003) no tienen PACIENTE_FICHA. En ese caso, `fechaNacimiento`, `sexo`, `eps`, `contactoEmergencia`, `telefonoEmergencia`, `edad` y `menorDeEdad` son `null`.
- `alertas`: Viene del puerto `alertas`. Es `[]` hasta que la spec 009 lo implemente.
- `proximasCitas`: Citas PENDIENTES que aún no empiezan (`citaService.dePaciente(id, { soloFuturas: true })`).
- `saldoPendiente`: Saldo en pesos de los cobros no anulados (`cobroService.dePaciente`).
- `alertas`, `proximasCitas`, `saldoPendiente` y `acciones` solo vienen en el detalle del personal.
- `acciones.editar` es `false` si el paciente está INACTIVO o si falta el permiso (RNF-USA-02).
- `acciones.eliminar` es `false` si el paciente tiene registros (citas o cobros) o si falta `pacientes.eliminar`.

**Fila del listado**: `{ idPaciente, nombre, apellido, tipoDocumento, numeroDocumento, celular, estado, fichaCompleta }`.

## POST /pacientes (HU-42)

**Cuerpo**:
```
{ nombre, apellido, tipoDocumento, numeroDocumento, fechaNacimiento, sexo?, correo, celular, direccion, ciudad,
  eps, contactoEmergencia, telefonoEmergencia, autorizaDatosSensibles: true,
  acudiente?: { nombre, tipoDocumento, numeroDocumento, parentesco, celular? } }
```

**Proceso**: En una transacción, crea:
1. Un USUARIO con rol PACIENTE y una contraseña aleatoria que nadie conoce. El paciente activa su acceso con «Olvidé mi contraseña» de la 003 (R-04, R-05).
2. La fila de PACIENTE, con `crearFichaMinima` de la 003.
3. Las filas de PACIENTE_FICHA y, si aplica, PACIENTE_ACUDIENTE.

| Caso | Respuesta |
|---|---|
| Datos completos | 201, detalle del paciente ACTIVO |
| Campos vacíos o inválidos (todos juntos) | 422 `VALIDACION` con `details[campo]` |
| `autorizaDatosSensibles` distinto de `true` | 422 `details.autorizaDatosSensibles` (Ley 1581) |
| Menor de 18 años sin `acudiente` | 422 `details.acudiente` («Obligatorio para menores de 18 años…») |
| Acudiente incompleto | 422 `details['acudiente.nombre' \| 'acudiente.tipoDocumento' \| 'acudiente.numeroDocumento' \| 'acudiente.parentesco']` |
| `tipoDocumento: 'RC'` | 422 `details.tipoDocumento` («El registro civil (RC) aún no está soportado…») |
| Documento, correo o celular de otra cuenta | 409 `DUPLICADO` con `details.numeroDocumento` / `correo` / `celular` |

### Validaciones

**Identidad** (las de la 002):

| Campo | Regla |
|---|---|
| `nombre` | 1–20 caracteres |
| `apellido` | 1–40 caracteres |
| `correo` | Obligatorio, ≤40 caracteres; se guarda en minúsculas |
| `tipoDocumento` | CC, CE, TI o PAS |
| `numeroDocumento` | 5–13 letras o dígitos. En CC y TI, primero se quitan puntos, espacios y guiones («1.036.555» → «1036555») |
| `celular` | 10–12 dígitos |
| `direccion` | ≤50 caracteres |
| `ciudad` | ≤40 caracteres |

**Ficha** (de la 006):

| Campo | Regla |
|---|---|
| `fechaNacimiento` | `AAAA-MM-DD`, en el pasado y hasta 120 años |
| `sexo` | F, M u OTRO (opcional) |
| `eps` | 2–60 caracteres |
| `contactoEmergencia` | 3–80 caracteres |
| `telefonoEmergencia` | 7–13 dígitos |

**Acudiente** (obligatorio para menores de 18 años, calculados con la fecha de Bogotá):

| Campo | Regla |
|---|---|
| `nombre` | 3–80 caracteres |
| `tipoDocumento` | CC, CE o PAS |
| `numeroDocumento` | Documento válido |
| `parentesco` | 3–30 caracteres |
| `celular` | 10–13 dígitos (opcional) |

## GET /pacientes (HU-43, HU-44)

- `q`: Busca en el nombre completo, el documento y el celular. Si `q` tiene dígitos, también busca solo sus dígitos: `q=1.036.000.101` encuentra `1036000101`. Los comodines `%` y `_` se buscan como texto literal.
- `estado`: `ACTIVO` o `INACTIVO`. Cualquier otro valor responde 422.
- `page` (por defecto 1) y `limit` (por defecto 10, máximo 100), como en el resto de la API.
- Orden: apellido, nombre.
- Respuesta: `data: [fila]` y `meta: { page, limit, total }`.
- Sin resultados: `data: []`. El frontend muestra «No hay pacientes registrados» o «No se encontraron pacientes», según haya `q` o no.

## GET /pacientes/:id (HU-45)

- Devuelve el detalle completo.
- **No** incluye diagnósticos ni evoluciones (FR-007). La 009 los expondrá en sus propias rutas con `historia-clinica.ver`, permiso que la Recepcionista no tiene.
- Un `:id` que no sea un entero positivo responde 422 `details.id`.

## PUT /pacientes/:id (HU-46)

- Usa el mismo cuerpo y las mismas validaciones de `POST`. `autorizaDatosSensibles` no se pide de nuevo.
- Actualiza USUARIO y hace *upsert* de la ficha y del acudiente en una transacción. Así completa la ficha de los pacientes registrados en línea (R-07).

| Caso | Respuesta |
|---|---|
| Datos válidos | 200, detalle actualizado. La 008 y la 010 ven los mismos datos (una sola fuente) |
| Paciente inactivo | 409 `PACIENTE_INACTIVO` («No se puede editar un paciente inactivo») |
| Documento, correo o celular de otra cuenta | 409 `DUPLICADO` |

## PATCH /pacientes/:id/estado (HU-47)

**Cuerpo**: `{ estado: 'ACTIVO'|'INACTIVO', confirmar?: boolean }`

| Caso | Respuesta |
|---|---|
| Cambio válido | 200, detalle con `citasCanceladas: [idCita…]` |
| `estado` fuera de la lista o `confirmar` no booleano | 422 `VALIDACION` |
| Mismo estado | 409 `MISMO_ESTADO` |
| INACTIVO con citas pendientes futuras y sin `confirmar: true` | 409 `PACIENTE_CON_CITAS_PENDIENTES`, `details.citas: [{ idCita, fecha, horaInicio, horaFin, especialista, estado }]`. No se cambia nada |
| INACTIVO con `confirmar: true` | 200. Cada cita se cancela con `citaService.cambiarEstado` y el motivo «Paciente inactivado» (R-09) |

- La cuenta en USUARIO **no** se inactiva: el paciente sigue viendo su historial y sus pagos.
- La 008 y la 010 ya impiden crearle citas y cobros (409 `PACIENTE_INACTIVO`, FR-010).

## DELETE /pacientes/:id (HU-48)

| Caso | Respuesta |
|---|---|
| Sin citas, cobros ni historia clínica | 200 `{ eliminado: true }`. Borra PACIENTE, sus tablas satélite (CASCADE) y su cuenta, si tiene rol PACIENTE |
| Con registros | 409 `PACIENTE_CON_REGISTROS` («…se conservan 15 años; puede inactivarlo»), `details: { usos: [{ tipo, cantidad }], sugerencia: 'INACTIVAR' }` |

Los `usos` salen del registro `pacienteService.usos`. Hoy incluye `citas` (008) y `cobros` (010). La 009 debe registrar `historia_clinica`:

```js
const pacienteService = require('./paciente.service');
pacienteService.usos.registrar(pacienteService.TIPOS_USO.HISTORIA_CLINICA, async (idPaciente) => [...]);
```

## GET /pacientes/me · PUT /pacientes/me (HU-49)

- **GET**: Devuelve el paciente del usuario en sesión, sin `acciones`, `alertas`, `proximasCitas` ni `saldoPendiente`. Las citas y los pagos tienen su propio portal en la 008 y la 010.
- **PUT** (actualización parcial): Solo acepta `celular`, `direccion`, `ciudad`, `eps`, `contactoEmergencia` y `telefonoEmergencia` (R-08, aprobado por el PO).

| Caso | Respuesta |
|---|---|
| Campos permitidos y válidos | 200, mis datos actualizados |
| Campo no permitido (`numeroDocumento`, `correo`, `nombre`…) | 422, `details[campo] = 'No puede modificar este dato'` |
| Cuerpo sin ningún campo permitido | 422 `details.datos` |
| `eps` o emergencia sin ficha completa | 409 `FICHA_INCOMPLETA` (la completa la recepción) |
| Celular de otra cuenta | 409 `DUPLICADO` |
| La sesión no es de un paciente | 403 `SIN_PERMISO` («Solo un paciente usa este portal») |

## Bitácora (RNF-SEG-07)

En `LOG_AUDITORIA` con `entidad = 'PACIENTE'` se registran `CREAR_PACIENTE`, `EDITAR_PACIENTE`, `CAMBIAR_ESTADO_PACIENTE` (con las citas canceladas en `detalle`), `ELIMINAR_PACIENTE` y `EDITAR_MIS_DATOS_PACIENTE`.

## Puerto `pacientes` (sin cambios)

La 006 **no** llama a `configurar('pacientes', …)`. La implementación por defecto de la 008 (`integraciones/pacientes.js`) sigue siendo correcta, porque la identidad no se movió de USUARIO.
