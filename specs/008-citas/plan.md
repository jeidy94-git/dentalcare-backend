# Plan de implementación: Citas

**Rama**: `feature/008-citas` (sale de `feature/007-tratamientos`; research R-14) | **Fecha**: 2026-11-28 | **Spec**: [spec.md](spec.md)

## Resumen

Agenda del consultorio (HU-56 a HU-70):
- Registro sin duplicaciones dentro del horario del especialista, con bloqueo de filas.
- Agenda y búsqueda.
- Detalle con alertas y estado de cobro.
- Edición con la ventana de 48 h.
- Estados y tratamientos de la cita con su precio vigente.
- Portales del especialista y del paciente (solicitar, reprogramar y cancelar con 24 h).
- Recordatorios por correo.

Además, el requerimiento del PO de **festivos oficiales de Colombia** con la API Nager.Date (RN-28): caché por año, cálculo local de respaldo y ajustes configurables.

**Desacoplamiento**: Tablas mínimas con los nombres de las specs 004 y 005 y una capa de **puertos** (`src/integraciones/`) que las compañeras reemplazan al fusionar. Las reglas quedan en [contracts/integracion-004-005-006.md](contracts/integracion-004-005-006.md).

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje** | JavaScript, Node.js 20 LTS (`fetch` y `AbortSignal.timeout` nativos), CommonJS |
| **Dependencias** | **Ninguna nueva.** Correo con el `correo.service` de la spec 003 y tarea programada con `setInterval` y un script (sin `node-cron`) |
| **Servicio externo** | Nager.Date (público, sin API key; solo se envían el año y el país) |
| **Almacenamiento** | MySQL 8. Propias: CITA y CITA_TRATAMIENTO. Mínimas de otras specs: ESPECIALISTA (004), HORARIO y NOVEDAD (005) |
| **Pruebas** | Jest unitarias (puertos simulados, reloj inyectado, `fetch` simulado para festivos) + integración contra `dentalcare_test` (`FESTIVOS_MODO=local`, sin red; fechas relativas a hoy evitando festivos) + carpeta «008 - Citas» en Postman/Newman |
| **Rendimiento** | RNF-REN-01: agenda del día en 2 s o menos con índices `(id_especialista, fecha, hora_inicio)` y `(estado, fecha)`, y los tratamientos de la página en una sola consulta |
| **Alcance** | 18 endpoints, 2 tablas propias, 3 mínimas, 5 puertos, 3 servicios nuevos (`cita`, `festivos`, `recordatorio`) |

## Constitution Check

*Compuerta: debe pasar antes de la fase 0 y se revisa de nuevo después del diseño.*

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Spec clarificada. Los festivos son un requerimiento explícito del PO, registrado como RN-28, FR-026 y FR-027. Lo que dependía de otras specs (alertas, cobros, horarios) va por puertos, sin inventar su comportamiento. El supuesto sobre NOVEDAD está documentado para confirmarlo con la 005. | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`; las integraciones son una capa explícita (puertos); recursos en plural (`/citas`, `/citas/:id/tratamientos`); `PATCH /:id/estado`; POST → 201; DELETE → 200 `{eliminado:true}`; sobre C3; listados paginados. | ✅ |
| **III. Seguridad** | Permiso por endpoint **y** alcance por identidad (RNF-PRI-03); los portales usan la identidad, nunca un id del cuerpo; a Nager.Date no se envían datos personales; validación en el servidor. | ✅ |
| **IV. Integridad** | FK de CITA hacia PACIENTE, ESPECIALISTA y TRATAMIENTO sin ON DELETE; CASCADE solo en CITA_TRATAMIENTO; transacción con `FOR UPDATE` contra los cruces (SC-001); precio en COP `DECIMAL(12,2)`; fechas en la zona America/Bogota; cada RN con prueba de éxito y de rechazo. | ✅ |
| **V. Frontend** | Fuera del alcance. La API entrega `acciones`, `recordatorio` y las franjas para que el frontend diferencie los estados. | N/A |
| **VI. Pruebas** | Todos los escenarios en Jest y Postman; semilla con 6 citas y al menos 5 registros por recurso. | ✅ |
| **VII. Simplicidad** | Sin dependencias: `fetch` nativo, `setInterval` y el `correo.service` existente. Puertos con una implementación por defecto, sin contenedor de inyección. | ✅ |

**Resultado**: APROBADO. *Complexity Tracking* registra 1 dependencia operativa (servicio externo) y la creación de tablas mínimas de otras specs.

## Estructura

```
specs/008-citas/  spec.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md
                  contracts/citas.api.md · contracts/integracion-004-005-006.md
schema.sql · seed.sql · CAMBIOS.md · .env.example (FESTIVOS_*, RECORDATORIO*, CONSULTORIO_DIRECCION)
BACKEND/src/
├── integraciones/   index.js (puertos + configurar) · especialistas.js · agenda.js · pacientes.js · alertas.js · cobros.js
├── models/          cita.model.js · integracion.model.js (SQL de las tablas mínimas, solo lo usan los puertos)
├── services/        festivos.service.js · cita.service.js · disponibilidad.service.js · recordatorio.service.js
├── controllers/     cita.controller.js · portal-citas.controller.js
├── routes/          cita.routes.js (/citas) · disponibilidad.routes.js (/disponibilidad)
│                    especialista-citas.routes.js (/especialistas) · paciente-citas.routes.js (/pacientes)
└── utils/fechas.js  (+ ahoraBogota, inicioDe, sumarMinutos, diaSemana)
BACKEND/scripts/recordatorios.js · BACKEND/index.js (intervalo opcional)
BACKEND/tests/unit/        festivos.service · cita.service · disponibilidad · recordatorio · integraciones
BACKEND/tests/integration/ citas.api · portal-citas.api · festivos.api
```

## Complexity Tracking

| Elemento | Por qué se necesita | Alternativa más simple descartada porque… |
|---|---|---|
| Dependencia operativa de **Nager.Date** (servicio externo) | Requerimiento explícito del PO (RN-28). Las fechas cambian cada año (Ley Emiliani y Pascua). | Solo el cálculo local sí está implementado, pero como **respaldo**: el PO pidió la API como fuente, y la fuente puede incluir cambios de ley que el cálculo no conozca. |
| La 008 crea tablas mínimas de las specs 004 y 005 | CITA necesita FK reales (constitución IV), y 004/005 se desarrollan en paralelo. | Usar solo puertos sin tablas deja CITA sin integridad referencial y sin prueba real de horarios. Esperar a 004/005 bloquea al equipo. |

## Fases

- **Phase 0**: [research.md](research.md), decisiones R-01 a R-14.
- **Phase 1**: [data-model.md](data-model.md), [contracts/citas.api.md](contracts/citas.api.md), [contracts/integracion-004-005-006.md](contracts/integracion-004-005-006.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
