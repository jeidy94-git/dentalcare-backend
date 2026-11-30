# Contrato de la API: Historia clínica

Base: `/api/v1`. Sobre C3 (excepto el PDF y la descarga de archivos, que son binarios; sus errores sí van en el sobre). Todas las rutas exigen `Authorization: Bearer`.

**Acceso (RN-17, research R-03)**:
- **Permiso**: `historia-clinica.ver` para consultar y `historia-clinica.crear` para toda escritura (research R-08). La Recepcionista y el Paciente reciben 403.
- **Quién**: Solo el especialista **tratante** y el Administrador. El Administrador consulta y gestiona, pero **no firma** anotaciones clínicas (403).
- **Bitácora**: Cada acceso e intento denegado queda en LOG_AUDITORIA.

## Objeto `HistoriaClinica` (vista completa, FR-012)

```json
{ "idHistoria": 1, "idPaciente": 1, "fechaApertura": "2026-11-20",
  "paciente": { "idPaciente": 1, "nombre": "Andrés", "apellido": "Galvis", "tipoDocumento": "CC", "numeroDocumento": "1036000101" },
  "especialistaApertura": { "idEspecialista": 1, "nombre": "Roberto", "apellido": "Martínez" },
  "anamnesis": { "antecedentesMedicos": "…", "antecedentesOdontologicos": "…", "alergias": null, "medicamentos": "…", "habitos": "…" },
  "alertas": [ { "tipo": "ALERGIA", "descripcion": "Penicilina" } ],
  "actualizacionesAnamnesis": [ { "idRegistro": 1, "fechaHora": "…", "especialista": { … }, "anamnesis": { … } } ],
  "evoluciones": [ { "idEvolucion": 1, "idCita": 5, "fechaHora": "…", "especialista": { … }, "motivoConsulta": "…",
                     "diagnostico": "…", "codigoCie10": "K02.1", "procedimiento": "…", "observaciones": "…",
                     "esAclaracionDe": null, "aclaraciones": [ { "idEvolucion": 2, "esAclaracionDe": 1, "observaciones": "…" } ] } ],
  "odontograma": [ { "idRegistro": 2, "pieza": 36, "superficie": "OCLUSAL", "hallazgo": "OBTURADO", "fecha": "…", "especialista": { … }, "vigente": true } ],
  "archivos": [ { "idArchivo": 4, "tipo": "PANORAMICA", "descripcion": "…", "mime": "image/jpeg", "tamanoBytes": 6291456, "fecha": "…", "url": "/api/v1/archivos-clinicos/4" } ],
  "planesTratamiento": [ { "idPlan": 1, "estado": "EN_CURSO", "total": 1850000, "detalles": [ … ], "avance": { "realizados": 1, "total": 2, "porcentaje": 50 } } ],
  "consentimientos": [ { "idConsentimiento": 1, "tratamiento": { … }, "textoVersion": "v2026.1", "aceptadoPor": "…", "fechaHora": "…", "archivoUrl": null } ],
  "documento": "RESERVADO", "createdAt": "…", "updatedAt": "…" }
```

## Endpoints

| Método | Ruta | Permiso | Éxito | Errores principales | HU |
|---|---|---|---|---|---|
| POST | `/pacientes/:id/historia-clinica` `{ antecedentesMedicos, antecedentesOdontologicos, alergias?, medicamentos?, habitos? }` | crear | 201 vista completa | 404 `PACIENTE_NO_EXISTE` · 409 `HISTORIA_YA_EXISTE` (`details.idHistoria`) · 403 · 422 | HU-71 |
| GET | `/pacientes/:id/historia-clinica` | ver | 200 vista completa | 404 `HISTORIA_NO_EXISTE` (`details.sugerencia = 'abrir'`) · 403 | HU-71, HU-75 |
| GET | `/historias-clinicas/:id` | ver | 200 vista completa | 404 · 403 | HU-75 |
| GET | `/historias-clinicas/:id/pdf` | ver | 200 `application/pdf` con «DOCUMENTO RESERVADO» en cada página | 404 · 403 | HU-75 esc. 4 |
| PATCH | `/historias-clinicas/:id/anamnesis` `{ …anamnesis, updatedAt }` | crear | 200 vista completa | 409 `DATOS_DESACTUALIZADOS` · 403 · 422 | HU-71 · FR-003 |
| GET | `/historias-clinicas/:id/evoluciones` | ver | 200 evoluciones con `aclaraciones` | 403 | HU-72 |
| POST | `/historias-clinicas/:id/evoluciones` `{ idCita?, motivoConsulta, diagnostico, codigoCie10?, procedimiento, observaciones?, tratamientos? }` | crear | 201 evolución + `citaRealizada` | 403 (otra agenda o no tratante) · 409 `CITA_DE_OTRO_PACIENTE` · `CITA_CANCELADA` · `CITA_FUTURA` · `EVOLUCION_YA_REGISTRADA` · `CONSENTIMIENTO_REQUERIDO` (`details.tratamientos`) · 422 | HU-72, HU-77 esc. 2 |
| POST | `/evoluciones/:id/aclaraciones` `{ texto }` | crear | 201 aclaración vinculada a la principal | 404 `EVOLUCION_NO_EXISTE` · 403 · 422 | HU-72 esc. 2 |
| PUT · PATCH · DELETE | `/evoluciones/:id` | ver | — | **409 `EVOLUCION_INMUTABLE`** (`details: { sugerencia: 'aclaracion', ruta }`) | HU-72 esc. 2 · RN-18 |
| GET | `/historias-clinicas/:id/odontograma` | ver | 200 `{ piezas[{ pieza, tipo, registros }], leyenda, superficies, admiteTemporales }` | 403 | HU-73 |
| POST | `/historias-clinicas/:id/odontograma` `{ pieza, superficie, hallazgo }` o `{ registros: [...] }` (≤ 32) | crear | 201 registros creados | 422 (FDI, superficie, hallazgo, repetidos, temporales en adulto) · 403 | HU-73 |
| GET | `/historias-clinicas/:id/odontograma/piezas/:pieza` | ver | 200 `{ pieza, historial[] }` (más reciente primero) | 422 · 403 | HU-73 esc. 3 |
| POST | `/historias-clinicas/:id/archivos?tipo&descripcion&nombre` (cuerpo = archivo; `Content-Type: image/jpeg \| image/png \| application/pdf`) | crear | 201 metadatos + `url` | 422 (formato, firma, vacío, > 10 MB, tipo) · 403 | HU-74 |
| GET | `/historias-clinicas/:id/archivos` | ver | 200 metadatos | 403 | HU-74 |
| GET | `/archivos-clinicos/:id` | ver | 200 binario (`Cache-Control: no-store`) | 404 `ARCHIVO_NO_EXISTE` · 404 `ARCHIVO_NO_DISPONIBLE` · 403 | HU-74 esc. 3 |
| POST | `/historias-clinicas/:id/planes-tratamiento` `{ tratamientos: [{ idTratamiento, pieza?, precio? }] }` | crear | 201 plan PROPUESTO con `total`, `detalles`, `avance` | 404/409 tratamiento (007) · 403 · 422 | HU-76 esc. 1 |
| GET | `/historias-clinicas/:id/planes-tratamiento` | ver | 200 | 403 | HU-76 |
| PATCH | `/planes-tratamiento/:id/estado` `{ estado }` | crear | 200 | 409 `TRANSICION_INVALIDA` (`details.permitidos`) · `MISMO_ESTADO` · 404 `PLAN_NO_EXISTE` | HU-76 esc. 2 |
| PATCH | `/planes-tratamiento/:id/detalles/:idDetalle` `{ realizado: bool, idEvolucion? }` | crear | 200 plan (pasa a EN_CURSO / TERMINADO) | 409 `PLAN_NO_EN_EJECUCION` · `EVOLUCION_DE_OTRA_HISTORIA` · 404 `DETALLE_NO_EXISTE` · 422 | HU-76 esc. 3 |
| POST | `/historias-clinicas/:id/consentimientos` `{ idTratamiento, textoVersion, aceptadoPor, idArchivo? }` | crear | 201 con `archivoUrl` | 404 · 409 `ARCHIVO_DE_OTRA_HISTORIA` · 403 · 422 | HU-77 esc. 1 |
| GET | `/historias-clinicas/:id/consentimientos` | ver | 200 | 403 | HU-77 |

**Transiciones del plan**: PROPUESTO → ACEPTADO → EN_CURSO → TERMINADO (ACEPTADO también puede pasar a TERMINADO).

## Integración

| Para | Qué | Cómo |
|---|---|---|
| 008 (RNF-SAF-01) | Alergias del paciente en el detalle de la cita | Puerto `alertas.dePaciente` → `[{ tipo: 'ALERGIA', descripcion }]` |
| 008 / 010 (FR-006) | La cita atendida queda REALIZADA (y cobrable) | En la transacción de la evolución |
| 004 (HU-30) | Especialista con historias no se elimina | Verificador `historias_clinicas` |
| 007 (RN-13) | Tratamiento usado no se elimina | Verificadores `planes_tratamiento` y `consentimientos` |
| 006 (pendiente) | Temporales solo en menores de 12 (HU-73 esc. 4) | Que el puerto `pacientes.obtener` entregue `fechaNacimiento` |
