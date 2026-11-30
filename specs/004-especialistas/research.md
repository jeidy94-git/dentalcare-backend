# Investigación (Phase 0): Especialistas

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-29

Decisiones técnicas que resuelven lo que la spec deja abierto. Cada una cita la evidencia del repositorio.

## R-01 · Datos personales en USUARIO, profesionales en ESPECIALISTA

- **Decisión**: ESPECIALISTA guarda solo `tipo`, `especialidad`, `registro_profesional`, `fecha_nacimiento`, `fecha_contrato` y `color_agenda`. Nombre, apellido, documento, celular, correo, dirección y ciudad están en USUARIO.
- **Por qué**: Lo decidió el PO en la spec 002 («PERSONAL se retira; PACIENTE y ESPECIALISTA guardan solo sus datos propios», CAMBIOS.md 2026-11-28). Duplicarlos rompería la unicidad de RN-04 y RN-07, que ya garantiza USUARIO con UNIQUE.
- **Consecuencia**: El modelo lógico de la spec lista esos atributos en *Especialista*. La API los entrega igual: el modelo une USUARIO.

## R-02 · Validaciones reutilizadas de la spec 002

- **Decisión**: Los datos personales se validan con `usuarioService.validarDatosPersonales`, se normalizan con `usuarioService.normalizar` y la unicidad se verifica con `usuarioService.verificarDuplicados`. Son públicas precisamente para esto (lo hace también `auth.service` de la 003).
- **Longitudes**: Mandan las de USUARIO (nombre ≤ 20, apellido ≤ 40, documento 5–13, celular 10–12 dígitos). La spec 004 sugiere 50 y 14, pero la columna real no los admite.
- **Dirección y ciudad**: Son obligatorias porque USUARIO las exige (NOT NULL). La spec 004 no las menciona; se piden igual que en HU-11.
- **Tipo de documento**: Solo CC o CE (HU-24), aunque USUARIO admite también TI y PAS.

## R-03 · Registro y edición en una transacción

- **Registro**: En una sola transacción se inserta USUARIO (rol ESPECIALISTA, buscado por nombre, debe estar activo) y ESPECIALISTA. Si falla la segunda, no queda una cuenta huérfana.
- **Edición**: Bloqueo optimista sobre `ESPECIALISTA.updated_at`, como en las demás specs. En la misma transacción se actualiza USUARIO con su propia versión, leída dentro de la transacción. No se cambia la contraseña: eso es de la spec 003.
- **Inactivos**: Un especialista inactivo no se edita (409 `ESPECIALISTA_INACTIVO`), igual que un usuario inactivo en la 002 (RN-05). Así se limitan sus acciones (FR-003).

## R-04 · Estado sincronizado con el usuario y RN-07

- **Inactivar**: Inactiva también el usuario (HU-29 esc. 1: «su usuario se inactiva»). `autenticar` lo deja sin acceso en la siguiente petición y la agenda lo excluye, porque el puerto `especialistas` devuelve `estado`.
- **Citas pendientes**: Con citas PENDIENTES futuras responde 409 `CITAS_POR_REASIGNAR` con la lista de citas. Usa `citaService.pendientesFuturasDeEspecialista` (contrato 008 §3).
- **Concurrencia**: La fila de ESPECIALISTA se bloquea con `FOR UPDATE` durante el cambio, el mismo bloqueo que toma la 008 al agendar. Así una cita nueva no se cuela mientras se inactiva.
- **Activar**: Reactiva también el usuario; exige que el rol Especialista esté activo.

## R-05 · Eliminación

- **Condiciones**: Solo especialistas INACTIVOS y sin ninguna cita, en cualquier estado. La FK `CITA.id_especialista` no tiene ON DELETE y RN-07 conserva el historial.
- **Anotaciones clínicas y asistencias**: Se consultan en un registro de verificadores `especialistaService.usos`. La 009 registra `historias_clinicas` y la 005 `asistencias`, con la misma fábrica `utils/registro-verificadores` que usa la 007. Si hay alguno: 409 `ESPECIALISTA_EN_USO`.
- **Qué se borra**: En una transacción se borran las NOVEDAD y HORARIO del especialista (configuración, sin historia), la fila de ESPECIALISTA y su USUARIO.
- **Desde /usuarios**: El especialista registra en `pendientes` (spec 002) el verificador `especialista`. Si se intenta borrar ese usuario desde `/usuarios`, responde 409 `USUARIO_CON_PENDIENTES` en lugar del 500 de la FK.

## R-06 · Semilla sin usuarios nuevos

- **Decisión**: Solo se completan los datos profesionales de Roberto (especialista 1). No se crean especialistas adicionales.
- **Por qué**: El reporte de la spec 002 (HU-19) cuenta exactamente 6 usuarios en sus pruebas. Además, las pruebas de la 002 eliminan a Sofía (usuario 4): una fila de ESPECIALISTA la bloquearía por la FK.
- **Excepción**: Es una excepción documentada al «mínimo 5 registros por recurso» (constitución VI). Las pruebas crean los especialistas que necesitan.

## R-07 · Columnas nuevas opcionales y puerto de la 008

- **Columnas**: Las columnas nuevas de ESPECIALISTA admiten NULL o tienen DEFAULT (`tipo` = ODONTOLOGO). Las pruebas de la 008 insertan `ESPECIALISTA (id_usuario, estado)` a mano. La obligatoriedad (p. ej. registro profesional del odontólogo) la aplica el servicio.
- **Puerto**: El servicio reemplaza el puerto `especialistas` con `configurar(...)`. Devuelve exactamente la forma del contrato y el mismo `estado` que la implementación por defecto, para no cambiar el comportamiento de la 008.

## R-08 · Rutas y alcance

- **Montaje**: `especialista.routes` se monta en `/especialistas` después de `especialista-citas.routes` de la 008. No redefine `/me/citas` ni `/:id/disponibilidad`, y declara `GET /me` antes de `GET /:id` (contrato 008 §4).
- **Permisos**: Se usan los del catálogo, `especialistas.ver|crear|editar|cambiar_estado|eliminar`. Hoy solo los tiene el Administrador: el Recepcionista recibe 403.
- **`GET /me`**: Solo exige autenticación, como `/me/citas`, y aplica el alcance por identidad (RNF-PRI-03). Un usuario sin ficha de especialista recibe 403.
