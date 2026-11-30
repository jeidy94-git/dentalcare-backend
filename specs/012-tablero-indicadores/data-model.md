# Modelo de datos: Tablero de indicadores

La 012 **no crea ni altera tablas**. Lee, con consultas agregadas de solo lectura (`models/indicador.model.js`), tablas de otras specs:

| Tabla (dueña) | Para qué |
|---|---|
| COBRO, COBRO_DETALLE, PAGO (010) | Facturado, recaudado, top de tratamientos, por método y por especialista |
| CITA (008) | `id_especialista` del cobro; se excluyen las citas canceladas (HU-91) |
| TRATAMIENTO (007) | Nombre del tratamiento en el top |
| INSUMO (011) | Alerta de baja existencia |
| MOVIMIENTO_INSUMO (011) | Más consumidos, vía `insumoService.masConsumidos` |
| ESPECIALISTA (004) | **No se lee directamente**: los nombres salen del puerto `especialistas` |

## Reglas de agregación

| Indicador | Fórmula | Fecha que manda |
|---|---|---|
| Tratamientos por especialista (HU-91) | Σ `COBRO_DETALLE.cantidad`, cobros ≠ ANULADO con cita ≠ CANCELADA, por `CITA.id_especialista` | `COBRO.fecha` |
| Top de tratamientos (HU-92) | Σ cantidad e Σ subtotal (bruto) por tratamiento, cobros ≠ ANULADO | `COBRO.fecha` |
| Ingresos del día y pagos totales (HU-93, HU-96) | Σ `PAGO.valor` por método, cobros ≠ ANULADO | `PAGO.fecha` |
| Ganancias (HU-96) | Σ `COBRO.total`, cobros ≠ ANULADO | `COBRO.fecha` |
| Pagos por especialista (HU-96) | Σ `PAGO.valor` por `CITA.id_especialista` (NULL = sin cita) | `PAGO.fecha` |
| Insumos en alerta (HU-95) | ACTIVOS con `existencia < GREATEST(5, stock_minimo)` | — |

Los rangos son fechas de Bogotá con ambos extremos incluidos: `fecha >= 'desde 00:00:00' AND fecha < hasta + 1 día`.
