# Feature Specification: Tablero de indicadores

**Feature Branch**: `012-tablero-indicadores`  
**Created**: 2026-11-21  
**Status**: Draft  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.12 · **Historias**: HU-91 – HU-96  
**Input**: "Muestra los indicadores de negocio del consultorio: tratamientos por especialista, tratamientos más vendidos, ingresos del día, tratamientos activos, insumos críticos y un tablero mensual con gráficos. Las historias de la matriz para Administrador y «usuario» se unifican; el acceso se controla por permiso. Actores: Administrador, Recepcionista."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Ver los tratamientos del día por especialista (Prioridad: P2) · HU-91

**Como** Administrador o Recepcionista, **quiero** ver cuántos tratamientos realizó hoy cada especialista, **para** saber cuáles especialistas son los más solicitados.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite saber cuáles especialistas son los más solicitados.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/indicadores/tratamientos-por-especialista?fecha` y en la pantalla «Inicio › Tablero», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** cobros del día, **cuando** abro el tablero, **entonces** veo por especialista el número de tratamientos realizados y destacado el que más tiene.
2. **Dado** que no hay tratamientos hoy, **cuando** abro el tablero, **entonces** el indicador muestra 0.

### Historia 2 — Ver los tratamientos más vendidos del mes (Prioridad: P2) · HU-92

**Como** Administrador o Recepcionista, **quiero** ver los tratamientos más vendidos del mes, **para** saber cuáles son los más demandados.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite saber cuáles son los más demandados.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/indicadores/tratamientos-top?mes` y en la pantalla «Inicio › Tablero», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** cobros del mes, **cuando** abro el tablero, **entonces** veo el top 5 de tratamientos por cantidad vendida con su ingreso.

### Historia 3 — Ver los ingresos del día (Prioridad: P2) · HU-93

**Como** Administrador o Recepcionista, **quiero** ver el total cobrado en el día, **para** conocer el movimiento de caja.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite conocer el movimiento de caja.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/indicadores/ingresos-dia?fecha` y en la pantalla «Inicio › Tablero», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** pagos del día, **cuando** abro el tablero, **entonces** veo el total recaudado por método de pago.
2. **Dado** que se anula un cobro, **cuando** vuelvo al tablero, **entonces** el total se actualiza sin ese cobro.

### Historia 4 — Ver los tratamientos activos (Prioridad: P3) · HU-94

**Como** Administrador o Recepcionista, **quiero** ver los tratamientos activos registrados, **para** saber qué servicios se pueden ofrecer.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite saber qué servicios se pueden ofrecer.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/tratamientos?estado=activo` y en la pantalla «Inicio › Tablero», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el tablero, **cuando** lo abro, **entonces** veo el número de tratamientos activos y un acceso a su lista, sin incluir los inactivos.

### Historia 5 — Ver los insumos con baja existencia (Prioridad: P3) · HU-95

**Como** Administrador, **quiero** ver los insumos más utilizados en la semana y los que tienen baja existencia, **para** llevar un mejor control de los insumos.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite llevar un mejor control de los insumos.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/indicadores/insumos` y en la pantalla «Inicio › Tablero», con los datos semilla, verificando los escenarios 1 a 1.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** consumos de la semana, **cuando** abro el tablero, **entonces** veo los insumos más consumidos y los que tienen menos de 5 unidades, con un mensaje de alerta.

### Historia 6 — Ver el tablero mensual con gráficos (Prioridad: P2) · HU-96

**Como** Administrador, **quiero** ver los indicadores del mes en gráficos de barras y circulares, **para** analizar el desempeño del consultorio de un vistazo.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite analizar el desempeño del consultorio de un vistazo.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/indicadores/mensual?mes` y en la pantalla «Inicio › Tablero mensual», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** el mes en curso, **cuando** abro el tablero mensual, **entonces** veo en gráficos los tratamientos más vendidos, las ganancias, los pagos totales, los pagos por especialista y los insumos.
2. **Dado** un mes sin datos, **cuando** lo selecciono, **entonces** veo un mensaje que lo indica.

### Casos límite (Edge Cases)

- Día sin cobros: los indicadores muestran $ 0 y el mensaje «Sin datos para el periodo».

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE mostrar el número de tratamientos realizados en el día por especialista, destacando el de mayor cantidad. *(RF-DES-01 · HU-91)*
- **FR-002**: El sistema DEBE mostrar los 5 tratamientos más vendidos del mes por cantidad, con su ingreso. *(RF-DES-02 · HU-92)*
- **FR-003**: El sistema DEBE mostrar el total recaudado del día por método de pago, actualizado después de cada cobro, abono o anulación. *(RF-DES-03 · HU-93)*
- **FR-004**: El sistema DEBE mostrar en el tablero los tratamientos activos, excluyendo los inactivos. *(RF-DES-04 · HU-94)*
- **FR-005**: El sistema DEBE mostrar los insumos más consumidos de la semana y alertar los que tengan menos de 5 unidades o su mínimo configurado. *(RF-DES-05 · HU-95)*
- **FR-006**: El sistema DEBE mostrar el tablero del mes seleccionado con tratamientos más vendidos, ganancias, pagos totales, pagos por especialista e insumos en gráficos de barras y circulares. *(RF-DES-06 · HU-96)*
- **FR-007**: El sistema DEBE informar cuando el mes no tenga datos. *(RF-DES-07 · HU-96)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El tablero carga en menos de 3 segundos.
- **SC-002**: Los ingresos del día coinciden con la suma de pagos no anulados en el 100 % de las pruebas.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 008-citas, 010-cobros-pagos.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| GET | `/api/v1/indicadores/tratamientos-por-especialista?fecha` | Ver los tratamientos del día por especialista | HU-91 |
| GET | `/api/v1/indicadores/tratamientos-top?mes` | Ver los tratamientos más vendidos del mes | HU-92 |
| GET | `/api/v1/indicadores/ingresos-dia?fecha` | Ver los ingresos del día | HU-93 |
| GET | `/api/v1/tratamientos?estado=activo` | Ver los tratamientos activos | HU-94 |
| GET | `/api/v1/indicadores/insumos` | Ver los insumos con baja existencia | HU-95 |
| GET | `/api/v1/indicadores/mensual?mes` | Ver el tablero mensual con gráficos | HU-96 |

**Pantallas (frontend vanilla):**

- Inicio › Tablero — HU-91, HU-92, HU-93, HU-94, HU-95
- Inicio › Tablero mensual — HU-96

**Reglas de negocio:**

- **RN-24**: Los indicadores excluyen cobros anulados y citas canceladas y se recalculan después de cada cobro o anulación.

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-91 | RF-DES-01 | HU_03.1.0, HU_03.2.0 |
| 2 | HU-92 | RF-DES-02 | HU_03.1.1, HU_03.2.1 |
| 3 | HU-93 | RF-DES-03 | HU_03.1.2, HU_03.2.2 |
| 4 | HU-94 | RF-DES-04 | HU_03.1.3, HU_03.2.3 |
| 5 | HU-95 | RF-DES-05 | HU_03.1.4 |
| 6 | HU-96 | RF-DES-06, RF-DES-07 | HU_03.2.4 |

