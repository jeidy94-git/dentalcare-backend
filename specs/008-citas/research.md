# Investigación (Phase 0): Citas

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-28

Las reglas vienen de la spec y de sus aclaraciones del 2026-11-28: RN-14, RN-15, RN-16 y RN-28 (nueva, festivos).

---

## R-01 · Desacoplamiento con 004, 005 y 006: tablas mínimas y puertos

- **Decisión** (aprobada por el PO): La 008 necesita datos de specs que se desarrollan en paralelo. Se resuelve en dos niveles.

### 1. Tablas mínimas con los nombres de la spec dueña

Se crean en `schema.sql`, en una sección marcada «PROPIEDAD DE LA SPEC 00X (creada por la 008)».

| Tabla | Columnas que crea la 008 | Spec dueña que la amplía |
|---|---|---|
| `ESPECIALISTA` | `id_especialista`, `id_usuario` (UNIQUE, FK), `estado`, `created_at`, `updated_at` | 004 (tipo, especialidad, registro_profesional, color_agenda…) |
| `HORARIO` | `id_horario`, `id_especialista`, `dia_semana` (1–7), `hora_inicio`, `hora_fin`, `consultorio`, `estado`, timestamps | 005 (validaciones RN-08 y su CRUD) |
| `NOVEDAD` | `id_novedad`, `id_especialista`, `fecha`, `hora_entrada`, `hora_salida`, `motivo`, `estado` (PENDIENTE/VIGENTE/CANCELADA/TERMINADA), timestamps | 005 (RN-09 y su CRUD) |
| `PACIENTE` | Ya existe (ficha mínima de la spec 003) | 006 |

- **Datos personales**: El nombre, documento y correo del especialista viven en USUARIO (decisión de la spec 002). La 004 no los duplica.
- **Por qué funciona**: Las tablas se crean con los nombres y tipos de las specs 004 y 005. Al fusionar, el conflicto en `schema.sql` es textual y se resuelve conservando la versión ampliada de la dueña. La 008 nunca lee columnas que no estén en esta lista mínima.

### 2. Puertos (`src/integraciones/`)

La 008 no consulta esas tablas directamente: lo hace por **puertos** con una implementación por defecto.

| Puerto | Métodos | Implementación por defecto | La reemplaza |
|---|---|---|---|
| `especialistas` | `obtener(id)`, `idPorUsuario(idUsuario)`, `listarActivos()` | SQL sobre `ESPECIALISTA` + `USUARIO` | 004 |
| `agenda` | `franjasDelDia(idEspecialista, fecha)` → `[{ horaInicio, horaFin }]` | Novedad VIGENTE del día ⇒ su franja; si no, las franjas ACTIVAS de `HORARIO` para ese `dia_semana` | 005 |
| `pacientes` | `obtener(id)`, `idPorUsuario(idUsuario)` | SQL sobre `PACIENTE` + `USUARIO` | 006 |
| `alertas` | `dePaciente(idPaciente)` → `[]` | Sin alertas | 006/009 (alergias, RNF-SAF-01) |
| `cobros` | `estadoCobro(idCita)` → `{ cobrada: false }` | No cobrada | 010 |

- **API**: `integraciones/index.js` exporta `puertos` y `configurar(nombre, implementacion)`. La spec dueña llama a `configurar` al fusionarse, y las pruebas lo usan para simular escenarios.
- **Interpretación de NOVEDAD**: Es una suposición de la 008, documentada en el contrato de integración. Una novedad **VIGENTE** de una fecha **reemplaza** el horario semanal de ese día por `[hora_entrada, hora_salida]` («cambio puntual de horario»). Si la 005 la define distinto, solo cambia su implementación del puerto `agenda`.
- **Alternativa descartada**: Usar solo puertos sin tablas. CITA quedaría sin FK hacia ESPECIALISTA (constitución IV).

## R-02 · Festivos con Nager.Date (RN-28, FR-026, FR-027)

- **Servicio**: `services/festivos.service.js`.
  - Llama a `GET ${FESTIVOS_URL}/{anio}/CO` con `fetch` nativo y un tiempo máximo de `FESTIVOS_TIMEOUT_MS` (3000 por defecto, con `AbortSignal.timeout`).
  - Sin API key y **sin enviar datos personales**: solo el año y el país.
- **Respuesta de la fuente** (verificada el 2026-11-28): 200 con un arreglo de `{ date, localName, name, countryCode, fixed, global, types[] }`. Para 2026 son 19 entradas. Un año fuera de rango → 400.
- **Validación**: Se exige un arreglo de objetos con `date` YYYY-MM-DD y `localName` de tipo texto. Una respuesta distinta se trata como falla y pasa al respaldo.
- **Caché**: `Map<anio, { festivos, fuente, vence }>` con una vigencia de 24 h, para recoger correcciones de la fuente sin reiniciar el servidor. Solo se cachea lo que viene de Nager.Date.
- **Respaldo** (aprobado por el PO): `calcularFestivosColombia(anio)` produce los 18 festivos de ley:
  - **Fijos**: 1 ene, 1 may, 20 jul, 7 ago, 8 dic y 25 dic.
  - **Ley Emiliani** (se trasladan al lunes siguiente): 6 ene, 19 mar, 29 jun, 15 ago, 12 oct, 1 nov y 11 nov.
  - **Según la Pascua** (algoritmo anónimo gregoriano):
    - Jueves Santo (P−3) y Viernes Santo (P−2).
    - Ascensión (P+43), Corpus Christi (P+64) y Sagrado Corazón (P+71), ya trasladados al lunes.
  - No se cachea, para reintentar la API en la siguiente consulta.
  - **Prueba de validación**: El cálculo de 2026 coincide con las 18 fechas de ley que devolvió Nager.Date.
- **Ajustes**: `FESTIVOS_EXCLUIR=YYYY-MM-DD,…` y `FESTIVOS_INCLUIR=YYYY-MM-DD:Nombre,…` se aplican sobre cualquier fuente.
  - Por defecto están vacíos. El PO debe confirmar la «Virgen de Chiquinquirá» del 13 de julio, que Nager.Date marca como `Public`.
- **Modo**: `FESTIVOS_MODO=api|local`. Por defecto es `api`; las pruebas usan `local`, deterministas y sin red.
- **Uso**:
  - `esFestivo(fecha)` → `{ festivo, nombre }`.
  - Al crear y reprogramar (staff y paciente): 422 `FECHA_FESTIVA` con `details.fecha` = «Es festivo: {localName}».
  - La disponibilidad salta los festivos.
- **Endpoint**: `GET /citas/festivos?anio=YYYY` → `{ anio, fuente: 'nager' | 'cache' | 'calculo-local', festivos: [{ fecha, nombre }], ajustes: { excluidos, incluidos } }`.
  - `anio` admite 2000–2100 (422 fuera de ese rango) y vale el año actual si no se envía.
  - Solo exige estar autenticado, porque pacientes y personal consultan el calendario.
- **Dependencia externa**: No se instala ningún paquete (`fetch` es nativo en Node 20). Si el servicio cae, el sistema sigue funcionando con el respaldo. Se documenta en *Complexity Tracking* como dependencia operativa.

## R-03 · Alcance por identidad (RNF-PRI-03)

- **Cálculo del alcance**: `alcanceDe(actor)` se calcula con los puertos:
  - Si el usuario tiene ficha de paciente → `{ tipo: 'paciente', idPaciente }`.
  - Si no, y es especialista → `{ tipo: 'especialista', idEspecialista }`.
  - Si no → `{ tipo: 'personal' }`.
- **Efecto en el servicio**:

| Operación | Personal | Especialista | Paciente |
|---|---|---|---|
| `GET /citas`, `/citas/:id`, `/citas/:id/tratamientos` | todas | solo las suyas (filtro forzado; otra → 403) | solo las suyas (otra → **403**, HU-67 esc. 2) |
| `POST`, `PUT`, `DELETE /citas`, tratamientos | ✅ | 403 | 403 (usa el portal) |
| `PATCH /citas/:id/estado` | ✅ | solo sus citas (HU-62) | 403 (usa `…/cancelacion`) |
| Portal `/pacientes/me/citas*` | 403 | 403 | ✅ sus citas |
| Portal `/especialistas/me/citas` | 403 | ✅ su agenda | 403 |

- **Permisos**: El permiso del endpoint se sigue exigiendo y el alcance se aplica **además**. Los portales exigen solo autenticación más la identidad, como `/usuarios/me`.
- **Semilla**: RECEPCIONISTA recibe `citas.editar` (HU-60 y HU-63 la nombran). PACIENTE y ESPECIALISTA conservan sus permisos de transición (RN-02), contenidos por el alcance.

## R-04 · Tiempo y zona horaria

- **Columnas**: `fecha` DATE, `hora_inicio` y `hora_fin` TIME (minutos exactos, sin segundos).
- **Hora actual**: Viene de `utils/fechas.ahoraBogota()` → `{ fecha: 'YYYY-MM-DD', hora: 'HH:MM', instante: Date }`. Colombia no tiene horario de verano (UTC−5).
- **Inicio de la cita**: `inicioDe(fecha, hora)` = `new Date(\`${fecha}T${hora}:00-05:00\`)`.
- **Reglas**:
  - **No en el pasado**: Fecha mayor o igual a hoy y, si es hoy, inicio posterior a ahora → 422.
  - **Edición por el personal**: Si `inicio − ahora < 48 h` → 409 `CITA_PROXIMA` con `sugerencia: 'cancelar'` (RN-15).
  - **Paciente**: Si `inicio − ahora < 24 h` → 409 `FUERA_DE_PLAZO`, «Comuníquese con el consultorio» (RN-16).

## R-05 · Validación de una cita (RN-14, FR-001..004)

**Orden de validación** (falla en el primer paso que no se cumple):

1. **Campos**:
   - `idPaciente` e `idEspecialista`: enteros.
   - `fecha`: YYYY-MM-DD.
   - `horaInicio` (y `horaFin` opcional): HH:MM.
   - `tratamientos`: entre 1 y 10 ids distintos.
   - `descripcion`: hasta 120 caracteres.
   - Si algo falla → 422.
2. **Festivo** (RN-28) → 422.
3. **Pasado** → 422.
4. **Paciente activo** (puerto) → 404 `PACIENTE_NO_EXISTE` o 409 `PACIENTE_INACTIVO`.
5. **Especialista activo** (puerto) → 404 `ESPECIALISTA_NO_EXISTE` o 409 `ESPECIALISTA_INACTIVO` (RN-07).
6. **Tratamientos**: `tratamientoService.exigirActivo` sobre cada uno → 404 o 409 `TRATAMIENTO_INACTIVO` (RN-12). El precio vigente se guarda en `CITA_TRATAMIENTO`.
7. **Hora de fin**: Si no viene, se toma inicio + Σ duraciones (FR-004). Si viene, debe ser mayor que el inicio → 422.
8. **Horario**: `[inicio, fin]` debe caber completo en **una** franja de `agenda.franjasDelDia` → 409 `FUERA_DE_HORARIO`, con `details.franjas` («indicando el horario disponible», HU-56 esc. 3).
9. **Cruces** (dentro de la transacción, ver R-06) → 409 `CRUCE_ESPECIALISTA` o `CRUCE_PACIENTE`.

- **Solapamiento**: Dos intervalos se cruzan si `a.inicio < b.fin && b.inicio < a.fin` (los extremos que solo se tocan no cuentan). Solo cuentan las citas **PENDIENTES**: una cancelada libera el espacio (HU-62 esc. 2).

## R-06 · Concurrencia (SC-001, HU-68 esc. 3)

- **Mecanismo**: La creación y la reprogramación corren en una transacción que primero bloquea las filas `ESPECIALISTA` y luego `PACIENTE` (`SELECT … FOR UPDATE`, siempre en ese orden, para evitar *deadlocks*). Con eso serializadas, revisa los cruces e inserta o actualiza.
- **Efecto**: Dos solicitudes por el mismo espacio se ejecutan una detrás de otra; la segunda ve la primera y recibe 409.
- **Prueba**: Dos `POST` simultáneos (`Promise.all`) → exactamente uno 201 y uno 409.
- **Edición**: Además, bloqueo optimista con `updated_at` (`updatedAt` obligatorio en `PUT`) → 409 `DATOS_DESACTUALIZADOS` (constitución: formularios de más de 20 minutos).

## R-07 · Estados y acciones (RN-15, FR-011..014)

```
PENDIENTE ──(PATCH estado=REALIZADA)──> REALIZADA   (disponible para cobrar)
PENDIENTE ──(PATCH estado=CANCELADA + motivo)──> CANCELADA  (libera el espacio)
REALIZADA / CANCELADA: sin cambios de estado, sin edición ni tratamientos (409 CITA_NO_EDITABLE)
DELETE: solo CANCELADA y no cobrada (puerto cobros); PENDIENTE -> 409 con sugerencia 'cancelar';
        REALIZADA o cobrada -> 409 CITA_NO_ELIMINABLE
```

- Una cita marcada como realizada antes de su hora de inicio se acepta: la spec no lo prohíbe.

## R-08 · Tratamientos de la cita (HU-63..65, FR-015..017)

- **Tabla**: `CITA_TRATAMIENTO(id_cita, id_tratamiento, precio)`, con PK compuesta. `precio` es el precio vigente al agregarlo.
- **Agregar** (`POST /citas/:id/tratamientos`, con `{ tratamientos: [ids] }`):
  - Solo en citas PENDIENTES y solo tratamientos activos.
  - Uno ya presente → 409 `TRATAMIENTO_REPETIDO`.
  - La hora de fin **no** cambia automáticamente: la propuesta de FR-004 aplica al crear o editar.
- **Quitar**: Nunca el último → 409 `ULTIMO_TRATAMIENTO`.
- **Listar**: `{ tratamientos: [{ idTratamiento, nombre, precio }], total }`, con el total calculado en el servidor.
- **Uso del tratamiento (RN-13 de la spec 007)**: Al cargar el módulo, `citas` registra en `tratamientoService.usos` el verificador `citas`, que busca las filas de `CITA_TRATAMIENTO` del tratamiento. Además, la FK sin ON DELETE respalda la regla.
- **Pendientes de usuario (spec 002, HU-16 esc. 3 y HU-17)**: `citas` registra en `pendientes.service`:
  - `citas_futuras`: citas pendientes futuras donde el usuario es el especialista. Activa el 409 `CITAS_POR_REASIGNAR`.
  - `cobros_pendientes`: lo registrará la spec 010.

## R-09 · Disponibilidad (FR-020)

- **Endpoints**:
  - `GET /especialistas/:id/disponibilidad?fecha&duracion|tratamiento`: el personal, HU-56.
  - `GET /disponibilidad?tratamiento&especialista&desde&hasta`: el paciente, HU-68. `especialista` es opcional; sin él se recorren todos los activos.
- **Algoritmo**: Para cada fecha del rango (máximo 31 días; `desde` como mínimo hoy):
  1. Se omite si es festivo.
  2. Se toman las franjas del día (puerto `agenda`) y las citas pendientes del especialista.
  3. Se generan inicios cada **15 minutos** mientras `inicio + duración ≤ fin de la franja`.
  4. Se descartan los que se cruzan o ya pasaron.
- **Duración**: `duracion` en minutos (15–240), o la del tratamiento.
- **Respuesta**: `[{ idEspecialista, nombre, fecha, horaInicio, horaFin }]`.

## R-10 · Portal del paciente (HU-67..69)

- **`POST /pacientes/me/citas`**:
  - `idPaciente` sale de la identidad, nunca del cuerpo; el `origen` es PACIENTE.
  - Aplica las mismas validaciones (FR-021) y, además, el cruce del paciente (HU-68 esc. 4).
  - Envía correo de confirmación por `correo.service`. Un fallo de envío no revierte la cita.
- **`PUT /pacientes/me/citas/:id`** (reprogramar, con `{ fecha, horaInicio, updatedAt }`): Solo PENDIENTES, con 24 h o más de anticipación (RN-16). Se revalidan el festivo, el horario y los cruces, y se envía correo (FR-023).
- **`PATCH /pacientes/me/citas/:id/cancelacion`** (con `{ motivo }` de 5 a 200 caracteres): Misma ventana de 24 h; envía correo.
- **Otra cita** → 403 `SIN_PERMISO` (HU-67 esc. 2). Responde 403 y no 404, como pide la spec.

## R-11 · Recordatorios (HU-70, FR-024, FR-025)

- **Servicio**: `recordatorio.service.enviarPendientes(ahora)`:
  - Selecciona citas PENDIENTES con inicio en `(ahora + 23 h, ahora + 25 h]`, `recordatorio_enviado = 0` y `recordatorio_intentos < 3`.
  - Para cada una intenta enviar hasta 3 veces, con espera configurable (`RECORDATORIO_ESPERA_MS`, 0 en pruebas).
  - Si lo logra → `recordatorio_enviado = 1`.
  - Si no → `recordatorio_intentos = 3` (marcada para que la recepción llame; aparece como `recordatorio: 'FALLIDO'` en la agenda).
  - El correo incluye fecha, hora, especialista, dirección del consultorio (`CONSULTORIO_DIRECCION`) y el enlace para cancelar (`FRONTEND_URL`).
- **Ejecución**:
  - `npm run recordatorios`: una pasada, para el programador de tareas del sistema operativo.
  - Con `RECORDATORIOS_ACTIVOS=true`, `index.js` programa un `setInterval` cada hora.
  - No se usa `node-cron` (dependencia no permitida).
- **Estado del recordatorio**: `NO_APLICA` (no pendiente), `PENDIENTE`, `ENVIADO` o `FALLIDO`.

## R-12 · Listado, búsqueda y rendimiento (HU-57, HU-59, RNF-REN-01)

- **`GET /citas`**:
  - Filtros: `desde`/`hasta` (o `fecha`), `especialista`, `paciente`, `estado` y `q`. `q` busca en el nombre y apellido del paciente o el especialista y en el documento del paciente.
  - Paginación: `limit` hasta 100. Para la vista del día o la semana el frontend pide `limit=100` con `desde`/`hasta`.
  - Orden: `fecha`, `hora_inicio`.
- **Índices**: `(id_especialista, fecha, hora_inicio)`, `(id_paciente, fecha)` y `(estado, fecha)`.
- **Datos de cada cita**:
  - Paciente y especialista (nombre).
  - Fecha, horas, tratamientos (con nombre y precio), descripción, estado y `origen`.
  - Estado del recordatorio y `acciones` permitidas (`['ver']` en realizadas o canceladas, FR-006 y FR-014).
- **Rendimiento**: Los tratamientos de la página se cargan en **una** consulta adicional (`WHERE id_cita IN (…)`), sin N+1.

## R-13 · Código v2

- `legacy/services/cita.js` y `legacy/models/Cita.js` se eliminan al cerrar la spec.
- Los archivos de especialista, horario, novedad y paciente **no se tocan**: pertenecen a las specs 004, 005 y 006.

## R-14 · Rama

- `feature/008-citas` sale de `feature/007-tratamientos`, que a su vez sale de `feature/003-gestion-acceso`.
- El PR se abre después de fusionar la 003 y la 007 en `develop`.
