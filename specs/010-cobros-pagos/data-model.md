# Modelo de datos: Cobros y planes de pago

MySQL 8 (InnoDB, `utf8mb4`). Las tablas reemplazan a VENTA, PAGO_VENTA y METODO_PAGO de la v2 (ver `CAMBIOS.md`). Los enumerados se guardan en MAYÚSCULAS con `CHECK`. El dinero es `DECIMAL(12,2)` en COP.

## Diagrama

```
PACIENTE 1──* COBRO *──0..1 CITA            USUARIO 1──* COBRO (registrado_por, anulado_por)
              │ 1                            TRATAMIENTO 1──* COBRO_DETALLE
              ├──* COBRO_DETALLE
              ├──* PAGO 1──* PAGO_CUOTA *──1 CUOTA
              └──0..1 PLAN_PAGO 1──* CUOTA
CONSECUTIVO (contador del número)
```

## COBRO

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_cobro` | INT AI | PK |
| `numero` | VARCHAR(15) | NOT NULL, UNIQUE (`CB-000001`, R-03) |
| `id_paciente` | INT | NOT NULL, FK → PACIENTE (sin ON DELETE: con cobros no se borra) |
| `id_cita` | INT | NULL, FK → CITA (**sin** CASCADE, R-05) |
| `id_cita_vigente` | INT | `AS (IF(estado <> 'ANULADO', id_cita, NULL)) STORED`, **UNIQUE** (RN-20) |
| `fecha` | DATETIME(3) | NOT NULL, DEFAULT CURRENT_TIMESTAMP(3) |
| `subtotal` | DECIMAL(12,2) | NOT NULL, CHECK ≥ 0 |
| `descuento` | DECIMAL(12,2) | NOT NULL DEFAULT 0, CHECK `0 ≤ descuento ≤ subtotal` |
| `total` | DECIMAL(12,2) | NOT NULL, CHECK `total = subtotal − descuento` |
| `forma_pago` | VARCHAR(20) | CHECK IN ('CONTADO','PLAN_PAGO') |
| `estado` | VARCHAR(20) | CHECK IN ('PAGADO','PENDIENTE','ANULADO') |
| `motivo_anulacion` | VARCHAR(200) | NULL. CHECK: si el estado es ANULADO, es obligatorio |
| `anulado_por` | INT | NULL, FK → USUARIO ON DELETE SET NULL |
| `anulado_en` | DATETIME(3) | NULL |
| `devolucion_metodo` | VARCHAR(20) | NULL, CHECK IN métodos |
| `devolucion_valor` | DECIMAL(12,2) | NULL, CHECK > 0 |
| `devolucion_referencia` | VARCHAR(40) | NULL |
| `id_registrado_por` | INT | NULL, FK → USUARIO ON DELETE SET NULL (como LOG_AUDITORIA; la bitácora conserva el evento) |
| `created_at`, `updated_at` | DATETIME(3) | |

**Índices**: `(fecha)`, `(id_paciente, fecha)`, `(estado, fecha)`.

## COBRO_DETALLE

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_detalle` | INT AI | PK |
| `id_cobro` | INT | FK → COBRO ON DELETE CASCADE |
| `id_tratamiento` | INT | FK → TRATAMIENTO (sin ON DELETE, RN-13) |
| `cantidad` | TINYINT UNSIGNED | CHECK 1–20 |
| `precio_unitario` | DECIMAL(12,2) | CHECK ≥ 1000 (precio mínimo de la 007) |
| `subtotal` | DECIMAL(12,2) | CHECK `subtotal = precio_unitario × cantidad` |

**Restricciones adicionales**: UNIQUE `(id_cobro, id_tratamiento)`; índice `(id_tratamiento)`, que usa el verificador de RN-13.

## PAGO

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_pago` | INT AI | PK |
| `id_cobro` | INT | FK → COBRO ON DELETE CASCADE |
| `concepto` | VARCHAR(20) | CHECK IN ('CONTADO','CUOTA_INICIAL','ABONO') |
| `metodo` | VARCHAR(20) | CHECK IN ('EFECTIVO','TARJETA','TRANSFERENCIA') |
| `valor` | DECIMAL(12,2) | CHECK > 0 |
| `referencia` | VARCHAR(40) | NULL. CHECK: si el método no es EFECTIVO, es obligatoria |
| `fecha` | DATETIME(3) | DEFAULT CURRENT_TIMESTAMP(3) |
| `id_registrado_por` | INT | NULL, FK → USUARIO ON DELETE SET NULL |

**Índices**: `(id_cobro)` y `(fecha)` (para el tablero de la 012).

## PAGO_CUOTA

Distribución de un abono entre cuotas (R-07). Reemplaza `PAGO.id_cuota` del modelo lógico.

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_pago` | INT | PK (1/2), FK → PAGO ON DELETE CASCADE |
| `id_cuota` | INT | PK (2/2), FK → CUOTA ON DELETE CASCADE |
| `valor` | DECIMAL(12,2) | CHECK > 0 |

## PLAN_PAGO

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_plan_pago` | INT AI | PK |
| `id_cobro` | INT | UNIQUE, FK → COBRO ON DELETE CASCADE |
| `cuota_inicial` | DECIMAL(12,2) | CHECK ≥ 0 |
| `numero_cuotas` | TINYINT UNSIGNED | CHECK 1–36 (el límite real es `PLAN_MAX_CUOTAS`, TBD-04) |
| `periodicidad` | VARCHAR(20) | CHECK IN ('QUINCENAL','MENSUAL') |
| `fecha_primera_cuota` | DATE | NOT NULL |
| `saldo` | DECIMAL(12,2) | CHECK ≥ 0 |
| `estado` | VARCHAR(20) | CHECK IN ('VIGENTE','PAGADO','EN_MORA','ANULADO') |
| `created_at`, `updated_at` | DATETIME(3) | |

## CUOTA

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_cuota` | INT AI | PK |
| `id_plan_pago` | INT | FK → PLAN_PAGO ON DELETE CASCADE |
| `numero` | TINYINT UNSIGNED | UNIQUE `(id_plan_pago, numero)` |
| `fecha_vencimiento` | DATE | |
| `valor` | DECIMAL(12,2) | CHECK > 0 |
| `valor_pagado` | DECIMAL(12,2) | DEFAULT 0, CHECK `0 ≤ valor_pagado ≤ valor` |
| `estado` | VARCHAR(20) | CHECK IN ('PENDIENTE','PAGADA','VENCIDA') |
| `updated_at` | DATETIME(3) | |

**Índice**: `(estado, fecha_vencimiento)` para SC-003.

## CONSECUTIVO

| Columna | Tipo | Restricciones |
|---|---|---|
| `nombre` | VARCHAR(20) | PK (`'COBRO'`) |
| `valor` | INT UNSIGNED | NOT NULL |

## Estados y transiciones

```
COBRO      CONTADO:   ──crear──> PAGADO ──anular──> ANULADO
           PLAN_PAGO: ──crear──> PENDIENTE ──(saldo 0)──> PAGADO
                                 PENDIENTE|PAGADO ──anular (devolución si hubo abonos)──> ANULADO
PLAN_PAGO  VIGENTE <──(al día)── EN_MORA     VIGENTE|EN_MORA ──(saldo 0)──> PAGADO
           VIGENTE ──(cuota vencida, pasada diaria)──> EN_MORA     *──(anular cobro)──> ANULADO
CUOTA      PENDIENTE ──(vence sin pagar)──> VENCIDA     PENDIENTE|VENCIDA ──(pagada completa)──> PAGADA
```

## Semilla (`seed.sql`)

Ningún cobro usa los tratamientos 2 o 6 (plan, «Choques con las pruebas anteriores»). Solo se cobra la cita 5. El contador CONSECUTIVO queda en 5.

| Cobro | Paciente | Detalle | Forma / estado | Pagos y plan |
|---|---|---|---|---|
| CB-000001 | 1 Andrés | Cita 5: Valoración × 1 = 50.000 | CONTADO / PAGADO | EFECTIVO 50.000 |
| CB-000002 | 2 Carolina | Resina × 2 = 180.000; descuento 10.000 → 170.000 | CONTADO / PAGADO | EFECTIVO 70.000 + TARJETA 100.000 (`VOUCHER-4471`), el caso límite de dos métodos |
| CB-000003 | 1 Andrés | Diseño de sonrisa 1.500.000 + Conducto × 2 700.000 + Resina × 2 180.000 + Valoración 50.000 = 2.430.000; descuento 30.000 → **2.400.000** | PLAN_PAGO / PENDIENTE | Cuota inicial EFECTIVO 400.000. Plan de 4 cuotas MENSUALES de 500.000 desde 2026-11-15: la 1 PAGADA (abono TRANSFERENCIA `TRF-88120`) y la 2 a 4 PENDIENTES. Saldo 1.500.000, VIGENTE |
| CB-000004 | 2 Carolina | Conducto × 1 = 350.000 | PLAN_PAGO / PENDIENTE | Cuota inicial 50.000. 3 cuotas QUINCENALES de 100.000 desde 2026-11-10: la 1 y la 2 VENCIDAS, la 3 PENDIENTE. Saldo 300.000, EN_MORA |
| CB-000005 | 1 Andrés | Valoración × 1 = 50.000 | CONTADO / ANULADO | EFECTIVO 50.000. Motivo: «Cobro duplicado de la valoración» (anulado por el usuario 1) |
