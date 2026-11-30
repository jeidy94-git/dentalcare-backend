# Research: Tablero de indicadores

**Spec**: [spec.md](spec.md) · **Fecha**: 2026-11-30 · Decisiones R-01 a R-07, aprobadas por el PO el 2026-11-30.

> **Regla de inmutabilidad**: No se modifica ningún archivo de las specs 001 a 011, ni `schema.sql`, `seed.sql` o `CAMBIOS.md`. Solo hay inserciones en `routes/index.js`, `scripts/generar-postman.js` y `postman/`. La 012 es de **solo lectura**: no crea tablas.

## R-01 · Acceso sin tocar la semilla

`tablero.ver` solo lo tiene el ADMINISTRADOR, y darlo a la recepción exigiría tocar `seed.sql`. El acceso se valida en el servicio:

| Indicador | Acceso | Por qué |
|---|---|---|
| HU-91, HU-92 y HU-93 | `tablero.ver` **o** `cobros.ver` | La spec nombra a la Recepcionista, que ya ve todos los cobros y sus totales en `/cobros`: no gana acceso a datos nuevos |
| HU-94 | `tratamientos.ver` (spec 007) | Reutiliza `GET /tratamientos?estado=activo` (`meta.total`), como indica la spec |
| HU-95 | `tablero.ver` + `insumos.ver` | Solo para el Administrador |
| HU-96 | `tablero.ver` | Solo para el Administrador |

## R-02 · Fuente de HU-91

Se cuentan los **cobros no anulados del día que tienen cita**: Σ `COBRO_DETALLE.cantidad` agrupada por `CITA.id_especialista`. Es lo que dice el esc. 1 («Dado cobros del día») y la regla del contrato `integracion-006-009-012.md` §4.
- Los cobros sin cita no tienen especialista y no cuentan.
- Se muestran **todos los especialistas activos**, con 0 si no tienen cobros (esc. 2).
- `esMayor` marca al especialista o especialistas con el máximo, solo si es mayor que 0.

## R-03 · Ganancias y pagos totales (HU-96)

No hay costos en el sistema. Por eso:
- **Ganancias** = facturado neto del mes: Σ `COBRO.total` de cobros no anulados, por `COBRO.fecha`.
- **Pagos totales** = recaudado del mes: Σ `PAGO.valor` de cobros no anulados, por `PAGO.fecha`. Incluye contado, cuotas iniciales y abonos.
- **Pagos por especialista**: El recaudado por `COBRO.id_cita → CITA.id_especialista`. Los pagos de cobros sin cita se agrupan como «Sin especialista (cobros sin cita)».

## R-04 · Ingreso del top 5 (HU-92)

El descuento se aplica al cobro completo, no a cada tratamiento. Por eso el top informa el **ingreso bruto**: Σ `COBRO_DETALLE.subtotal`, antes del descuento.
- **Orden**: Por cantidad, después por ingreso y después por nombre.
- **Límite**: 5 por defecto; con `?limite` se acepta de 1 a 20.

## R-05 · Alerta de insumos (FR-005)

«Menos de 5 unidades o su mínimo configurado»: un insumo ACTIVO está en alerta si su existencia es menor que **GREATEST(5, stock_minimo)**.
- Se ordena del más crítico al menos, es decir, por lo que le falta para llegar a su umbral.
- La 011 ya ofrecía `bajoMinimo()`, pero usa solo el mínimo configurado. Para no modificar la 011, la 012 tiene su propia consulta (`indicadorModel.insumosEnAlerta`).
- Los más consumidos salen de `insumoService.masConsumidos` (011). Por defecto, los últimos 7 días de Bogotá.

## R-06 · Recálculo y periodos sin datos (RN-24, FR-003, FR-007)

- **Recálculo**: Todo se calcula en cada consulta, sin caché, así que un cobro, un abono o una anulación se reflejan en la siguiente petición. Lo verifica una prueba.
- **Exclusiones**: Siempre se excluyen los cobros `ANULADO`. En HU-91 también se excluyen las citas `CANCELADA`.
- **Sin datos**: Se responde 200 con `sinDatos: true`, `mensaje: "Sin datos para el periodo"` y totales en 0 (caso límite).
- **Series completas**: Los tres métodos de pago aparecen siempre, aunque estén en 0, para que los gráficos tengan series completas.

## R-07 · Compatibilidad con las otras specs

- **Nombres de los especialistas**: Salen del puerto `especialistas` (`listarActivos`, `obtener`), no de un JOIN a ESPECIALISTA. Siguen funcionando cuando la 004 (PR #4) reemplace esa tabla.
- **Índices**: Ya existían los de COBRO por `(estado, fecha)` y `fecha`, y el de PAGO por `fecha` (010). No hace falta tocar `schema.sql` (SC-001).
- **Código legacy**: `legacy/services/tablero.js` (v2) consulta tablas que ya no existen. Se deja intacto: retirarlo sería modificar un archivo existente.
