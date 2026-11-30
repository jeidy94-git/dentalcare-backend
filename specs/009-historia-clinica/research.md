# Investigación (Phase 0): Historia clínica

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-29

## R-01 · Base y dependencias

- **Rama**: `feature/009-historia-clinica` sale de `feature/005-horarios-novedades` (004 → 010 → 008 → 007 → 003).
- **De la 008 y la 010**: Usa CITA y CITA_TRATAMIENTO, `citaService.obtenerCita`, `citaModel.cambiarEstado` y `utils/pdf`.
- **De la 007**: Usa TRATAMIENTO, `exigirActivo`, `obtenerPorId` y el registro `usos`.
- **De la 004**: Usa el registro `usos`.
- **Pacientes**: Siempre por el puerto `pacientes`, porque la 006 aún no existe.

## R-02 · Bitácora inalterable de cada acceso (RNF-SEG-07, SC-002)

- **Dónde**: Cada consulta, creación, anotación, descarga, impresión e intento denegado se registra con `auditoria.service.registrar` (spec 003) en LOG_AUDITORIA.
- **Datos**: Usuario, correo, `entidad = HISTORIA_CLINICA`, `id_entidad`, detalle e IP.
- **Acciones**: Viven en `historiaService.ACCIONES` (`VER_HISTORIA_CLINICA`, `ACCESO_DENEGADO_HISTORIA`, `IMPRIMIR_HISTORIA_CLINICA`…). No se modifica `auditoria.service.js` (protegido), porque `registrar` acepta cualquier acción.

## R-03 · Quién accede (RN-17, RNF-PRI-02)

1. **Permiso**: `historia-clinica.ver` para consultar y `historia-clinica.crear` para escribir (R-08). La Recepcionista y el Paciente no los tienen: el middleware responde 403.
2. **Especialista tratante del paciente**: Es el que tiene o tuvo al menos una cita con él, abrió su historia o registró una evolución en ella. Una sola consulta SQL con tres `EXISTS`.
3. **Administrador** (`nombreRol = ADMINISTRADOR`): Consulta todo, adjunta archivos, registra consentimientos y cambia el estado de planes. **No firma** anotaciones clínicas (apertura, anamnesis, evoluciones, odontograma, creación del plan y su avance): exigen un especialista, porque cada una lleva su `id_especialista`.
4. **Cualquier otro rol** con el permiso (p. ej. uno personalizado): 403. La spec solo admite al tratante y al Administrador.

El portal del propio paciente («en lo que le corresponda», RNF-PRI-02) no tiene historia de usuario en esta spec y queda fuera del alcance.

## R-04 · Evoluciones

- **Inmutables (RN-18)**: El modelo solo hace INSERT y SELECT. `PUT`, `PATCH` y `DELETE /evoluciones/:id` existen solo para responder 409 `EVOLUCION_INMUTABLE`, con la ruta de aclaraciones (HU-72 esc. 2).
- **Aclaraciones**: Son filas de EVOLUCION con `es_aclaracion_de` apuntando a la evolución **principal**, aunque se aclare una aclaración.
- **Una evolución principal por cita**: Una segunda responde 409 `EVOLUCION_YA_REGISTRADA`; las notas siguientes son aclaraciones.
- **La cita**: Debe ser del paciente (409), de la agenda del especialista (403), no CANCELADA (409) y de hoy o anterior (409 `CITA_FUTURA`: no se registra lo que no ha ocurrido).
- **FR-006**: Si la cita estaba PENDIENTE, pasa a REALIZADA **en la misma transacción** con `citaModel.cambiarEstado(…, tx)`. Así se habilita su cobro sin cambios en la 010 (contrato 010 §5).
- **FK**: `EVOLUCION.id_cita` es `ON DELETE SET NULL`: la anotación sobrevive aunque la cita se borre. La 008 solo deja borrar citas canceladas, y la prueba de la 007 vacía CITA con SQL directo.

## R-05 · Odontograma

- **FDI**: Permanentes en los cuadrantes 1–4 (piezas 1–8) y temporales en los 5–8 (piezas 1–5). Se valida con listas exactas: 19, 49, 56 o 90 dan 422.
- **Superficie y hallazgo**: Los ENUM de la spec, guardados en MAYÚSCULAS como el resto de la BD, con CHECK.
- **Reemplazo**: Un registro nuevo pone `vigente = 0` al registro actual de la misma pieza y superficie, en una transacción con `FOR UPDATE` sobre la historia. El historial de la pieza lo devuelve ordenado del más reciente al más antiguo.
- **Accesibilidad**: Cada hallazgo trae `color`, `simbolo` y `etiqueta` (FR-007: «sin depender solo del color»).
- **Menores de 12 años (HU-73 esc. 4)**: La ficha mínima de PACIENTE no tiene fecha de nacimiento; la agregará la 006. Si el puerto `pacientes` entrega `fechaNacimiento`, se aplica la regla; mientras no, se admiten las temporales, porque bloquearlas impediría registrar a los niños. La 006 no debe cambiar nada aquí: basta con que su puerto entregue el dato.

## R-06 · Archivos clínicos sin dependencias nuevas (RNF-PRI-04)

- **Carga**: Con `express.raw` (incluido en Express) solo en la ruta de carga. El cuerpo es el archivo; `tipo`, `descripcion` y `nombre` van en la query. Se evita `multer` (constitución VII).
- **Validación**: Además del Content-Type se verifica la **firma** del contenido (JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`, PDF `%PDF-`). Más de 10 MB responde 422; el 413 de Express se traduce a 422 en el enrutador.
- **Almacenamiento**: Los archivos van a `ARCHIVOS_CLINICOS_DIR` (por defecto `BACKEND/almacenamiento/archivos-clinicos`, en `.gitignore`), nunca a una carpeta pública, con nombre UUID y permisos `0600`. La ruta interna nunca sale por la API.
- **Descarga**: `GET /archivos-clinicos/:id` aplica las mismas reglas de acceso, con `Cache-Control: no-store` y `nosniff`.
- **Miniatura**: El frontend la obtiene de esta misma URL autenticada; no se generan miniaturas, porque requerirían una librería de imágenes.
- **RNF-REN-03**: La carga de 10 MB en 10 s depende de la red; el servidor no procesa la imagen.

## R-07 · CIE-10 opcional

- **Origen**: La guía de continuidad del equipo pide «diagnósticos CIE-10». La spec no tiene el campo.
- **Decisión**: Se agrega `codigo_cie10` **opcional** a EVOLUCION, con validación de formato (`K02.1`). El diagnóstico en texto sigue siendo obligatorio. Es una extensión aditiva que no cambia ninguna regla de la spec, y queda pendiente de confirmar con el PO.

## R-08 · Permisos: la historia solo crece

- **Restricción**: La prueba protegida de la spec 001 (`permisos.api.test.js`, HU-10) fija exactamente los permisos del rol Especialista: `historia-clinica.ver` y `.crear`.
- **Decisión**: Como nada de la historia se edita ni se elimina (RN-18), **toda escritura clínica exige `historia-clinica.crear`**, también estas tres, que agregan registros o anotaciones:
  - Actualizar la anamnesis: agrega una versión a ANAMNESIS_REGISTRO.
  - Cambiar el estado del plan.
  - Marcar el avance del plan.
- **Sin cambios**: No se cambian los permisos de los roles. `historia-clinica.editar`, `.cambiar_estado` y `.eliminar` quedan sin uso en la API.

## R-09 · Consentimiento informado (RN-19)

- **Columna nueva**: `TRATAMIENTO.requiere_consentimiento` (TINYINT DEFAULT 0) es aditiva y no cambia la API de la 007. En la semilla se marcan el tratamiento de conducto (4) y el diseño de sonrisa (5). Exponerla en la API de tratamientos queda pendiente para la dueña de la 007.
- **Qué se revisa**: Antes de guardar una evolución, los tratamientos de la cita (CITA_TRATAMIENTO) más los `tratamientos` del cuerpo. Si alguno requiere consentimiento y no hay uno en la historia para ese tratamiento: 409 `CONSENTIMIENTO_REQUERIDO`.
- **Documento firmado**: Es un ARCHIVO_CLINICO de la misma historia. `archivo_url` de la spec se entrega como `archivoUrl = /api/v1/archivos-clinicos/:id`.

## R-10 · Semilla compatible con las pruebas existentes

- **Alergias**: La historia de **Andrés (paciente 1) no tiene alergias**, porque la prueba de la 008 (`portal-citas`, HU-66) espera `alertas: []` en sus citas. La demo de alergias es Carolina (paciente 2).
- **Planes y consentimientos**: No se siembran, porque la prueba de la 007 (HU-54 esc. 2) borra todos los TRATAMIENTO con SQL directo y una FK los bloquearía. Se crean en Postman y en Jest.
- **Por la API**: La 007 no deja eliminar un tratamiento usado en planes o consentimientos: se registran los verificadores `planes_tratamiento` y `consentimientos` (RN-13).
- **Usuarios**: No se crean usuarios nuevos (spec 004, R-06).

## R-11 · Puertos e integración

- **`alertas`**: `dePaciente(idPaciente)` devuelve las alergias de la historia como `[{ tipo: 'ALERGIA', descripcion }]` (RNF-SAF-01). Salen en el detalle de la cita de la 008 sin cambios en ella.
- **Spec 004**: Se registra `historias_clinicas` en `especialistaService.usos` (HU-30 esc. 2).
- **Spec 010**: El plan ACEPTADO expone su `total`, que sirve de referencia para el cobro y el plan de pago (HU-76 esc. 2). La 010 no necesita cambios.
