# Feature Specification: Integración con la API externa de festivos (Nager.Date)

**Feature Branch**: `013-api-festivos-nager`  
**Created**: 2026-12-01  
**Status**: Clarificada (2026-12-01)  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **Origen**: requerimiento del PO del 2026-11-28 (RN-28), antes embebido en la spec [`008-citas`](../008-citas/spec.md) (FR-026, FR-027, research R-02)  
**Input**: "Separar en una spec propia la integración con el proveedor externo de festivos (Nager.Date) y exponer sus fallas con los códigos HTTP de pasarela (502 / 503 / 504) en lugar de absorberlas en silencio con el cálculo local. Actores: Administrador, Recepcionista, Especialista, Paciente (consumidores del calendario) y los módulos internos que validan fechas."

> La spec 008 sigue siendo dueña de la **regla de negocio** (RN-28: no se agenda en festivos, 422 `FECHA_FESTIVA`). Esta spec es dueña de la **integración**: cómo se consulta al proveedor, cómo se cachea, cómo se clasifican sus fallas y cuándo se usa el respaldo.

## Aclaraciones (Clarifications)

### Sesión 2026-12-01 (retroalimentación de la evaluación + PO)

- Q: ¿Por qué una spec aparte? → A: Es una dependencia externa con su propio ciclo de vida (disponibilidad, contrato, tiempos). Separarla deja claros sus requisitos no funcionales y su contrato de errores, sin mezclarlos con el agendamiento.
- Q: ¿Qué debe ver el cliente de `GET /citas/festivos` si Nager.Date falla? → A: **El error real del proveedor**, con el sobre C3:
  - Tiempo agotado → **504** `PROVEEDOR_TIEMPO_AGOTADO`.
  - Sin conexión, o el proveedor responde 503/429 → **503** `PROVEEDOR_NO_DISPONIBLE` (con `Retry-After` si el proveedor lo envió).
  - Cualquier otra respuesta inválida (otro HTTP de error, JSON inválido, formato inesperado) → **502** `PROVEEDOR_RESPUESTA_INVALIDA`.
- Q: ¿Se elimina el cálculo local? → A: **No.** Sigue siendo el respaldo de las reglas internas: «nunca se agenda un festivo por falta de red» (aclaración de la 008). Lo que cambia es que **ya no es silencioso**: se registra en el log y el resultado lleva `errorProveedor`.
- Q: ¿Puede el cliente del calendario pedir el respaldo? → A: Sí, de forma **explícita** con `?respaldo=local`: responde 200, `fuente: 'calculo-local'` y `errorProveedor` con el fallo. Cualquier otro valor de `respaldo` → 422.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Consultar el calendario de festivos con el proveedor disponible (Prioridad: P1)

**Como** usuario autenticado, **quiero** ver los festivos oficiales de Colombia de un año, **para** planear la agenda.

**Prueba independiente**: `GET /api/v1/citas/festivos?anio=2026` con `fetch` simulado (Jest) o con red real (`quickstart.md`).

1. **Dado** que Nager.Date responde, **cuando** consulto 2026, **entonces** recibo 200, `fuente: 'nager'` y `errorProveedor: null`.
2. **Dado** una consulta anterior vigente (< 24 h), **cuando** consulto de nuevo, **entonces** `fuente: 'cache'` y no se llama al proveedor.

### Historia 2 — Ver el fallo del proveedor en vez de un dato silenciosamente sustituido (Prioridad: P1)

**Como** cliente de la API, **quiero** saber cuándo el proveedor externo falló, **para** reintentar o avisar al usuario en lugar de confiar en un dato que no vino de la fuente.

1. **Dado** que Nager.Date no responde dentro de `FESTIVOS_TIMEOUT_MS`, **cuando** consulto el calendario, **entonces** recibo **504** `PROVEEDOR_TIEMPO_AGOTADO`.
2. **Dado** que no hay conexión con Nager.Date o responde 503/429, **cuando** consulto, **entonces** recibo **503** `PROVEEDOR_NO_DISPONIBLE` y, si el proveedor lo envió, la cabecera `Retry-After`.
3. **Dado** que Nager.Date responde un error HTTP distinto o un cuerpo inválido, **cuando** consulto, **entonces** recibo **502** `PROVEEDOR_RESPUESTA_INVALIDA`.

### Historia 3 — Pedir explícitamente el respaldo local (Prioridad: P2)

1. **Dado** que Nager.Date falla, **cuando** consulto con `?respaldo=local`, **entonces** recibo 200, los 18 festivos de ley, `fuente: 'calculo-local'` y `errorProveedor: { status, code, message }`.
2. **Dado** `?respaldo=siempre`, **entonces** recibo 422 `VALIDACION` sin consultar al proveedor.

### Historia 4 — Las reglas de agenda no dependen de la red (Prioridad: P1)

1. **Dado** que Nager.Date está caído, **cuando** se agenda o reprograma una cita el 25 de diciembre, **entonces** se rechaza con 422 `FECHA_FESTIVA` «Navidad» (RN-28, spec 008), gracias al cálculo local.

### Casos límite (Edge Cases)

- El proveedor responde 200 con `[]`, con un objeto o con fechas en otro formato → 502.
- El proveedor responde 504 (su propia pasarela) → 504.
- Una falla nunca se guarda en caché; un éxito vigente en caché sí se entrega aunque el proveedor esté caído.
- `FESTIVOS_MODO=local` (pruebas) nunca llama al proveedor, ni siquiera en modo estricto.

## Requisitos (Requirements) *(obligatorio)*

### Requisitos funcionales

- **FR-001**: El sistema DEBE consultar `GET {FESTIVOS_URL}/{anio}/CO` con `fetch` nativo, tiempo máximo `FESTIVOS_TIMEOUT_MS` (3000 ms por defecto), sin API key y **sin enviar datos personales** (solo año y país), y guardar en caché cada año obtenido durante 24 h.
- **FR-002**: El sistema DEBE clasificar toda falla del proveedor como `504 PROVEEDOR_TIEMPO_AGOTADO`, `503 PROVEEDOR_NO_DISPONIBLE` o `502 PROVEEDOR_RESPUESTA_INVALIDA`, con `details.proveedor = 'Nager.Date'` y la causa (`timeoutMs`, `statusProveedor` o `causa`), sin exponer trazas ni la URL completa. Un 503/429 del proveedor con `Retry-After` DEBE reenviarla.
- **FR-003**: `GET /api/v1/citas/festivos?anio&respaldo` DEBE responder los errores de FR-002 con el sobre C3. Solo con `respaldo=local` DEBE responder 200 con el cálculo local y `errorProveedor`. Otro valor de `respaldo` → 422 `VALIDACION`.
- **FR-004**: El sistema NO DEBE cachear fallas ni el cálculo local; la siguiente consulta reintenta al proveedor.
- **FR-005**: Con `FESTIVOS_MODO=local` el sistema NO DEBE usar la red.
- **FR-006**: Las reglas internas (agendar, reprogramar, disponibilidad, asistencia) DEBEN usar el cálculo local si el proveedor falla (RN-28) y registrar la falla en el log con su código; el resultado DEBE incluir `errorProveedor`.
- **FR-007**: Los ajustes `FESTIVOS_EXCLUIR` / `FESTIVOS_INCLUIR` DEBEN aplicarse sobre cualquier fuente (sin cambios respecto a la 008).

### Requisitos no funcionales

- **RNF-01 (disponibilidad)**: Una caída del proveedor no impide agendar citas.
- **RNF-02 (latencia)**: Ninguna petición espera al proveedor más de `FESTIVOS_TIMEOUT_MS`.
- **RNF-03 (privacidad)**: Al proveedor solo viajan el año y el país.
- **RNF-04 (pruebas)**: Las pruebas automáticas nunca salen a la red (`fetch` simulado o `FESTIVOS_MODO=local`).

### Entidades clave

- **Festivo** (no persistente): `{ fecha, nombre }`.
- **Calendario**: `{ anio, fuente: 'nager' | 'cache' | 'calculo-local', festivos[], ajustes, errorProveedor: null | { status, code, message } }`.

## Criterios de éxito (Success Criteria) *(obligatorio)*

- **SC-001**: Cada tipo de falla del proveedor (timeout, sin conexión, 503/429, 504, otro HTTP, JSON inválido, formato inesperado) tiene una prueba automática con su código HTTP y `code`.
- **SC-002**: Con el proveedor caído, la prueba de RN-28 (Navidad → 422) sigue pasando.
- **SC-003**: Ninguna prueba ni corrida de Newman sale a la red.
