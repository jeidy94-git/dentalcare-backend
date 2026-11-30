# Research: Pacientes

**Spec**: [spec.md](spec.md) · **Fecha**: 2026-11-29 (rev. 2: regla de inmutabilidad) · Decisiones R-01 a R-12.

> **Regla de inmutabilidad (2026-11-29)**: Ningún archivo de las specs 001, 002, 003, 007, 008 y 010 se modifica: controllers, services, models, routes, tests, `integraciones/` y `utils/`. La 006 solo **llama** a sus funciones públicas.
> Los únicos archivos compartidos que se tocan son `BACKEND/src/routes/index.js` (+1 línea) y `schema.sql` (sección nueva al final). Las tablas existentes no se alteran.

## R-01 · Rama base

**Decisión (2026-11-29)**: `feature/006-pacientes` se crea **limpia desde `develop`**, pero **después** de fusionar en `develop` los PR de la 003 (#3), la 007, la 008 y la 010, en ese orden. Hasta entonces solo se trabaja en `specs/006-pacientes/`.
**Por qué**: `develop` todavía no tiene PACIENTE, CITA, COBRO ni los servicios de la 003, la 008 y la 010, de los que depende la 006. Ver la sección «Bloqueo» de [plan.md](plan.md).

## R-02 · Dónde vive la identidad del paciente

**Decisión**: Se conserva el modelo actual: **todo paciente es un USUARIO con rol PACIENTE más su fila en PACIENTE**. Los datos que la 006 agrega van en dos **tablas satélite** nuevas, uno a uno con PACIENTE:
- **PACIENTE_FICHA**: Datos demográficos y de emergencia.
- **PACIENTE_ACUDIENTE**: Acudiente del menor.

**Por qué**: `cita.model`, `cobro.model` e `integracion.model` unen `PACIENTE → USUARIO` con `JOIN` y no se pueden tocar. Por eso `PACIENTE.id_usuario` sigue siendo obligatorio, y el nombre, el documento, el correo y el celular siguen saliendo de USUARIO.
**Descartado**:
- PACIENTE como fuente, con `id_usuario` opcional: exige cambiar esos tres modelos.
- Columnas nuevas en PACIENTE con `ALTER TABLE`: toca la definición de la 003; las tablas satélite dejan PACIENTE intacta.

## R-03 · Limitaciones heredadas de USUARIO (desviaciones de la spec)

Como la identidad vive en USUARIO, que es de la 002 y no se modifica, la 006 hereda sus restricciones:

| Spec 006 | USUARIO (no se modifica) | Efecto |
|---|---|---|
| `correo` «único si existe» (opcional) | `NOT NULL UNIQUE` | Todo paciente necesita su **propio** correo |
| `celular` sin restricción de unicidad | `UNIQUE`, 10–12 dígitos | Dos pacientes no pueden compartir celular |
| `tipo_documento` incluye `RC` | `ENUM('CC','CE','TI','PAS')` | No se registran pacientes con registro civil |
| `nombre` ≤30 | `VARCHAR(20)` | Nombre de 20 caracteres como máximo |

**Consecuencia**: No se puede registrar a un menor que no tenga correo ni celular propios, o que solo tenga registro civil.
**Decisión**: Se responde 422 o 409 con un mensaje claro. **No** se inventan correos ni celulares de relleno, porque serían datos falsos en la base y romperían la recuperación de contraseña y los recordatorios.
**Solución de fondo (fuera de esta spec)**: Que la dueña de la 002 relaje esas restricciones de USUARIO en un cambio coordinado. La 006 no tendría que cambiar.

## R-04 · Registro de un paciente por la recepción (HU-42)

Todo ocurre en una transacción, reutilizando funciones existentes **sin modificarlas**:
1. `usuarioService.validarDatosPersonales`, `normalizar` y `verificarDuplicados` (002).
2. `rolModel.idPorNombre('PACIENTE')` (001).
3. `usuarioModel.crear(datos, tx)` (002). La contraseña es el hash bcrypt de un valor aleatorio de 32 bytes que nadie conoce.
4. `pacienteModel.crearFichaMinima(idUsuario, tx)` (003).
5. INSERT en PACIENTE_FICHA y, si es menor, en PACIENTE_ACUDIENTE (006).

Es la misma secuencia que usa `auth.service.registrarPaciente` (003). Para entrar al portal, el paciente usa «Olvidé mi contraseña» (003) con su correo.

## R-05 · Registro en línea de un paciente que la recepción ya creó (aprobado por el PO)

**Regla aprobada**: La cuenta se vincula solo si coinciden el documento y el correo. Si el documento existe con otro correo, se responde 409 para que la persona pase por la recepción.
**Cómo se cumple sin tocar la 003**: Con R-04, el paciente creado por la recepción **ya tiene** USUARIO.
- Si intenta registrarse, `verificarDuplicados` de la 003 responde 409 `DUPLICADO` tal como hoy.
- Con el mismo correo, «Olvidé mi contraseña» le envía el enlace para activar su cuenta. Eso equivale a vincularla cuando coinciden documento y correo.
- Si el correo es otro, el enlace no llega y debe ir a la recepción.

No hace falta código nuevo.

## R-06 · Menores y acudiente

- La edad se calcula con la fecha de hoy en Bogotá (`utils/fechas`, que solo se lee). Menor = menos de 18 años cumplidos.
- Para menores son obligatorios: `acudiente.nombre` (≤80), `acudiente.tipoDocumento` (CC, CE o PAS), `acudiente.numeroDocumento` (≤13) y `acudiente.parentesco` (≤30). `acudiente.celular` es opcional.
- Si el paciente cumple 18 años, el acudiente se conserva como histórico y deja de exigirse.

## R-07 · Ficha incompleta de los pacientes registrados en línea

El registro en línea (003) no crea la fila de PACIENTE_FICHA. Se resuelve así:
- La API responde `fichaCompleta: false` y la recepción la completa con `PUT /pacientes/:id`.
- `PUT /pacientes/:id` hace *upsert* de PACIENTE_FICHA.

## R-08 · Qué edita el paciente (aprobado por el PO)

`PUT /pacientes/me` permite:
- En USUARIO: `celular`, `direccion` y `ciudad`, con `usuarioModel.actualizar` de la 002, que se llama y no se modifica.
- En PACIENTE_FICHA: `eps`, `contactoEmergencia` y `telefonoEmergencia`.

El correo y el documento son de **solo lectura**. El correo es el usuario de acceso de la 003. Cualquier otro campo enviado responde 422 con `details[campo]`.

## R-09 · Inactivar un paciente con citas pendientes (HU-47 esc. 2)

- **Sin `confirmar`**: 409 `PACIENTE_CON_CITAS_PENDIENTES`, con la lista de citas (`citaService.dePaciente(id, { soloFuturas: true })`).
- **Con `confirmar: true`**: Cancela cada cita con `citaService.cambiarEstado(id, { estado: 'CANCELADA', motivo: 'Paciente inactivado' }, actor)` y luego actualiza `PACIENTE.estado`.
  - `PACIENTE.estado` se escribe desde el modelo nuevo `paciente-gestion.model.js`. La tabla y el archivo de la 003 no se tocan.
  - Las citas no se cancelan de forma atómica, pero repetir la operación no causa problemas.
- La cuenta (`USUARIO.estado`) **no** se inactiva: el paciente sigue viendo su historial y sus pagos. La 008 y la 010 ya impiden crearle citas y cobros por el puerto (FR-010).

## R-10 · Eliminación (HU-48, RN-11)

- Registro de verificadores nuevo `usosPaciente` (con `crearRegistro` de `utils/registro-verificadores`, que solo se usa).
- La 006 registra `citas` y `cobros`. La 009 registrará `historia_clinica`.
- **Con usos**: 409 `PACIENTE_CON_REGISTROS`, con `details.usos` y `details.sugerencia: 'INACTIVAR'`.
- **Sin usos**: En una transacción borra las tablas satélite (CASCADE), PACIENTE y el USUARIO con rol PACIENTE. Queda registro en la bitácora con `auditoria.service` (003), que solo se llama.

## R-11 · Búsqueda (HU-44)

- `q` busca en `CONCAT(u.nombre, ' ', u.apellido)`, `u.numero_documento` y `u.celular`. Si `q` tiene dígitos, también busca sus dígitos solos («1.036.555» → `%1036555%`).
- `estado` filtra por `PACIENTE.estado`. Orden `apellido, nombre`, con el índice que ya tiene USUARIO. Paginación con `meta { page, limit, total }`.

## R-12 · Detalle (HU-45), datos clínicos (FR-007) y anamnesis

- El detalle agrega:
  - `alertas`: puerto `alertas`, que devuelve `[]` hasta la 009.
  - `proximasCitas`: `citaService.dePaciente`.
  - `saldoPendiente`: `cobroService.dePaciente`.
- La 006 no expone datos clínicos.
- **Anamnesis**: La guía de continuidad la menciona para la 006, pero la spec la asigna a la **009** (HU-71: antecedentes, alergias, medicamentos y hábitos en HISTORIA_CLINICA). La 006 no la implementa, para no duplicar la tabla.
- **Puerto `pacientes`**: La implementación por defecto (`integraciones/pacientes.js`) ya funciona, porque la identidad sigue en USUARIO. La 006 **no** llama a `configurar` ni toca `integraciones/`.
