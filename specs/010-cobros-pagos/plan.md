# Plan de implementación: Cobros y planes de pago

**Rama**: `feature/010-cobros` (sale de `feature/008-citas`; research R-13) | **Fecha**: 2026-11-28 | **Spec**: [spec.md](spec.md) (clarificada 2026-11-28)

## Resumen

Caja del consultorio (HU-78 a HU-88):
- **Cobros**: Con o sin cita, con tratamientos, cantidad, precio y descuento calculados en el servidor. De contado se paga con uno o varios métodos; a plazos, con un plan de pago.
- **Consulta**: Listado, búsqueda y detalle con pagos y plan.
- **Anulación**: Con motivo. Libera la cita y exige la devolución si hubo abonos (RN-22).
- **Comprobantes en PDF**: Del cobro y de cada abono, con un generador propio (sin dependencias).
- **Planes de pago**: Cuota inicial, cuotas iguales con el ajuste en la última y cronograma de vencimientos.
- **Abonos**: Se aplican a la cuota más antigua (RN-21) y cierran el plan y el cobro cuando el saldo llega a cero.
- **Cartera**: Cuotas que vencen hoy y vencidas, proceso diario de mora y recordatorio por correo.
- **Portal del paciente**: «Mis pagos».

**Desacoplamiento**: La 010 se conecta con las demás specs como lo hizo la 008. **Implementa** el puerto `cobros` de la 008 y registra sus verificadores en la 007 (`usos`) y la 002 (`pendientes`). **Consume** el puerto `pacientes` (006), al que le pide dos campos más. No necesita datos de HISTORIA_CLINICA (009). Las reglas para las compañeras quedan en [contracts/integracion-006-009-012.md](contracts/integracion-006-009-012.md).

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | **Ninguna nueva.** PDF con `utils/pdf.js` propio (research R-07); correo con el `correo.service` de la spec 003; mora con un script y `setInterval`, como los recordatorios de la 008 |
| **Almacenamiento** | MySQL 8. Propias: COBRO, COBRO_DETALLE, PAGO, PAGO_CUOTA, PLAN_PAGO, CUOTA y CONSECUTIVO. Lee CITA y CITA_TRATAMIENTO (008) y TRATAMIENTO (007) |
| **Dinero** | `DECIMAL(12,2)` en la BD. En JS se calcula en **centavos enteros** para no acumular errores de coma flotante (SC-001) |
| **Pruebas** | Jest unitarias (cálculo de cuotas, aplicación de abonos, fechas de vencimiento, PDF, reloj inyectado) + integración contra `dentalcare_test` + carpeta «010 - Cobros» en Postman/Newman |
| **Rendimiento** | SC-003: pagos pendientes del día en 3 s o menos, con el índice `(estado, fecha_vencimiento)` de CUOTA y una sola consulta con los datos del paciente |
| **Alcance** | 13 endpoints nuevos (más `GET /tratamientos` de la 007, que se reutiliza), 7 tablas, 1 puerto implementado, 1 puerto ampliado, 4 servicios nuevos (`cobro`, `plan-pago`, `cartera`, `comprobante`) y 2 utilidades (`dinero`, `pdf`) |

## Constitution Check

*Compuerta: debe pasar antes de la fase 0 y se revisa de nuevo después del diseño.*

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Se clarificó en la sesión 2026-11-28, sin inventar reglas: cada decisión cita su HU, FR o RN. Las columnas que no estaban en el modelo lógico se justifican abajo: devolución, auditoría de la anulación, `concepto` del pago, PAGO_CUOTA y CONSECUTIVO. Los valores por confirmar (TBD-04, devolución en contado) quedan marcados como **(PO)**. | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`. Recursos en plural y kebab-case (`/cobros`, `/planes-pago`, `/cuotas`, `/pagos`). POST → 201, sobre C3 y listados paginados. **Excepción justificada**: los dos PDF responden `application/pdf` sin sobre, como el CSV de la spec 002; sus errores sí usan el sobre. La anulación usa `PATCH /cobros/:id/anulacion`, como pide la spec, porque necesita motivo y devolución. | ✅ |
| **III. Seguridad** | Permiso por endpoint (`cobros.ver`, `cobros.crear`, `cobros.anular`). El paciente solo ve lo suyo (RNF-PRI-03), por identidad y nunca por un id del cuerpo. Las anulaciones, abonos y recordatorios van a la bitácora (RNF-SEG-07). SQL parametrizado. | ✅ |
| **IV. Integridad** | Cada operación es una transacción (encabezado + detalle + pagos, plan + cuotas + cuota inicial, abono + cuotas + plan + cobro, anulación). El cobro o el plan se bloquean con `FOR UPDATE`. La cita se cobra una sola vez por UNIQUE sobre una columna generada. Hay CHECK de montos y estados, y los montos los calcula el backend. Cada RN tiene prueba de éxito y de rechazo. | ✅ |
| **V. Frontend** | Fuera del alcance. La API entrega `acciones`, `anulado` y `saldo` para que el frontend diferencie los estados. | N/A |
| **VI. Pruebas** | Los 32 escenarios y los 2 casos límite en Jest y en Postman. Semilla con 5 cobros, 2 planes y 7 cuotas. | ✅ |
| **VII. Simplicidad** | Sin dependencias nuevas. Un solo módulo de dinero en centavos. Sin borradores de cobro en el servidor: agregar o quitar la cita y los tratamientos ocurre en el formulario, y el servidor recibe el cobro completo (research R-04). | ✅ |

**Resultado**: APROBADO, con las excepciones registradas en *Complexity Tracking*.

### Choques con las pruebas anteriores (verificados en el código)

| Prueba existente | Riesgo | Cómo se evita |
|---|---|---|
| 001 · `roles.api` HU-04: el rol PACIENTE solo tiene `citas.*` | Agregar `cobros.ver` al paciente la rompe | No se agrega. El PDF y «Mis pagos» usan identidad (clarificación) |
| 007 · `tratamientos.api` HU-53 esc. 2: `usos` del tratamiento 2 = solo `citas` | Si la semilla cobrara el tratamiento 2, aparecería `cobros` | La semilla de cobros no usa el tratamiento 2 ni el 6 |
| 008 · `citas.api` HU-58 y Postman: `cobro` = `{ cobrada: false }` con `eql` estricto | El puerto real devuelve más campos | Una cita sin cobrar devuelve exactamente `{ cobrada: false }`; los campos extra (`idCobro`, `numero`) solo van cuando está cobrada |
| 008 · HU-61: elimina la cita 6 (cancelada) | Si estuviera cobrada, daría 409 | La semilla solo cobra la cita 5 (REALIZADA) |
| 002 · HU-17: elimina a Sofía (especialista) | `cobros_pendientes` la bloquearía | El verificador solo mira cobros PENDIENTES del usuario paciente; Sofía no tiene |
| 008 · `integraciones.test`: `cobros` por defecto = `{ cobrada: false }` | — | El valor por defecto no cambia; la 010 lo reemplaza con `configurar` al cargar su servicio |

## Estructura

```
specs/010-cobros-pagos/  spec.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md
                         contracts/cobros.api.md · contracts/integracion-006-009-012.md
schema.sql · seed.sql · CAMBIOS.md · .env.example (PLAN_MAX_CUOTAS, CARTERA_ACTIVA, CONSULTORIO_NOMBRE, CONSULTORIO_NIT, CONSULTORIO_TELEFONO)
BACKEND/src/
├── models/          cobro.model.js · plan-pago.model.js · integracion.model.js (+ celular y tipo de documento)
├── services/        cobro.service.js · plan-pago.service.js · cartera.service.js · comprobante.service.js
├── controllers/     cobro.controller.js · plan-pago.controller.js · cartera.controller.js · portal-cobros.controller.js
├── routes/          cobro.routes.js (/cobros) · plan-pago.routes.js (/planes-pago) · cuota.routes.js (/cuotas)
│                    pago.routes.js (/pagos) · paciente-cobros.routes.js (/pacientes: /me/cobros y /:id/citas)
├── integraciones/   cobros.js (sin cambios: la 010 se configura con configurar('cobros', …))
└── utils/           dinero.js (centavos) · pdf.js (generador mínimo) · fechas.js (+ sumarMeses)
BACKEND/scripts/cartera.js · BACKEND/index.js (intervalo opcional)
BACKEND/tests/unit/        dinero · pdf · cobro.service · plan-pago.service · cartera.service
BACKEND/tests/integration/ cobros.api · planes-pago.api · cartera.api · portal-cobros.api
BACKEND/legacy/            se borran venta.js, metodoPago.js, Venta.js, PagoVenta.js y MetodoPago.js
```

## Complexity Tracking

| Elemento | Por qué se necesita | Alternativa más simple descartada porque… |
|---|---|---|
| **Generador de PDF propio** (`utils/pdf.js`, ~150 líneas) | HU-84 y FR-022 exigen PDF. La constitución VII no permite dependencias sin justificar. | `pdfkit` (más de 1 MB con fuentes) agrega una dependencia para un comprobante de una página de texto. Un HTML para imprimir no cumple «generar el PDF». |
| **PDF sin el sobre C3** | Es un archivo binario. | Devolverlo en base64 dentro del sobre impide la vista previa directa en el navegador. |
| **PAGO_CUOTA** (tabla de aplicación) | Un abono puede cubrir varias cuotas (HU-87 esc. 2). | `PAGO.id_cuota` del modelo lógico solo admite una cuota y perdería la distribución. |
| **CONSECUTIVO** | El número es «consecutivo único» (FR-001), sin huecos aunque una transacción se revierta. | `AUTO_INCREMENT` deja huecos al revertir, y MySQL no deja que una columna generada use el `AUTO_INCREMENT`. |
| **Columnas de anulación y devolución en COBRO** | FR-013 y RN-22 exigen registrar la devolución, y RNF-SEG-07 exige saber quién anuló y cuándo. | Una tabla aparte para un único evento por cobro es más compleja. |
| **503 `CORREO_NO_ENVIADO`** | El recordatorio de cuota no tiene otro efecto que el correo; si no sale, la recepción debe saberlo para llamar. | Un 201 con `enviado:false` oculta el fallo; un 409 no es un conflicto de estado. |

## Fases

- **Phase 0**: [research.md](research.md), decisiones R-01 a R-13.
- **Phase 1**: [data-model.md](data-model.md), [contracts/cobros.api.md](contracts/cobros.api.md), [contracts/integracion-006-009-012.md](contracts/integracion-006-009-012.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
