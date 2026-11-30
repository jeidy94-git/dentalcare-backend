# Código v2 de referencia (no se ejecuta)

Servicios y clases de entidad de la versión anterior (BD v2). Se conservan **solo como referencia** de reglas y consultas para las specs que aún no se implementan. La aplicación no los carga: viven fuera de `src/` y sus `require` relativos ya no resuelven.

Cada spec reescribe su parte en `src/` con las capas `routes → controllers → services → models` y, al terminar, **borra de aquí** los archivos que reemplazó.

| Archivo(s) | Lo reescribe la spec |
|---|---|
| `services/especialista.js`, `models/Especialista.js` | 004-especialistas |
| `services/horario.js`, `services/novedadOperativa.js`, `models/Horario.js`, `models/NovedadOperativa.js` | 005-horarios-novedades |
| `services/paciente.js`, `models/Paciente.js` | 006-pacientes |
| `services/historiaClinica.js`, `services/consulta.js`, `services/odontograma.js` y sus modelos (`HistoriaClinica`, `Consulta`, `ConsultaServicio`, `Odontograma`, `Diente`) | 009-historia-clinica |
| `services/tablero.js` | 012-tablero-indicadores (ojo: consulta VENTA, PAGO_VENTA y METODO_PAGO, que ya no existen desde la 010; ver la nota abajo) |

## Ya reescritos (eliminados de aquí)

| Spec | Archivos |
|---|---|
| 001 | `services/rol.js`, `services/permiso.js`, `models/Rol.js`, `models/Permiso.js`, `models/RolPermiso.js` |
| 002 | `services/usuario.js`, `services/personal.js`, `models/Usuario.js`, `models/Personal.js` (la tabla PERSONAL desaparece) |
| 003 | `services/acceso.js`, `services/logAuditoria.js`, `models/PasswordReset.js` (ahora TOKEN_RECUPERACION), `models/LogAuditoria.js` |
| 007 | `services/servicio.js`, `models/Servicio.js` (la tabla SERVICIO pasa a ser TRATAMIENTO) |
| 008 | `services/cita.js`, `models/Cita.js` (CITA se rediseña: fecha + hora_inicio/hora_fin, varios tratamientos en CITA_TRATAMIENTO) |
| 010 | `services/venta.js`, `services/metodoPago.js`, `models/Venta.js`, `models/PagoVenta.js`, `models/MetodoPago.js` (VENTA → COBRO + COBRO_DETALLE; PAGO_VENTA → PAGO + PAGO_CUOTA; METODO_PAGO → columna `metodo` con CHECK; nuevas PLAN_PAGO y CUOTA) |

Además, en la v2 los datos personales del personal estaban en PERSONAL y en el código usaban `email`/`password_hash`. Desde la spec 002 viven en USUARIO como `correo`/`contrasena_hash`.

**Pendiente para la spec 009**: la v2 impedía eliminar una cita con consulta registrada (`CITA_CON_CONSULTA`). La 008 ya bloquea las citas REALIZADAS o cobradas; si la 009 registra consultas en citas canceladas, debe agregar esa verificación (ver `specs/008-citas/contracts/integracion-004-005-006.md`).

**Para la spec 012**: `services/tablero.js` suma ingresos desde VENTA y PAGO_VENTA. Con la 010 esas tablas se reemplazaron por COBRO y PAGO, y los cobros ANULADOS no suman (RN-22). Las consultas equivalentes están en `specs/010-cobros-pagos/contracts/integracion-006-009-012.md` §4.
