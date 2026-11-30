# Feature Specification: Cobros y planes de pago

**Feature Branch**: `010-cobros-pagos`  
**Created**: 2026-11-21  
**Status**: Clarificada (2026-11-28)  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.10 · **Historias**: HU-78 – HU-88  
**Input**: "Registra el cobro de los tratamientos realizados (con o sin cita), las formas de pago, los comprobantes en PDF, los planes de pago por cuotas con sus abonos y el seguimiento de los pagos pendientes. Varias historias de la matriz llegaron incompletas («con los campos…»); se completaron. Actores: Administrador, Recepcionista, Paciente."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Clarificaciones (Clarifications)

### Sesión 2026-11-28

La spec no tenía marcas `[NEEDS CLARIFICATION]`. La revisión encontró huecos sin bloqueo crítico; se resolvieron con la opción más simple que cumple el texto y la constitución. Los marcados con **(PO)** se confirman con el Product Owner, pero no bloquean la implementación.

- **P: ¿Cómo se genera el PDF sin agregar dependencias (constitución VII)?** → R: Con un generador propio y mínimo (PDF 1.4, fuente Helvetica estándar, codificación WinAnsi para tildes y eñes). `GET /cobros/:id/pdf` responde `application/pdf` en línea (vista previa en el navegador); con `?descargar=true`, como adjunto. «Cancelar» es del frontend.
- **P: ¿Un cobro de contado admite pago parcial?** → R: No. En contado, la suma de los pagos (uno o varios métodos) DEBE ser igual al total y el cobro queda PAGADO. El pago a plazos solo existe con un plan de pago (FR-003, edge case de dos métodos).
- **P: ¿Cuándo se registra la cuota inicial?** → R: Al crear el plan (`POST /cobros/:id/plan-pago`), como primer pago (FR-018), con su método. `POST /cobros` con forma de pago PLAN_PAGO no recibe pagos y deja el cobro PENDIENTE (HU-78 esc. 2).
- **P: ¿Cuál es el rango de la cuota inicial?** → R: De 0 a menos del total. Si fuera igual al total, no quedaría saldo para las cuotas: ese caso es un cobro de contado.
- **P: ¿Cuál es el máximo de cuotas (TBD-04)?** → R: Se configura con `PLAN_MAX_CUOTAS` y vale 12 por defecto. **(PO)**
- **P: ¿Cómo se redondean las cuotas y cuándo vencen?** → R: Las cuotas son pesos enteros, redondeados hacia abajo, y la última absorbe la diferencia (FR-019). Las quincenales vencen cada 15 días y las mensuales el mismo día del mes siguiente (o su último día). La primera vence en `fechaPrimeraCuota` (futura) o, si no se envía, un período después de hoy.
- **P: ¿Qué citas se pueden cobrar?** → R: Solo las REALIZADAS del mismo paciente que no estén en un cobro sin anular (HU-79). La unicidad la garantiza la base de datos con una columna generada única, también ante dos cobros simultáneos.
- **P: ¿Qué tratamientos lleva el cobro de una cita?** → R: Si no se envían tratamientos, los de la cita, con el precio guardado en la cita (008 · FR-015). Si se envían, esa lista es el detalle completo: los que están en la cita conservan el precio de la cita y los demás deben estar activos y toman el precio del catálogo (RN-12).
- **P: ¿Cómo se registra la devolución de una anulación (FR-013, RN-22)?** → R: En el mismo `PATCH /cobros/:id/anulacion`, con `devolucion: { metodo, valor, referencia }`. Es obligatoria si el cobro es a plazos y tiene pagos, y su valor debe ser igual a lo abonado (cuota inicial + abonos). En contado es opcional (HU-83 esc. 1 no la exige). **(PO)**
- **P: ¿Cuál es el comprobante de cada abono (FR-022)?** → R: `GET /pagos/:id/pdf`, con la distribución del abono en las cuotas. La respuesta del abono trae el enlace.
- **P: ¿Cómo corre el «proceso diario» de mora (FR-024)?** → R: Es una pasada idempotente: `npm run cartera`, o el servidor cada hora con `CARTERA_ACTIVA=true`. Además, `GET /cuotas` la ejecuta antes de listar, para que la lista nunca muestre datos viejos. Un plan con alguna cuota vencida queda EN_MORA y vuelve a VIGENTE cuando se ponen al día.
- **P: ¿Cómo accede el Paciente a su PDF sin el permiso `cobros.ver` (HU-84 esc. 2)?** → R: El PDF solo exige sesión. El personal necesita `cobros.ver`; el paciente, que el cobro sea suyo (si no, 403). No se agrega `cobros.ver` al rol PACIENTE, porque eso le abriría el listado de todos los cobros y cambiaría el detalle del rol que verifica la spec 001 (HU-04).
- **P: ¿Qué hace el recordatorio de una cuota si el correo falla?** → R: Responde 503 `CORREO_NO_ENVIADO` para que la recepción llame. Si el correo sale, queda en la bitácora.
- **P: Formato del número consecutivo** → R: Es `CB-000001`. Sale de un contador en la base de datos dentro de la misma transacción, así que no deja huecos si la transacción se revierte.
- **P: Valores de los enumerados** → R: Se guardan en MAYÚSCULAS, como en el resto del proyecto (`CONTADO`, `PLAN_PAGO`, `EFECTIVO`, `EN_MORA`…), y la API los acepta sin distinguir mayúsculas.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Registrar un cobro (Prioridad: P1) · HU-78

**Como** Administrador o Recepcionista, **quiero** registrar el cobro de los tratamientos de un paciente con su forma de pago, **para** ingresar la venta de forma eficiente.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite ingresar la venta de forma eficiente.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/cobros` y en la pantalla «Cobros › Nuevo cobro», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente activo y los tratamientos cobrados, **cuando** elijo forma de pago contado, registro el pago en efectivo y confirmo, **entonces** el sistema crea el cobro pagado con número consecutivo y muestra «Cobro registrado».
2. **Dado** que elijo forma de pago «plan de pago», **cuando** confirmo, **entonces** el cobro queda pendiente y se abre el formulario del plan (HU-86).
3. **Dado** un descuento mayor que el subtotal o campos inválidos, **cuando** confirmo, **entonces** el sistema lo rechaza con el error (422).

### Historia 2 — Seleccionar la cita del cobro (Prioridad: P1) · HU-79

**Como** Administrador o Recepcionista, **quiero** listar las citas realizadas del paciente, agregar una al cobro o quitarla, **para** cobrar rápidamente lo realizado en la cita.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite cobrar rápidamente lo realizado en la cita.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes/:id/citas?estado=realizada&cobrada=false` y en la pantalla «Cobros › Nuevo cobro (sección Cita)», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el formulario de cobro de un paciente, **cuando** abro «Agregar cita», **entonces** veo sus citas realizadas sin cobrar; las canceladas no se pueden seleccionar.
2. **Dado** una cita seleccionada, **cuando** la agrego, **entonces** sus tratamientos se cargan al cobro; solo puedo agregar una cita por cobro.
3. **Dado** una cita ya cobrada, **cuando** intento agregarla, **entonces** el sistema lo impide (409).
4. **Dado** una cita agregada, **cuando** la quito y confirmo, **entonces** se retiran sus tratamientos del cobro.

### Historia 3 — Agregar o quitar tratamientos del cobro (Prioridad: P1) · HU-80

**Como** Administrador o Recepcionista, **quiero** buscar, listar, agregar y quitar tratamientos en el cobro, **para** cobrar exactamente lo realizado.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite cobrar exactamente lo realizado.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/tratamientos?q&estado=activo` y en la pantalla «Cobros › Nuevo cobro (sección Tratamientos)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el formulario de cobro, **cuando** busco «resina», **entonces** veo los tratamientos activos coincidentes con nombre y precio, o un mensaje si no hay.
2. **Dado** la lista de tratamientos, **cuando** agrego dos, **entonces** aparecen en el detalle con su precio y el total se recalcula.
3. **Dado** un tratamiento en el detalle, **cuando** lo quito y confirmo, **entonces** se retira y veo el mensaje de resultado.

### Historia 4 — Listar y ver los cobros (Prioridad: P1) · HU-81

**Como** Administrador o Recepcionista, **quiero** ver los cobros registrados y el detalle de cada uno, **para** mantener la información organizada y legible.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite mantener la información organizada y legible.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/cobros?page&limit`, `GET /api/v1/cobros/:id` y en la pantalla «Cobros (listado); Cobros › Detalle», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** cobros registrados, **cuando** abro Cobros, **entonces** veo número, fecha, paciente, total, forma de pago, saldo y estado, con los anulados diferenciados.
2. **Dado** un cobro, **cuando** abro su detalle, **entonces** veo los tratamientos, los pagos y, si aplica, el plan de pago con sus cuotas.
3. **Dado** que no hay cobros, **cuando** abro la lista, **entonces** veo «No hay cobros registrados».

### Historia 5 — Buscar cobros (Prioridad: P2) · HU-82

**Como** Administrador o Recepcionista, **quiero** buscar cobros por número, paciente, fecha, estado o forma de pago, **para** encontrar rápidamente la información.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite encontrar rápidamente la información.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/cobros?q&paciente&desde&hasta&estado&formaPago` y en la pantalla «Cobros (buscador)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el buscador, **cuando** filtro por paciente y rango de fechas, **entonces** solo veo los cobros coincidentes con su total.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo un mensaje que lo indica.

### Historia 6 — Anular un cobro (Prioridad: P2) · HU-83

**Como** Administrador, **quiero** anular un cobro con motivo, **para** mantener el orden y corregir errores.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite mantener el orden y corregir errores.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `PATCH /api/v1/cobros/:id/anulacion` y en la pantalla «Cobros › Detalle (Anular)», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un cobro pagado de contado, **cuando** lo anulo con motivo y confirmo, **entonces** queda anulado con aspecto visual distinto, la cita vuelve a estar disponible para cobrar y veo el mensaje de resultado.
2. **Dado** un cobro anulado, **cuando** intento anularlo de nuevo, **entonces** el sistema lo impide.
3. **Dado** un cobro con plan de pago y abonos, **cuando** lo anulo, **entonces** el sistema exige registrar la devolución de lo abonado.

### Historia 7 — Generar el comprobante en PDF (Prioridad: P2) · HU-84

**Como** Administrador, Recepcionista o Paciente, **quiero** generar el PDF del comprobante de un cobro con vista previa, **para** exportarlo o guardarlo.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite exportarlo o guardarlo.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/cobros/:id/pdf` y en la pantalla «Cobros › Detalle (Vista previa PDF)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un cobro, **cuando** pulso «Generar PDF», **entonces** veo una vista previa con datos del consultorio, número, fecha, paciente, tratamientos, pagos y saldo, y puedo descargarlo o cancelar.
2. **Dado** que soy Paciente, **cuando** intento generar el PDF de un cobro ajeno, **entonces** el sistema responde 403.

### Historia 8 — Ver mis pagos como paciente (Prioridad: P2) · HU-85

**Como** Paciente, **quiero** ver mis cobros, pagos y saldos, **para** tener mi información organizada.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite tener mi información organizada.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes/me/cobros` y en la pantalla «Portal del paciente › Mis pagos», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que inicié sesión como Paciente, **cuando** abro Mis pagos, **entonces** veo en una tabla solo mis cobros con fecha, tratamientos, total, pagado, saldo y próximas cuotas.
2. **Dado** un cobro, **cuando** lo abro, **entonces** no tengo acciones para anularlo ni eliminarlo.

### Historia 9 — Crear un plan de pago por cuotas (Prioridad: P1) · HU-86

**Como** Administrador o Recepcionista, **quiero** crear un plan de pago con cuota inicial, número de cuotas y periodicidad para un cobro, **para** facilitar al paciente el pago de tratamientos costosos.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite facilitar al paciente el pago de tratamientos costosos.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/cobros/:id/plan-pago`, `GET /api/v1/planes-pago/:id` y en la pantalla «Cobros › Plan de pago», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un cobro de $ 2.400.000 con forma de pago plan, **cuando** registro cuota inicial de $ 400.000 y 4 cuotas mensuales, **entonces** el sistema crea el plan vigente con 4 cuotas de $ 500.000 y sus fechas de vencimiento.
2. **Dado** un número de cuotas mayor al máximo configurado o una cuota inicial mayor que el total, **cuando** guardo, **entonces** el sistema lo rechaza (422).
3. **Dado** el plan creado, **cuando** lo consulto, **entonces** veo el cronograma de cuotas con valor, vencimiento y estado.

### Historia 10 — Registrar un abono (Prioridad: P1) · HU-87

**Como** Administrador o Recepcionista, **quiero** registrar abonos de un paciente a su plan de pago, **para** llevar el saldo al día.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite llevar el saldo al día.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/planes-pago/:id/abonos` y en la pantalla «Cobros › Plan de pago › Registrar abono», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un plan con saldo $ 2.000.000 y la cuota 1 de $ 500.000 pendiente, **cuando** registro un abono de $ 500.000 en efectivo, **entonces** la cuota 1 queda pagada, el saldo baja a $ 1.500.000 y se genera el comprobante del abono.
2. **Dado** un abono de $ 700.000, **cuando** lo registro, **entonces** cubre la cuota 1 y abona $ 200.000 a la cuota 2.
3. **Dado** un abono mayor que el saldo, **cuando** lo registro, **entonces** el sistema lo rechaza (422).
4. **Dado** que el saldo llega a cero, **cuando** se registra el último abono, **entonces** el plan y el cobro quedan pagados.

### Historia 11 — Consultar los pagos pendientes (Prioridad: P2) · HU-88

**Como** Administrador o Recepcionista, **quiero** ver las cuotas que vencen hoy y las vencidas, **para** hacer seguimiento a la cartera y recordar a los pacientes.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite hacer seguimiento a la cartera y recordar a los pacientes.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/cuotas?estado=pendiente,vencida&venceHasta`, `POST /api/v1/cuotas/:id/recordatorio` y en la pantalla «Cobros › Pagos pendientes», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** cuotas pendientes, **cuando** abro Pagos pendientes, **entonces** veo las que vencen hoy y las vencidas con paciente, celular, cuota, valor, días de mora y saldo total.
2. **Dado** una cuota cuya fecha de vencimiento pasó sin pago, **cuando** corre el proceso diario, **entonces** pasa a vencida y el plan a en mora.
3. **Dado** la lista, **cuando** pulso «Recordar», **entonces** se envía un correo al paciente con el valor y la fecha de la cuota.

### Casos límite (Edge Cases)

- Paciente paga con dos métodos (parte efectivo, parte tarjeta): se registran dos pagos del mismo cobro.
- Cuota vencida sin pago: pasa a vencida y el plan a en mora; aparece en pagos pendientes.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar cobros con paciente activo, tratamientos con cantidad y precio, descuento opcional, forma de pago (contado o plan de pago) y número consecutivo. *(RF-PAG-01 · HU-78)*
- **FR-002**: El sistema DEBE calcular subtotal y total en el servidor y validar que el descuento no supere el subtotal. *(RF-PAG-02 · HU-78)*
- **FR-003**: El sistema DEBE registrar uno o más pagos para cobros de contado hasta completar el total. *(RF-PAG-03 · HU-78)*
- **FR-004**: El sistema DEBE listar en el cobro las citas realizadas no cobradas del paciente, excluyendo las canceladas. *(RF-PAG-04 · HU-79)*
- **FR-005**: El sistema DEBE permitir agregar una sola cita por cobro, cargando sus tratamientos, y quitarla con confirmación. *(RF-PAG-05 · HU-79)*
- **FR-006**: El sistema DEBE impedir agregar citas ya cobradas. *(RF-PAG-06 · HU-79)*
- **FR-007**: El sistema DEBE buscar y listar los tratamientos activos con nombre y precio dentro del formulario de cobro. *(RF-PAG-07 · HU-80)*
- **FR-008**: El sistema DEBE agregar uno o más tratamientos al cobro y quitarlos con confirmación, recalculando el total. *(RF-PAG-08 · HU-80)*
- **FR-009**: El sistema DEBE listar los cobros con número, fecha, paciente, total, forma de pago, saldo y estado, diferenciando los anulados. *(RF-PAG-09 · HU-81)*
- **FR-010**: El sistema DEBE mostrar el detalle del cobro con tratamientos, pagos y plan de pago. *(RF-PAG-10 · HU-81)*
- **FR-011**: El sistema DEBE buscar cobros por número, paciente, rango de fechas, estado y forma de pago, mostrando solo los coincidentes. *(RF-PAG-11 · HU-82)*
- **FR-012**: El sistema DEBE anular cobros con confirmación y motivo, diferenciándolos visualmente y excluyéndolos de los totales. *(RF-PAG-12 · HU-83)*
- **FR-013**: El sistema DEBE liberar la cita asociada y exigir el registro de la devolución cuando el cobro anulado tenga abonos. *(RF-PAG-13 · HU-83)*
- **FR-014**: El sistema DEBE generar el comprobante del cobro en PDF con vista previa y opción de cancelar. *(RF-PAG-14 · HU-84)*
- **FR-015**: El sistema DEBE permitir al Paciente generar solo los comprobantes de sus cobros. *(RF-PAG-15 · HU-84)*
- **FR-016**: El sistema DEBE mostrar al Paciente solo sus cobros con total, pagado, saldo y próximas cuotas, sin acciones de anulación ni eliminación. *(RF-PAG-16 · HU-85)*
- **FR-017**: El sistema DEBE crear planes de pago para cobros a plazo con cuota inicial, número de cuotas (1 al máximo configurado) y periodicidad, generando el cronograma de cuotas. *(RF-PAG-17 · HU-86)*
- **FR-018**: El sistema DEBE registrar la cuota inicial como primer pago y calcular el saldo. *(RF-PAG-18 · HU-86)*
- **FR-019**: El sistema DEBE distribuir el saldo en cuotas iguales ajustando la diferencia de redondeo en la última. *(RF-PAG-19 · HU-86)*
- **FR-020**: El sistema DEBE registrar abonos con método, valor y referencia, aplicándolos a las cuotas pendientes más antiguas. *(RF-PAG-20 · HU-87)*
- **FR-021**: El sistema DEBE actualizar saldo, estado de cuotas y estado del plan, marcando pagados el plan y el cobro cuando el saldo sea cero. *(RF-PAG-21 · HU-87)*
- **FR-022**: El sistema DEBE impedir abonos mayores que el saldo y generar el comprobante de cada abono. *(RF-PAG-22 · HU-87)*
- **FR-023**: El sistema DEBE listar las cuotas que vencen hoy y las vencidas con paciente, contacto, valor, días de mora y saldo. *(RF-PAG-23 · HU-88)*
- **FR-024**: El sistema DEBE marcar diariamente las cuotas vencidas y los planes en mora. *(RF-PAG-24 · HU-88)*
- **FR-025**: El sistema DEBE enviar recordatorios de pago por correo desde la lista. *(RF-PAG-25 · HU-88)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-SEG-07**: El sistema debe registrar en bitácora inalterable cada consulta, creación o anotación de historia clínica (usuario, fecha, paciente, acción) y los cambios de estado, eliminaciones y anulaciones de citas, pacientes y cobros.
- **RNF-PRI-03**: Un Paciente solo ve sus datos, citas y pagos; un Especialista solo su agenda, sus novedades y las historias de sus pacientes.

### Entidades clave (Key Entities)

- **Cobro**: Venta de tratamientos. Atributos: id_cobro, numero, id_paciente, id_cita, fecha, subtotal, descuento, total, forma_pago, estado, motivo_anulacion, id_registrado_por.
- **CobroDetalle**: Tratamiento cobrado. Atributos: id_detalle, id_cobro, id_tratamiento, cantidad, precio_unitario, subtotal.
- **Pago**: Pago o abono. Atributos: id_pago, id_cobro, id_cuota, metodo, valor, referencia, fecha.
- **PlanPago**: Financiación de un cobro. Atributos: id_plan_pago, id_cobro, cuota_inicial, numero_cuotas, periodicidad, saldo, estado.
- **Cuota**: Cuota del plan. Atributos: id_cuota, id_plan_pago, numero, fecha_vencimiento, valor, valor_pagado, estado.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: Los totales de cobros y saldos coinciden con el cálculo manual en el 100 % de las pruebas.
- **SC-002**: Recepción registra un cobro de una cita en menos de 60 segundos.
- **SC-003**: El listado de pagos pendientes del día se obtiene en menos de 3 segundos.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 007-tratamientos, 008-citas.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/cobros` | Registrar un cobro | HU-78 |
| GET | `/api/v1/pacientes/:id/citas?estado=realizada&cobrada=false` | Seleccionar la cita del cobro | HU-79 |
| GET | `/api/v1/tratamientos?q&estado=activo` | Agregar o quitar tratamientos del cobro | HU-80 |
| GET | `/api/v1/cobros?page&limit` | Listar y ver los cobros | HU-81 |
| GET | `/api/v1/cobros/:id` | Consultar detalle (cobros) | HU-81 |
| GET | `/api/v1/cobros?q&paciente&desde&hasta&estado&formaPago` | Buscar cobros | HU-82 |
| PATCH | `/api/v1/cobros/:id/anulacion` | Anular un cobro | HU-83 |
| GET | `/api/v1/cobros/:id/pdf` | Generar el comprobante en PDF | HU-84 |
| GET | `/api/v1/pacientes/me/cobros` | Ver mis pagos como paciente | HU-85 |
| POST | `/api/v1/cobros/:id/plan-pago` | Crear un plan de pago por cuotas | HU-86 |
| GET | `/api/v1/planes-pago/:id` | Consultar detalle (planes-pago) | HU-86 |
| POST | `/api/v1/planes-pago/:id/abonos` | Registrar un abono | HU-87 |
| GET | `/api/v1/cuotas?estado=pendiente,vencida&venceHasta` | Consultar los pagos pendientes | HU-88 |
| POST | `/api/v1/cuotas/:id/recordatorio` | Registrar (recordatorio) | HU-88 |

**Pantallas (frontend vanilla):**

- Cobros › Nuevo cobro — HU-78
- Cobros › Nuevo cobro (sección Cita) — HU-79
- Cobros › Nuevo cobro (sección Tratamientos) — HU-80
- Cobros (listado); Cobros › Detalle — HU-81
- Cobros (buscador) — HU-82
- Cobros › Detalle (Anular) — HU-83
- Cobros › Detalle (Vista previa PDF) — HU-84
- Portal del paciente › Mis pagos — HU-85
- Cobros › Plan de pago — HU-86
- Cobros › Plan de pago › Registrar abono — HU-87
- Cobros › Pagos pendientes — HU-88

**Modelo de datos (lógico):**

*Cobro*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cobro | INT | PK |
| numero | VARCHAR(15) | consecutivo único |
| id_paciente | INT | FK |
| id_cita | INT | FK, opcional, único entre cobros no anulados |
| fecha | DATETIME |  |
| subtotal | DECIMAL(12,2) |  |
| descuento | DECIMAL(12,2) | ≥ 0 |
| total | DECIMAL(12,2) |  |
| forma_pago | ENUM('contado','plan_pago') |  |
| estado | ENUM('pagado','pendiente','anulado') |  |
| motivo_anulacion | VARCHAR(200) |  |
| id_registrado_por | INT | FK |

*CobroDetalle*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_detalle | INT | PK |
| id_cobro | INT | FK |
| id_tratamiento | INT | FK |
| cantidad | TINYINT | ≥ 1 |
| precio_unitario | DECIMAL(12,2) |  |
| subtotal | DECIMAL(12,2) |  |

*Pago*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_pago | INT | PK |
| id_cobro | INT | FK |
| id_cuota | INT | FK, opcional |
| metodo | ENUM('efectivo','tarjeta','transferencia') |  |
| valor | DECIMAL(12,2) | > 0 |
| referencia | VARCHAR(40) |  |
| fecha | DATETIME |  |

*PlanPago*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_plan_pago | INT | PK |
| id_cobro | INT | FK, único |
| cuota_inicial | DECIMAL(12,2) |  |
| numero_cuotas | TINYINT | 1–12 (TBD-04) |
| periodicidad | ENUM('quincenal','mensual') |  |
| saldo | DECIMAL(12,2) |  |
| estado | ENUM('vigente','pagado','en_mora','anulado') |  |

*Cuota*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cuota | INT | PK |
| id_plan_pago | INT | FK |
| numero | TINYINT |  |
| fecha_vencimiento | DATE |  |
| valor | DECIMAL(12,2) |  |
| valor_pagado | DECIMAL(12,2) |  |
| estado | ENUM('pendiente','pagada','vencida') |  |

**Reglas de negocio:**

- **RN-20**: Un cobro tiene al menos un tratamiento; una cita se cobra una sola vez y solo si no está cancelada.
- **RN-21**: Un abono no puede superar el saldo; los abonos se aplican a la cuota más antigua pendiente; el plan queda pagado cuando el saldo llega a cero.
- **RN-22**: Un cobro anulado no suma en ingresos ni en el tablero y no se elimina; un cobro con abonos de plan de pago solo se anula registrando la devolución.

**Validaciones de campos por historia:**

- HU-78: id_paciente (activo); tratamientos (≥1, activos, cantidad ≥ 1); descuento (0..subtotal); forma_pago (contado | plan_pago); pagos (método, valor > 0, referencia si no es efectivo)
- HU-86: cuota_inicial (0..total); numero_cuotas (1–12, TBD-04); periodicidad (quincenal | mensual); fecha_primera_cuota (futura)

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-78 | RF-PAG-01, RF-PAG-02, RF-PAG-03 | HU_12.1.4 |
| 2 | HU-79 | RF-PAG-04, RF-PAG-05, RF-PAG-06 | HU_12.1.7, HU_12.1.8, HU_12.1.9 |
| 3 | HU-80 | RF-PAG-07, RF-PAG-08 | HU_12.1.10, HU_12.1.11, HU_12.1.12, HU_12.1.13 |
| 4 | HU-81 | RF-PAG-09, RF-PAG-10 | HU_12.1.1, HU_12.1.3 |
| 5 | HU-82 | RF-PAG-11 | HU_12.1.2 |
| 6 | HU-83 | RF-PAG-12, RF-PAG-13 | HU_12.1.5, HU_12.1.14 |
| 7 | HU-84 | RF-PAG-14, RF-PAG-15 | HU_12.1.6, HU_12.1.30 |
| 8 | HU-85 | RF-PAG-16 | HU_12.1.28, HU_12.1.29 |
| 9 | HU-86 | RF-PAG-17, RF-PAG-18, RF-PAG-19 | Inferida (ficha) |
| 10 | HU-87 | RF-PAG-20, RF-PAG-21, RF-PAG-22 | Inferida (ficha) |
| 11 | HU-88 | RF-PAG-23, RF-PAG-24, RF-PAG-25 | Inferida (ficha) |

