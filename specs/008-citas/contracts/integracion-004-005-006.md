# Contrato de integración: Citas (008) ↔ Especialistas (004) · Horarios y novedades (005) · Pacientes (006)

**Para**: las compañeras que desarrollan las specs 004, 005 y 006 en paralelo.
**Objetivo**: que la 008 funcione hoy y que, al fusionar sus ramas, nada se rompa.

## 1. Qué tablas suyas crea la 008 (mínimas)

En `schema.sql`, la 008 crea las secciones «PROPIEDAD DE LA SPEC 004/005 (creada por la 008)» con **solo** estas columnas, nombradas como en sus specs:

- **ESPECIALISTA**: `id_especialista`, `id_usuario` (UNIQUE, FK USUARIO), `estado` ('ACTIVO'|'INACTIVO'), `created_at` y `updated_at`.
- **HORARIO**: `id_horario`, `id_especialista`, `dia_semana` (1 = lunes … 7 = domingo), `hora_inicio`, `hora_fin`, `consultorio` (NULL), `estado` ('ACTIVO'|'INACTIVO') y timestamps.
- **NOVEDAD**: `id_novedad`, `id_especialista`, `fecha`, `hora_entrada`, `hora_salida`, `motivo`, `estado` ('PENDIENTE'|'VIGENTE'|'CANCELADA'|'TERMINADA') y timestamps.

**Al fusionar**: Reemplacen esa sección con su definición completa, **conservando** estas columnas, sus nombres y estos valores de `estado` (en MAYÚSCULAS, como el resto de la BD). Pueden agregar columnas e índices.

**La 008 depende además de estas FK**:
- `CITA.id_especialista → ESPECIALISTA.id_especialista`.
- `CITA.id_paciente → PACIENTE.id_paciente`.

Ninguna de las dos tiene ON DELETE: un especialista o paciente con citas no se borra (RN-07 y RN-11).

## 2. Qué puertos usa la 008 (`BACKEND/src/integraciones/`)

La 008 **nunca** consulta sus tablas fuera de estos puertos. Cada uno trae una implementación por defecto que pueden reemplazar con `configurar(nombre, implementacion)`:

```js
// En su módulo, al arrancar (p. ej. al final de especialista.service.js):
const { configurar } = require('../integraciones');
configurar('especialistas', { obtener, idPorUsuario, listarActivos });
```

| Puerto | Método | Devuelve | Dueña |
|---|---|---|---|
| `especialistas` | `obtener(idEspecialista)` | `{ idEspecialista, idUsuario, nombre, apellido, estado }` o `null` | 004 |
| | `idPorUsuario(idUsuario)` | `idEspecialista` o `null` | 004 |
| | `listarActivos()` | `[{ idEspecialista, nombre, apellido }]` | 004 |
| `agenda` | `franjasDelDia(idEspecialista, 'YYYY-MM-DD')` | `[{ horaInicio: 'HH:MM', horaFin: 'HH:MM' }]` ordenadas | 005 |
| `pacientes` | `obtener(idPaciente)` | `{ idPaciente, idUsuario, nombre, apellido, tipoDocumento, numeroDocumento, correo, celular, estado }` o `null` | 006 |
| | `idPorUsuario(idUsuario)` | `idPaciente` o `null` | 006 |
| | `obtenerVarios(ids[])` | `Map<idPaciente, paciente>` en una consulta | 006 |
| `alertas` | `dePaciente(idPaciente)` | `[{ tipo, descripcion }]` (alergias y alertas médicas, RNF-SAF-01) | 006 o 009 |
| `cobros` | `estadoCobro(idCita)` | `{ cobrada: false }` o `{ cobrada: true, idCobro, numero }` | 010 (ya implementado: lo configura `cobro.service` al cargarse) |

**Ampliación de la spec 010 (aditiva)**: `tipoDocumento`, `celular` y `obtenerVarios` los agregó la 010 para el comprobante en PDF y la lista de pagos pendientes. `configurar('pacientes', …)` exige los tres métodos. Detalle en [specs/010-cobros-pagos/contracts/integracion-006-009-012.md](../../010-cobros-pagos/contracts/integracion-006-009-012.md) §2.

**Supuesto de la 008 sobre NOVEDAD (por confirmar con la 005)**: Si existe una novedad **VIGENTE** del especialista para esa fecha, ese día atiende **solo** de `hora_entrada` a `hora_salida` (reemplaza su horario semanal). Si no, atiende en sus franjas ACTIVAS de `HORARIO` para ese `dia_semana`. Si la 005 lo define distinto, solo cambia su implementación de `agenda.franjasDelDia`.

## 3. Qué ofrece la 008 a otras specs

| Para | Qué | Cómo |
|---|---|---|
| 004 (RN-07: no eliminar especialistas con citas pendientes) y 005 (RN-08: no reducir franjas con citas futuras) | Citas pendientes futuras de un especialista | `citaService.pendientesFuturasDeEspecialista(idEspecialista, { fecha?, diaSemana? })` |
| 006 (RN-11: no eliminar pacientes con citas; detalle con próximas citas) | Citas de un paciente | `citaService.dePaciente(idPaciente, { soloFuturas })` |
| 002 (HU-16 esc. 3: reasignar antes de inactivar) | Verificador `citas_futuras` | Ya registrado en `pendientes.service` |
| 007 (RN-13: no eliminar tratamientos usados) | Verificador `citas` | Ya registrado en `tratamientoService.usos` |

Ambas funciones devuelven objetos `Cita` del contrato de la API (con `tratamientos`, `total`, `recordatorio` y `acciones`). Uso: `const citaService = require('./cita.service');`.

**Para la 009**: la v2 impedía eliminar una cita con consulta registrada (`CITA_CON_CONSULTA`). Hoy la 008 bloquea la eliminación de citas REALIZADAS o cobradas (puerto `cobros`). Si la 009 permite consultas en citas canceladas, debe pedir un puerto adicional para esa verificación.

## 4. Rutas compartidas

La 008 monta enrutadores **adicionales** en rutas que también usarán ustedes:

- **`/especialistas`**: `GET /especialistas/:id/disponibilidad` y `GET /especialistas/me/citas`.
- **`/pacientes`**: `GET`/`POST /pacientes/me/citas`, `PUT /pacientes/me/citas/:id` y `PATCH /pacientes/me/citas/:id/cancelacion`.

Sus enrutadores **no deben** definir esas mismas rutas.

**Atención con `/:id`**: Express no confunde `/me/citas` con `/:id`, porque tienen distinto número de segmentos. Pero si definen `GET /me`, debe declararse antes que `GET /:id`.

## 5. Semilla

La 008 siembra `ESPECIALISTA` 1 (usuario 3, Roberto), sus 10 `HORARIO` (lunes a viernes) y una `NOVEDAD` VIGENTE. Si su semilla usa otros ids, avísenme para alinear las citas semilla.
