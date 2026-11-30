# Investigación (Phase 0): Horarios, novedades y asistencia

**Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md) · **Fecha**: 2026-11-29

## R-01 · Base y tablas existentes

- **Rama**: `feature/005-horarios-novedades` sale de `feature/004-especialistas`, que a su vez sale de `feature/010-cobros`, donde están CITA, los puertos y las tablas mínimas.
- **HORARIO y NOVEDAD**: Las creó la 008 con los nombres de esta spec; se conservan sus columnas y estados en MAYÚSCULAS (contrato 008 §1).
- **Tabla nueva**: Solo ASISTENCIA.

## R-02 · La novedad PENDIENTE también cambia la agenda (confirma y ajusta el supuesto de la 008)

- **Supuesto de la 008**: Solo una novedad VIGENTE reemplaza el horario semanal.
- **Lo que pide la spec 005**: HU-34 esc. 1 dice «la novedad queda **pendiente** y la agenda de ese día usa ese horario», y FR-007 lo exige al registrarla.
- **Decisión**: Una novedad **PENDIENTE o VIGENTE** («activa») reemplaza el horario de su fecha por `[horaEntrada, horaSalida]`. CANCELADA y TERMINADA no aplican.
- **Cómo**: Solo cambia la implementación del puerto `agenda.franjasDelDia` (`horario.service`), como previó el contrato. Las pruebas de la 008 no cambian: la semilla y sus pruebas usan novedades VIGENTES.

## R-03 · Una sola novedad activa por especialista y fecha

- **Problema**: Con dos novedades activas el mismo día, la agenda sería ambigua.
- **Decisión**: Al registrar o editar, una segunda novedad activa para la misma fecha responde 409 `NOVEDAD_DUPLICADA` con el id de la existente, para editarla.
- **Concurrencia**: El control corre en una transacción con `FOR UPDATE` sobre la fila de ESPECIALISTA, el mismo bloqueo que usan los horarios y la agenda de la 008.

## R-04 · Asistencia: retraso, unicidad e inasistencias

- **Hora**: La del servidor en Bogotá (constitución IV); si el cuerpo trae una hora, se ignora.
- **Unicidad**: Un registro por especialista y día (UNIQUE). Llegada repetida: 409; salida sin llegada o repetida: 409.
- **Retraso (FR-015)**:
  - Se compara con el inicio de la **primera franja del día** según el puerto `agenda`, que incluye la novedad activa.
  - Si llega 15 minutos o más tarde, se guarda `minutos_retraso`; si no, se guarda 0.
  - Sin horario ese día no hay retraso.
- **Inasistencias (FR-016)**:
  - Cuenta cada día **ya transcurrido** (hoy no cuenta) del periodo que tenga horario, sea por franjas activas de ese día de la semana o por una novedad no cancelada.
  - No cuenta festivos (RN-28, `festivos.service`) ni días que ya tengan registro de llegada.
  - El periodo es de máximo 92 días (un trimestre), para acotar el cálculo; por defecto, el mes en curso.
- **Resumen**: `GET /asistencias` devuelve `data = { desde, hasta, registros, resumen }`. Los `registros` van paginados (`meta`); el `resumen` cubre todo el periodo.

## R-05 · Alcance por identidad y permisos

- **Catálogo**: Ya tiene `horarios.*` para horarios y novedades; también se usa para asistencia. No se agregan permisos, solo asignaciones.
- **Rol Especialista**: Tiene `horarios.ver` y `horarios.crear` desde la transición de la 001. La usa para:
  - Ver solo sus franjas y novedades, con filtro forzado (RNF-PRI-03, FR-009). Detalle de otro: 403.
  - Registrar su propia asistencia (HU-41 nombra al Especialista como actor). La de otro: 403.
  - No puede crear ni modificar horarios ni novedades (HU-32 y HU-34 son del Administrador): 403.
- **Recepcionista**: Recibe `horarios.editar` y `horarios.cambiar_estado` (HU-33: «Administrador o Recepcionista … ajustarlos»).
- **`/especialistas/me/novedades`**: Se monta en un enrutador adicional en `/especialistas`; no choca con `/:id` de la 004 (distinto número de segmentos).

## R-06 · RN-08: qué citas «quedan por fuera»

- **Cuándo se revisa**: Al editar o inactivar una franja ACTIVA.
- **Qué se revisa**: Las citas PENDIENTES futuras de ese especialista en ese día de la semana (`citaService.pendientesFuturasDeEspecialista`, contrato 008 §3) que hoy caben en la franja.
- **Cuándo bloquea**: Si alguna no cabe en ninguna franja del día después del cambio (las otras franjas activas, más la franja editada si sigue en ese día): 409 `CITAS_AFECTADAS` con la lista.
- **Excepción**: Las citas en fechas con novedad activa no dependen del horario semanal y no bloquean.
- **DELETE**: Es una inactivación lógica, como sugiere la spec. Además existe `PATCH /horarios/:id/estado` para activar e inactivar (constitución II).

## R-07 · Transiciones de estado de la novedad (RN-09, HU-40)

| Desde | Hacia |
|---|---|
| PENDIENTE | VIGENTE, CANCELADA, TERMINADA |
| VIGENTE | TERMINADA, CANCELADA |
| CANCELADA, TERMINADA | — (solo «ver») |

- **Por qué VIGENTE puede avanzar**: RN-09 dice que «solo se cambia el estado de novedades pendientes», pero HU-40 esc. 2 prohíbe solo volver «a uno anterior». Si VIGENTE no pudiera pasar a TERMINADA, una novedad vigente nunca se cerraría. Se permite avanzar y nunca retroceder.
- **Edición y eliminación**: Se editan las PENDIENTE y VIGENTE (FR-012) y se eliminan solo las PENDIENTE (FR-013). A una vigente se le sugiere cancelarla (HU-39 esc. 2).
