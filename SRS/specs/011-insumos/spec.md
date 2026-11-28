# Feature Specification: Insumos

**Feature Branch**: `011-insumos`  
**Created**: 2026-11-21  
**Status**: Draft  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.11 · **Historias**: HU-89 – HU-90  
**Input**: "Control básico de existencias de los insumos odontológicos más utilizados, necesario para el indicador de insumos de la matriz (HU_03.1.4). La ficha no lo incluye en el alcance; su inclusión queda sujeta a TBD-05. Actores: Administrador, Especialista."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Registrar y consultar insumos (Prioridad: P3) · HU-89

**Como** Administrador, **quiero** registrar los insumos con su unidad y existencia mínima y consultar sus existencias, **para** saber qué materiales hay disponibles.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite saber qué materiales hay disponibles.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/insumos`, `GET /api/v1/insumos`, `PUT /api/v1/insumos/:id` y en la pantalla «Insumos (listado y formulario)», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** que registro «Anestesia lidocaína» en unidades con mínimo 5, **cuando** guardo, **entonces** queda activo con existencia 0.
2. **Dado** insumos registrados, **cuando** abro Insumos, **entonces** veo nombre, unidad, existencia y mínimo, resaltando los que están por debajo del mínimo.

### Historia 2 — Registrar entradas y consumos de insumos (Prioridad: P3) · HU-90

**Como** Administrador o Especialista, **quiero** registrar las entradas de insumos y los consumos en las citas, **para** mantener la existencia al día.

**Por qué esta prioridad (Why this priority)**: Prioridad Baja en el backlog del proyecto. Aporta valor porque permite mantener la existencia al día.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/insumos/:id/movimientos`, `GET /api/v1/insumos/:id/movimientos` y en la pantalla «Insumos › Movimientos», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una compra de 50 unidades de anestesia, **cuando** registro la entrada, **entonces** la existencia aumenta en 50.
2. **Dado** una cita realizada, **cuando** el especialista registra el consumo de 2 unidades, **entonces** la existencia disminuye en 2 y el consumo queda asociado a la cita.
3. **Dado** un consumo mayor que la existencia, **cuando** lo registro, **entonces** el sistema lo rechaza (409).

### Casos límite (Edge Cases)

- Ajuste por inventario físico: se registra como ajuste con observación.

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE registrar, editar y desactivar insumos con nombre único, unidad y existencia mínima. *(RF-INS-01 · HU-89)*
- **FR-002**: El sistema DEBE listar los insumos con existencia actual y resaltar los que estén por debajo del mínimo. *(RF-INS-02 · HU-89)*
- **FR-003**: El sistema DEBE registrar entradas, consumos (asociados opcionalmente a una cita) y ajustes de insumos, actualizando la existencia. *(RF-INS-03 · HU-90)*
- **FR-004**: El sistema DEBE impedir que la existencia quede negativa. *(RF-INS-04 · HU-90)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5.

### Entidades clave (Key Entities)

- **Insumo**: Material consumible. Atributos: id_insumo, nombre, unidad, existencia, stock_minimo, estado.
- **MovimientoInsumo**: Entrada o consumo. Atributos: id_movimiento, id_insumo, tipo, cantidad, id_cita, fecha, id_usuario.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: La existencia mostrada coincide con la suma de movimientos en el 100 % de las pruebas.

## Supuestos (Assumptions)

- Alcance por confirmar con el Product Owner (TBD-05).
- Se implementa después de (o junto con) las specs: 007-tratamientos.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/insumos` | Registrar y consultar insumos | HU-89 |
| GET | `/api/v1/insumos` | Listar o consultar insumos | HU-89 |
| PUT | `/api/v1/insumos/:id` | Actualizar (insumos) | HU-89 |
| POST | `/api/v1/insumos/:id/movimientos` | Registrar entradas y consumos de insumos | HU-90 |
| GET | `/api/v1/insumos/:id/movimientos` | Listar o consultar movimientos | HU-90 |

**Pantallas (frontend vanilla):**

- Insumos (listado y formulario) — HU-89
- Insumos › Movimientos — HU-90

**Modelo de datos (lógico):**

*Insumo*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_insumo | INT | PK |
| nombre | VARCHAR(60) | único |
| unidad | VARCHAR(20) | p. ej. unidad, caja, ml |
| existencia | DECIMAL(10,2) | ≥ 0 |
| stock_minimo | DECIMAL(10,2) | por defecto 5 |
| estado | ENUM('activo','inactivo') |  |

*MovimientoInsumo*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_movimiento | INT | PK |
| id_insumo | INT | FK |
| tipo | ENUM('entrada','consumo','ajuste') |  |
| cantidad | DECIMAL(10,2) | > 0 |
| id_cita | INT | FK, opcional |
| fecha | DATETIME |  |
| id_usuario | INT | FK |

**Reglas de negocio:**

- **RN-23**: La existencia de un insumo nunca queda negativa; un consumo mayor que la existencia se rechaza.

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-89 | RF-INS-01, RF-INS-02 | Inferida (ficha) |
| 2 | HU-90 | RF-INS-03, RF-INS-04 | Inferida (ficha) |

