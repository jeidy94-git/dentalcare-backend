# Modelo de datos (Phase 1): Gestión de usuarios

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md)

MySQL 8 · InnoDB · `utf8mb4`. Las columnas van en `snake_case` y la API en `camelCase`.

## USUARIO (reemplaza la definición de la spec 001)

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_usuario | INT | PK, AUTO_INCREMENT | `idUsuario` |
| id_rol | INT | NOT NULL, FK → ROL.id_rol ON UPDATE CASCADE (sin ON DELETE) | `idRol` (+ `nombreRol` en las lecturas) |
| nombre | VARCHAR(20) | NOT NULL | `nombre` |
| apellido | VARCHAR(40) | NOT NULL | `apellido` |
| correo | VARCHAR(40) | NOT NULL, UNIQUE, guardado en minúsculas | `correo` |
| tipo_documento | ENUM('CC','CE','TI','PAS') | NOT NULL | `tipoDocumento` |
| numero_documento | VARCHAR(13) | NOT NULL, UNIQUE | `numeroDocumento` |
| celular | VARCHAR(12) | NOT NULL, UNIQUE, CHECK de 10–12 dígitos | `celular` |
| direccion | VARCHAR(50) | NOT NULL | `direccion` |
| ciudad | VARCHAR(40) | NOT NULL | `ciudad` |
| contrasena_hash | VARCHAR(255) | NOT NULL, CHECK de formato bcrypt | **nunca** se expone |
| estado | VARCHAR(20) | NOT NULL DEFAULT 'ACTIVO', CHECK IN ('ACTIVO','INACTIVO') | `estado` |
| created_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) | `createdAt` |
| updated_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) | `updatedAt` |

**Validaciones del servidor (HU-11)**: Todos los campos son obligatorios.

| Campo | Regla |
|---|---|
| `nombre` | 1–20 caracteres |
| `apellido` | 1–40 caracteres |
| `correo` | Formato válido, máximo 40 caracteres |
| `tipoDocumento` | Uno de CC, CE, TI o PAS |
| `numeroDocumento` | 5–13 caracteres alfanuméricos (el pasaporte admite letras) |
| `celular` | 10–12 dígitos |
| `direccion` | 1–50 caracteres |
| `ciudad` | 1–40 caracteres |
| `idRol` | Entero, rol existente y ACTIVO |
| `contrasena` | 8–30 caracteres, con al menos una mayúscula y un número |

**Transiciones de estado**:

```
ACTIVO ──(PATCH estado=INACTIVO)──> INACTIVO   [RN-26 si es admin; RN-27 si es el último; sin citas por reasignar]
INACTIVO ──(PATCH estado=ACTIVO)──> ACTIVO     [409 ROL_INACTIVO si su rol está inactivo]
INACTIVO ──(DELETE, sin pendientes)──> (eliminado físicamente)   [RN-05]
```

## Tablas que se retiran

- **PERSONAL** (v2): No se crea. Sus datos pasan a USUARIO (R-01).

## Datos semilla (`seed.sql`)

| id | Rol | Nombre | Documento | Celular | Correo | Estado |
|---|---|---|---|---|---|---|
| 1 | ADMINISTRADOR | Laura Gómez | CC 1010101001 | 3009990001 | admin@dentalcare.com | ACTIVO |
| 2 | RECEPCIONISTA | Carlos Pérez | CC 1010101002 | 3009990002 | recepcion@dentalcare.com | ACTIVO |
| 3 | ESPECIALISTA | Roberto Martínez | CC 1010101003 | 3009990003 | dr.roberto@dentalcare.com | ACTIVO |
| 4 | ESPECIALISTA | Sofía López | CC 1010101004 | 3009990004 | dra.sofia@dentalcare.com | **INACTIVO** (demo de HU-17) |
| 16 | PACIENTE | Andrés Galvis | CC 1036000101 | 3001110001 | andres.galvis@gmail.com | ACTIVO |
| 17 | PACIENTE | Carolina Villa | CC 1036000102 | 3001110002 | carolina.villa@hotmail.com | ACTIVO |

- **Direcciones**: Los pacientes conservan las de la v2. Al personal se le asignan direcciones de demostración en Rionegro.
- **Hashes**: Son los bcrypt de la v2.
- **ROL_PERMISO**: RECEPCIONISTA recibe además `usuarios.ver`, `usuarios.editar` y `usuarios.cambiar_estado` (R-02).
