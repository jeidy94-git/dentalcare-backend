# Modelo de datos (Phase 1): Tratamientos

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md)

## TRATAMIENTO (reemplaza SERVICIO de la v2)

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_tratamiento | INT | PK, AUTO_INCREMENT | `idTratamiento` |
| nombre | VARCHAR(40) | NOT NULL, UNIQUE (colación `_ci`) | `nombre` |
| descripcion | VARCHAR(120) | NULL | `descripcion` |
| precio | DECIMAL(12,2) | NOT NULL, CHECK `precio >= 1000` (RN-12) | `precio` (número, COP) |
| duracion_min | SMALLINT UNSIGNED | NOT NULL DEFAULT 30, CHECK 15–240 | `duracionMin` |
| estado | VARCHAR(20) | NOT NULL DEFAULT 'ACTIVO', CHECK IN ('ACTIVO','INACTIVO') | `estado` |
| created_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) | `createdAt` |
| updated_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) | `updatedAt` (bloqueo optimista) |

- **Índice**: `(estado, nombre)` para el listado filtrado.

**Validaciones (HU-50)**:

| Campo | Regla |
|---|---|
| `nombre` | 3–40 caracteres, único |
| `precio` | ≥ 1.000 y ≤ 9.999.999.999,99, con hasta 2 decimales |
| `descripcion` | ≤ 120 caracteres (opcional) |
| `duracionMin` | Entero entre 15 y 240 (opcional, 30 por defecto) |

**Transiciones**:

```
ACTIVO ⇄ INACTIVO   (PATCH /estado; los inactivos no se agendan ni cobran: RN-12)
(sin uso) ──DELETE──> eliminado      (con uso -> 409 TRATAMIENTO_EN_USO, sugerencia: desactivar; RN-13)
```

## Semilla

| id | Nombre | Precio | Duración | Estado |
|---|---|---|---|---|
| 1 | Valoración general | 50.000 | 30 | ACTIVO |
| 2 | Limpieza dental profunda | 120.000 | 45 | ACTIVO |
| 3 | Resina estética | 90.000 | 45 | ACTIVO |
| 4 | Tratamiento de conducto | 350.000 | 90 | ACTIVO |
| 5 | Diseño de sonrisa | 1.500.000 | 120 | ACTIVO |
| 6 | Blanqueamiento en consultorio | 450.000 | 60 | **INACTIVO** |

- Las descripciones vienen de la v2; el blanqueamiento es nuevo.
- **ROL_PERMISO**: RECEPCIONISTA recibe `tratamientos.ver`.
