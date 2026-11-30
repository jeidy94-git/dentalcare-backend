# Research: Insumos

**Spec**: [spec.md](spec.md) · **Fecha**: 2026-11-30 · Decisiones R-01 a R-07, aprobadas por el PO el 2026-11-30.

> **Regla de inmutabilidad**: Ningún archivo de las specs 001 a 010 se modifica. Los archivos compartidos (`schema.sql`, `routes/index.js`, `CAMBIOS.md`, `scripts/generar-postman.js` y `postman/`) solo reciben inserciones. `seed.sql` no cambia.

## R-01 · Alcance (TBD-05)

**Decisión**: El PO **confirma** que el módulo de insumos entra en el alcance. TBD-05 queda resuelto.

## R-02 · Acceso del especialista sin permisos sembrados

**Problema**: HU-90 dice que el especialista registra consumos, pero el rol ESPECIALISTA no tiene permisos `insumos.*`. Además, la prueba de la 001 `permisos.api.test.js` («módulos del rol 3 = citas, historia-clinica, horarios») impide sembrárselos.
**Decisión**: El especialista actúa **por identidad** (puerto `especialistas` de la 008), como el paciente con el PDF de la 010:
- **Catálogo**: Consulta solo los insumos ACTIVOS. Para él, un insumo inactivo no existe (404).
- **Consumos**: Los registra solo sobre una cita **propia y REALIZADA**, que para él es obligatoria.
- **Lo demás**: No registra entradas ni ajustes, y no ve el historial (403).

El personal usa los permisos: ver (`insumos.ver`), crear (`insumos.crear`), editar el catálogo y registrar cualquier movimiento (`insumos.editar`) y cambiar el estado (`insumos.cambiar_estado`). `insumos.eliminar` queda sin uso, porque no hay `DELETE` (R-06).

## R-03 · Cita del consumo

**Decisión**: Solo se asocian citas **REALIZADAS** (HU-90 esc. 2). Si la cita no está realizada: 409 `CITA_NO_REALIZADA`.
**Por qué**: La FK `MOVIMIENTO_INSUMO.id_cita` no tiene ON DELETE. La 008 solo elimina citas CANCELADAS (y una REALIZADA responde 409 `CITA_NO_ELIMINABLE`), así que la FK nunca choca con el borrado de citas. Esto está verificado con una prueba.
**Detalle**: El personal puede registrar consumos sin cita, por ejemplo para material de uso general.

## R-04 · Signo del movimiento y ajuste por inventario físico

- `cantidad` es siempre mayor que 0, como en el modelo de la spec.
- La columna adicional `variacion` lleva el signo: + entrada, − consumo y ± ajuste.
- `existencia_resultante` deja la existencia después de cada movimiento.
- **SC-001**: existencia = SUM(variacion). Lo verifica una prueba.
- **Ajuste**: Se envía `{ tipo: 'AJUSTE', existenciaFisica, observacion }` (caso límite). El sistema calcula la diferencia y exige una observación (5–200 caracteres). Si no hay diferencia, responde 409 `AJUSTE_SIN_DIFERENCIA`.

## R-05 · Concurrencia y decimales (RN-23)

- Cada movimiento ocurre en una transacción que bloquea el insumo (`SELECT … FOR UPDATE`).
- Dos consumos simultáneos que juntos superan la existencia dan uno 201 y otro 409 `EXISTENCIA_INSUFICIENTE`. Lo verifica una prueba.
- La base lo respalda con `CHECK (existencia >= 0)`.
- Los cálculos se hacen en centésimas enteras, porque las cantidades admiten 2 decimales (ml, g). Así 0,1 + 0,2 = 0,3.

## R-06 · Catálogo: desactivar, no eliminar

- FR-001 pide «registrar, editar y desactivar»: no hay `DELETE`. El historial de movimientos se conserva.
- Un insumo **INACTIVO no admite movimientos** (409 `INSUMO_INACTIVO`), ni siquiera ajustes: primero se reactiva (decisión del PO).
- La existencia **no se edita** con `PUT`: solo cambia con movimientos (SC-001). Si se envía, responde 422.
- **Nombre único**: Sin distinguir mayúsculas ni tildes, por la collation `utf8mb4_general_ci`. Responde 409 `DUPLICADO`.
- **Unidad**: Texto libre de 1 a 20 caracteres, en minúsculas («unidad», «caja», «ml»…).
- **Stock mínimo**: 5 por defecto, como dice la spec.
- **Sin bloqueo optimista** (`updatedAt`): Solo el administrador edita el catálogo (decisión del PO).

## R-07 · Para la spec 012 (HU-95 · RF-DES-05)

`insumoService` ofrece:
- **`masConsumidos({ desde, hasta, limite })`**: Por defecto, los últimos 7 días de Bogotá (hoy incluido) y 5 resultados. Ordena por cantidad consumida.
- **`bajoMinimo()`**: Insumos ACTIVOS con existencia por debajo de su mínimo, del más crítico al menos.
