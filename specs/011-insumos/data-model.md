# Modelo de datos: Insumos

MySQL 8 (InnoDB, `utf8mb4`). Hay dos tablas nuevas, en una sección al final de `schema.sql` y con sus `DROP` al inicio. No se altera ninguna tabla existente. Los enumerados van en MAYÚSCULAS con `CHECK`.

## Diagrama

```
INSUMO 1──* MOVIMIENTO_INSUMO *──0..1 CITA (008, solo REALIZADAS)
                              *──0..1 USUARIO (quién lo registró)
```

## INSUMO

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_insumo` | INT AI | PK |
| `nombre` | VARCHAR(60) | NOT NULL, UNIQUE |
| `unidad` | VARCHAR(20) | NOT NULL (unidad, caja, ml…) |
| `existencia` | DECIMAL(10,2) | NOT NULL DEFAULT 0, **CHECK ≥ 0 (RN-23)** |
| `stock_minimo` | DECIMAL(10,2) | NOT NULL DEFAULT 5, CHECK ≥ 0 |
| `estado` | VARCHAR(20) | CHECK IN ('ACTIVO','INACTIVO') |
| `created_at`, `updated_at` | DATETIME(3) | |

**Índices**: `uq_insumo_nombre`, `(estado, nombre)`.

## MOVIMIENTO_INSUMO

| Columna | Tipo | Restricciones |
|---|---|---|
| `id_movimiento` | INT AI | PK |
| `id_insumo` | INT | FK → INSUMO (sin ON DELETE) |
| `tipo` | VARCHAR(10) | CHECK IN ('ENTRADA','CONSUMO','AJUSTE') |
| `cantidad` | DECIMAL(10,2) | CHECK > 0 |
| `variacion` | DECIMAL(10,2) | CHECK: +cantidad (ENTRADA), −cantidad (CONSUMO), ±cantidad (AJUSTE) |
| `existencia_resultante` | DECIMAL(10,2) | CHECK ≥ 0 |
| `id_cita` | INT | NULL, FK → CITA **sin ON DELETE** (research R-03) |
| `observacion` | VARCHAR(200) | NULL; CHECK: obligatoria si es AJUSTE |
| `id_usuario` | INT | NULL, FK → USUARIO ON DELETE SET NULL |
| `fecha` | DATETIME(3) | DEFAULT CURRENT_TIMESTAMP(3) |

**Índices**: `(id_insumo, fecha)` para el historial, `(tipo, fecha)` para los más consumidos de la 012 y `(id_cita)`.

**Fuera del modelo lógico de la spec**: `variacion`, `existencia_resultante` y `observacion` (research R-04).

## Reglas en la base y en el servicio

| Regla | Base de datos | Servicio |
|---|---|---|
| RN-23: existencia ≥ 0 | CHECK en INSUMO y MOVIMIENTO_INSUMO | `FOR UPDATE` + 409 `EXISTENCIA_INSUFICIENTE` |
| SC-001: existencia = Σ variación | CHECK de signo por tipo | El `INSERT` del movimiento y el `UPDATE` de la existencia van en la misma transacción |
| FR-001: nombre único | UNIQUE | 409 `DUPLICADO` antes del `INSERT` |
| Ajuste con observación | CHECK | 422 `details.observacion` |

## Semilla

**Sin cambios en `seed.sql`.** Las pruebas y la colección de Postman crean sus propios insumos. Los permisos `insumos.*` ya estaban sembrados desde la 001 (solo los tiene el ADMINISTRADOR).
