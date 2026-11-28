# Feature Specification: Historia clínica

**Feature Branch**: `009-historia-clinica`  
**Created**: 2026-11-21  
**Status**: Draft  
**Proyecto**: Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro)) · **SRS**: `SRS-Centro_Odontologico-v2.0.md` §4.9 · **Historias**: HU-71 – HU-77  
**Input**: "Mantiene el expediente clínico digital del paciente —anamnesis, evoluciones de cada atención, odontograma, radiografías, plan de tratamiento y consentimientos informados— con acceso restringido y trazabilidad de cada consulta. La matriz no traía historias para este proceso; todas se infieren de la ficha. Actores: Especialista, Administrador, Paciente."

> Spec generada a partir del SRS v2.0 y de las historias de usuario del proyecto. Respeta la estructura de `spec-template.md` de spec-kit; los encabezados van en español con su equivalente en inglés. Antes de `/speckit.plan`, ejecute `/speckit.clarify` si hay marcas `[NEEDS CLARIFICATION]`.

## Escenarios de usuario y pruebas (User Scenarios & Testing) *(obligatorio)*

### Historia 1 — Abrir la historia clínica con la anamnesis (Prioridad: P1) · HU-71

**Como** Especialista, **quiero** abrir la historia clínica de un paciente registrando antecedentes, alergias, medicamentos y hábitos, **para** tener la información médica disponible antes de tratarlo.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite tener la información médica disponible antes de tratarlo.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/pacientes/:id/historia-clinica`, `GET /api/v1/pacientes/:id/historia-clinica`, `PATCH /api/v1/historias-clinicas/:id/anamnesis` y en la pantalla «Historia clínica › Anamnesis», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente sin historia, **cuando** registro sus antecedentes médicos y odontológicos, alergia a la penicilina y medicamentos actuales, **entonces** el sistema abre la historia con fecha y especialista.
2. **Dado** un paciente con alergias registradas, **cuando** abro su historia o su cita, **entonces** veo la alerta destacada en la cabecera.
3. **Dado** un paciente que ya tiene historia, **cuando** intento abrir otra, **entonces** el sistema me lleva a la existente.

### Historia 2 — Registrar la evolución de una atención (Prioridad: P1) · HU-72

**Como** Especialista, **quiero** registrar en la historia lo realizado en cada cita (motivo, diagnóstico, procedimiento, observaciones), **para** dejar el seguimiento clínico del paciente.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite dejar el seguimiento clínico del paciente.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/historias-clinicas/:id/evoluciones`, `POST /api/v1/evoluciones/:id/aclaraciones` y en la pantalla «Historia clínica › Evoluciones», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una cita pendiente o realizada de mi agenda, **cuando** registro la evolución con motivo, diagnóstico y procedimiento, **entonces** queda guardada con fecha y hora del servidor y mi nombre, y la cita pasa a realizada.
2. **Dado** una evolución guardada, **cuando** intento modificarla, **entonces** el sistema no lo permite y ofrece agregar una aclaración vinculada.
3. **Dado** un paciente que no es de mi agenda, **cuando** intento registrar una evolución, **entonces** el sistema responde 403.

### Historia 3 — Registrar y consultar el odontograma (Prioridad: P1) · HU-73

**Como** Especialista, **quiero** marcar en el odontograma el estado de cada pieza y superficie y ver su evolución en el tiempo, **para** tener el mapa dental actualizado del paciente.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite tener el mapa dental actualizado del paciente.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/historias-clinicas/:id/odontograma`, `POST /api/v1/historias-clinicas/:id/odontograma`, `GET /api/v1/historias-clinicas/:id/odontograma/piezas/:pieza` y en la pantalla «Historia clínica › Odontograma», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** la historia de un paciente adulto, **cuando** abro el odontograma, **entonces** veo las piezas 11 a 48 con numeración FDI y su estado vigente, diferenciado por color y por símbolo o texto.
2. **Dado** la pieza 36, **cuando** registro caries en la superficie oclusal, **entonces** se guarda con fecha y especialista y el odontograma la muestra.
3. **Dado** la pieza 36 con caries, **cuando** registro «obturado» en la misma superficie, **entonces** el nuevo registro reemplaza al vigente y el anterior queda en el historial de la pieza.
4. **Dado** un paciente menor de 12 años, **cuando** abro el odontograma, **entonces** también puedo registrar piezas temporales 51 a 85.

### Historia 4 — Adjuntar radiografías e imágenes (Prioridad: P2) · HU-74

**Como** Especialista, **quiero** adjuntar radiografías y fotos a la historia clínica, **para** tener todas las ayudas diagnósticas en un solo lugar.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite tener todas las ayudas diagnósticas en un solo lugar.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/historias-clinicas/:id/archivos`, `GET /api/v1/archivos-clinicos/:id` y en la pantalla «Historia clínica › Radiografías», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** la historia de un paciente, **cuando** adjunto una radiografía panorámica JPG de 6 MB con descripción, **entonces** queda listada con tipo, fecha y miniatura.
2. **Dado** un archivo de más de 10 MB o en formato no permitido, **cuando** lo adjunto, **entonces** el sistema lo rechaza (422).
3. **Dado** un usuario sin permiso sobre historias clínicas, **cuando** intenta descargar el archivo, **entonces** el sistema responde 403.

### Historia 5 — Consultar la historia clínica (Prioridad: P1) · HU-75

**Como** Especialista o Administrador, **quiero** consultar la historia clínica completa de un paciente, **para** tomar decisiones de tratamiento informadas.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite tomar decisiones de tratamiento informadas.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `GET /api/v1/pacientes/:id/historia-clinica`, `GET /api/v1/historias-clinicas/:id/pdf` y en la pantalla «Historia clínica (vista completa)», con los datos semilla, verificando los escenarios 1 a 4.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** un paciente de mi agenda, **cuando** abro su historia, **entonces** veo anamnesis, alertas, evoluciones en orden cronológico, odontograma, radiografías, plan de tratamiento y consentimientos.
2. **Dado** que soy Recepcionista, **cuando** intento abrir una historia clínica, **entonces** el sistema responde 403.
3. **Dado** cualquier acceso a la historia, **cuando** se realiza, **entonces** queda en la bitácora con usuario, fecha y hora.
4. **Dado** la historia, **cuando** pulso Imprimir, **entonces** obtengo un PDF con todas las secciones y la marca «Documento reservado».

### Historia 6 — Registrar el plan de tratamiento (Prioridad: P1) · HU-76

**Como** Especialista, **quiero** registrar el plan de tratamiento propuesto al paciente con sus tratamientos y costo, **para** acordar con el paciente lo que se hará y cuánto costará.

**Por qué esta prioridad (Why this priority)**: Prioridad Alta en el backlog del proyecto. Aporta valor porque permite acordar con el paciente lo que se hará y cuánto costará.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/historias-clinicas/:id/planes-tratamiento`, `PATCH /api/v1/planes-tratamiento/:id/estado`, `PATCH /api/v1/planes-tratamiento/:id/detalles/:idDetalle` y en la pantalla «Historia clínica › Plan de tratamiento», con los datos semilla, verificando los escenarios 1 a 3.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** la historia de un paciente, **cuando** registro un plan con «Endodoncia pieza 36» y «Corona pieza 36» con sus precios, **entonces** el plan queda propuesto con el total calculado.
2. **Dado** un plan propuesto, **cuando** el paciente lo acepta, **entonces** lo marco aceptado y queda disponible para crear el plan de pago.
3. **Dado** un tratamiento del plan realizado en una cita, **cuando** se registra la evolución, **entonces** puedo marcarlo realizado y el plan muestra el avance.

### Historia 7 — Registrar el consentimiento informado (Prioridad: P2) · HU-77

**Como** Especialista, **quiero** registrar la aceptación del consentimiento informado antes de un procedimiento, **para** cumplir la obligación legal y ética antes de intervenir al paciente.

**Por qué esta prioridad (Why this priority)**: Prioridad Media en el backlog del proyecto. Aporta valor porque permite cumplir la obligación legal y ética antes de intervenir al paciente.

**Prueba independiente (Independent Test)**: Se prueba de forma aislada invocando `POST /api/v1/historias-clinicas/:id/consentimientos` y en la pantalla «Historia clínica › Consentimientos», con los datos semilla, verificando los escenarios 1 a 2.

**Escenarios de aceptación (Acceptance Scenarios)**:

1. **Dado** una endodoncia por realizar, **cuando** el paciente (o su acudiente) acepta el consentimiento, **entonces** registro quién aceptó, la fecha y hora y adjunto el documento firmado escaneado.
2. **Dado** un tratamiento marcado como «requiere consentimiento» sin consentimiento aceptado, **cuando** intento registrar su evolución, **entonces** el sistema lo impide (409).

### Casos límite (Edge Cases)

- Paciente atendido por primera vez sin historia: al registrar la primera evolución se exige abrir la historia (anamnesis).
- Radiografía de más de 10 MB o en formato no permitido: se rechaza (se aceptan JPG, PNG y PDF).

## Requerimientos (Requirements) *(obligatorio)*

### Requerimientos funcionales (Functional Requirements)

- **FR-001**: El sistema DEBE abrir una única historia clínica por paciente con antecedentes médicos y odontológicos, alergias, medicamentos y hábitos. *(RF-HCL-01 · HU-71)*
- **FR-002**: El sistema DEBE mostrar las alergias y alertas médicas en la cabecera de la historia y de las citas del paciente. *(RF-HCL-02 · HU-71)*
- **FR-003**: El sistema DEBE permitir actualizar la anamnesis agregando la fecha y el especialista de cada actualización. *(RF-HCL-03 · HU-71)*
- **FR-004**: El sistema DEBE registrar evoluciones con motivo de consulta, diagnóstico, procedimiento y observaciones, asociadas a la cita, con fecha, hora y especialista. *(RF-HCL-04 · HU-72)*
- **FR-005**: El sistema DEBE impedir modificar o eliminar evoluciones y permitir agregar aclaraciones vinculadas. *(RF-HCL-05 · HU-72)*
- **FR-006**: El sistema DEBE marcar la cita como realizada al registrar su evolución. *(RF-HCL-06 · HU-72)*
- **FR-007**: El sistema DEBE mostrar el odontograma con numeración FDI (permanentes 11–48 y temporales 51–85) y el estado vigente de cada pieza y superficie, sin depender solo del color. *(RF-HCL-07 · HU-73)*
- **FR-008**: El sistema DEBE registrar hallazgos por pieza y superficie con fecha y especialista, conservando el historial de cada pieza. *(RF-HCL-08 · HU-73)*
- **FR-009**: El sistema DEBE validar que la pieza y la superficie existan en la numeración FDI. *(RF-HCL-09 · HU-73)*
- **FR-010**: El sistema DEBE adjuntar a la historia radiografías e imágenes JPG, PNG o PDF de hasta 10 MB con tipo, descripción y fecha. *(RF-HCL-10 · HU-74)*
- **FR-011**: El sistema DEBE almacenar los archivos clínicos fuera de la carpeta pública y servirlos solo a usuarios autorizados. *(RF-HCL-11 · HU-74)*
- **FR-012**: El sistema DEBE mostrar la historia clínica completa con anamnesis, alertas, evoluciones cronológicas, odontograma, radiografías, plan de tratamiento y consentimientos. *(RF-HCL-12 · HU-75)*
- **FR-013**: El sistema DEBE restringir el acceso a la historia al especialista tratante y al Administrador y registrar cada acceso en la bitácora. *(RF-HCL-13 · HU-75)*
- **FR-014**: El sistema DEBE generar el PDF de la historia clínica marcado como documento reservado. *(RF-HCL-14 · HU-75)*
- **FR-015**: El sistema DEBE registrar planes de tratamiento con tratamientos, pieza opcional y precio, calculando el total. *(RF-HCL-15 · HU-76)*
- **FR-016**: El sistema DEBE gestionar los estados del plan (propuesto, aceptado, en curso, terminado) y el avance de sus tratamientos. *(RF-HCL-16 · HU-76)*
- **FR-017**: El sistema DEBE registrar consentimientos informados por tratamiento con versión del texto, persona que acepta, fecha y hora y documento opcional. *(RF-HCL-17 · HU-77)*
- **FR-018**: El sistema DEBE impedir registrar la evolución de tratamientos que requieren consentimiento sin uno aceptado. *(RF-HCL-18 · HU-77)*

### Requerimientos no funcionales aplicables

Aplican todos los principios de `constitution.md` y los RNF transversales del SRS §5. En particular:

- **RNF-SEG-07**: El sistema debe registrar en bitácora inalterable cada consulta, creación o anotación de historia clínica (usuario, fecha, paciente, acción) y los cambios de estado, eliminaciones y anulaciones de citas, pacientes y cobros.
- **RNF-PRI-02**: Solo el especialista tratante, el Administrador y el propio paciente (en lo que le corresponda) pueden acceder a la historia clínica; la Recepcionista no ve diagnósticos, evoluciones ni radiografías.
- **RNF-PRI-04**: Los archivos clínicos (radiografías, consentimientos) deben almacenarse fuera de la carpeta pública y servirse solo a usuarios autorizados.
- **RNF-SAF-01**: El sistema debe mostrar en la cabecera de la historia clínica y al agendar las alergias y alertas médicas registradas del paciente, porque un procedimiento con un anestésico o material al que el paciente es alérgico puede causarle daño.
- **RNF-SAF-02**: Las anotaciones de historia clínica no deben poder modificarse ni eliminarse después de guardadas; solo se agregan notas aclaratorias.
- **RNF-REN-03**: La carga de una radiografía de hasta 10 MB debe completarse en 10 s o menos en una conexión de 10 Mbps.

### Entidades clave (Key Entities)

- **HistoriaClinica**: Expediente del paciente. Atributos: id_historia, id_paciente, fecha_apertura, antecedentes_medicos, antecedentes_odontologicos, alergias, medicamentos, habitos, id_especialista_apertura.
- **Evolucion**: Anotación de una atención. Atributos: id_evolucion, id_historia, id_cita, id_especialista, fecha_hora, motivo_consulta, diagnostico, procedimiento, observaciones, es_aclaracion_de.
- **OdontogramaRegistro**: Estado de una pieza o superficie. Atributos: id_registro, id_historia, pieza, superficie, hallazgo, fecha, id_especialista, vigente.
- **ArchivoClinico**: Radiografía o imagen. Atributos: id_archivo, id_historia, tipo, descripcion, ruta_privada, fecha, id_subido_por.
- **PlanTratamiento**: Tratamientos propuestos. Atributos: id_plan, id_historia, fecha, estado, total.
- **PlanTratamientoDetalle**: Ítem del plan. Atributos: id_detalle, id_plan, id_tratamiento, pieza, precio, realizado.
- **Consentimiento**: Consentimiento informado. Atributos: id_consentimiento, id_historia, id_tratamiento, texto_version, aceptado_por, fecha_hora, archivo_url.

## Criterios de éxito (Success Criteria) *(obligatorio)*

### Resultados medibles (Measurable Outcomes)

- **SC-001**: El especialista consulta la historia completa de un paciente en menos de 3 segundos.
- **SC-002**: El 100 % de los accesos a historias clínicas queda en la bitácora.
- **SC-003**: El 0 % de las anotaciones clínicas se modifica después de guardada.

## Supuestos (Assumptions)

- Se implementa después de (o junto con) las specs: 006-pacientes, 008-citas.
- La autenticación JWT y la autorización por permisos están disponibles (spec de acceso); mientras no lo estén, los endpoints se prueban con un usuario semilla.

## Insumos para `/speckit.plan` (no normativo)

Detalle orientativo para el plan técnico. No reemplaza las decisiones del plan, pero cualquier desviación debe quedar justificada en `plan.md`.

**API REST sugerida** (base `/api/v1`, sobre `{ ok, data, meta, error }`):

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/pacientes/:id/historia-clinica` | Abrir la historia clínica con la anamnesis | HU-71 |
| GET | `/api/v1/pacientes/:id/historia-clinica` | Listar o consultar historia clinica | HU-71, HU-75 |
| PATCH | `/api/v1/historias-clinicas/:id/anamnesis` | Actualizar anamnesis | HU-71 |
| POST | `/api/v1/historias-clinicas/:id/evoluciones` | Registrar la evolución de una atención | HU-72 |
| POST | `/api/v1/evoluciones/:id/aclaraciones` | Registrar (aclaraciones) | HU-72 |
| GET | `/api/v1/historias-clinicas/:id/odontograma` | Registrar y consultar el odontograma | HU-73 |
| POST | `/api/v1/historias-clinicas/:id/odontograma` | Registrar (odontograma) | HU-73 |
| GET | `/api/v1/historias-clinicas/:id/odontograma/piezas/:pieza` | Consultar detalle (piezas) | HU-73 |
| POST | `/api/v1/historias-clinicas/:id/archivos` | Adjuntar radiografías e imágenes | HU-74 |
| GET | `/api/v1/archivos-clinicos/:id` | Consultar detalle (archivos-clinicos) | HU-74 |
| GET | `/api/v1/historias-clinicas/:id/pdf` | Listar o consultar pdf | HU-75 |
| POST | `/api/v1/historias-clinicas/:id/planes-tratamiento` | Registrar el plan de tratamiento | HU-76 |
| PATCH | `/api/v1/planes-tratamiento/:id/estado` | Actualizar estado | HU-76 |
| PATCH | `/api/v1/planes-tratamiento/:id/detalles/:idDetalle` | Actualizar parcialmente | HU-76 |
| POST | `/api/v1/historias-clinicas/:id/consentimientos` | Registrar el consentimiento informado | HU-77 |

**Pantallas (frontend vanilla):**

- Historia clínica › Anamnesis — HU-71
- Historia clínica › Evoluciones — HU-72
- Historia clínica › Odontograma — HU-73
- Historia clínica › Radiografías — HU-74
- Historia clínica (vista completa) — HU-75
- Historia clínica › Plan de tratamiento — HU-76
- Historia clínica › Consentimientos — HU-77

**Modelo de datos (lógico):**

*HistoriaClinica*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_historia | INT | PK |
| id_paciente | INT | FK, único |
| fecha_apertura | DATE |  |
| antecedentes_medicos | TEXT |  |
| antecedentes_odontologicos | TEXT |  |
| alergias | VARCHAR(300) |  |
| medicamentos | VARCHAR(300) |  |
| habitos | VARCHAR(300) |  |
| id_especialista_apertura | INT | FK |

*Evolucion*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_evolucion | INT | PK |
| id_historia | INT | FK |
| id_cita | INT | FK, opcional |
| id_especialista | INT | FK |
| fecha_hora | DATETIME | del servidor |
| motivo_consulta | VARCHAR(300) |  |
| diagnostico | TEXT |  |
| procedimiento | TEXT |  |
| observaciones | TEXT |  |
| es_aclaracion_de | INT | FK → Evolucion, opcional |

*OdontogramaRegistro*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_registro | INT | PK |
| id_historia | INT | FK |
| pieza | TINYINT | numeración FDI 11–48 o 51–85 |
| superficie | ENUM('vestibular','lingual','mesial','distal','oclusal','completa') |  |
| hallazgo | ENUM('sano','caries','obturado','ausente','extraccion_indicada','endodoncia','corona','sellante','fractura') |  |
| fecha | DATETIME |  |
| id_especialista | INT | FK |
| vigente | BOOLEAN |  |

*ArchivoClinico*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_archivo | INT | PK |
| id_historia | INT | FK |
| tipo | ENUM('periapical','panoramica','bite_wing','foto','otro') |  |
| descripcion | VARCHAR(200) |  |
| ruta_privada | VARCHAR(255) |  |
| fecha | DATE |  |
| id_subido_por | INT | FK |

*PlanTratamiento*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_plan | INT | PK |
| id_historia | INT | FK |
| fecha | DATE |  |
| estado | ENUM('propuesto','aceptado','en_curso','terminado') |  |
| total | DECIMAL(12,2) |  |

*PlanTratamientoDetalle*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_detalle | INT | PK |
| id_plan | INT | FK |
| id_tratamiento | INT | FK |
| pieza | TINYINT | opcional |
| precio | DECIMAL(12,2) |  |
| realizado | BOOLEAN |  |

*Consentimiento*

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_consentimiento | INT | PK |
| id_historia | INT | FK |
| id_tratamiento | INT | FK |
| texto_version | VARCHAR(20) |  |
| aceptado_por | VARCHAR(100) | paciente o acudiente |
| fecha_hora | DATETIME |  |
| archivo_url | VARCHAR(255) | opcional |

**Reglas de negocio:**

- **RN-17**: Solo el especialista tratante y el Administrador acceden a la historia clínica completa; cada acceso queda en la bitácora.
- **RN-18**: Las evoluciones y registros del odontograma no se editan ni eliminan; las correcciones se agregan como aclaraciones o nuevos registros que reemplazan el vigente.
- **RN-19**: No se realiza un procedimiento que requiera consentimiento sin un consentimiento aceptado registrado.

## Trazabilidad

| Historia spec | HU | RF | Excel |
|---|---|---|---|
| 1 | HU-71 | RF-HCL-01, RF-HCL-02, RF-HCL-03 | Inferida (ficha) |
| 2 | HU-72 | RF-HCL-04, RF-HCL-05, RF-HCL-06 | Inferida (ficha) |
| 3 | HU-73 | RF-HCL-07, RF-HCL-08, RF-HCL-09 | Inferida (ficha) |
| 4 | HU-74 | RF-HCL-10, RF-HCL-11 | Inferida (ficha) |
| 5 | HU-75 | RF-HCL-12, RF-HCL-13, RF-HCL-14 | Inferida (ficha) |
| 6 | HU-76 | RF-HCL-15, RF-HCL-16 | Inferida (ficha) |
| 7 | HU-77 | RF-HCL-17, RF-HCL-18 | Inferida (ficha) |

