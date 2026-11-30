# Modelo de datos (Phase 1): Gestión de acceso

**Spec**: [spec.md](spec.md) · **Investigación**: [research.md](research.md)

MySQL 8 · InnoDB · `utf8mb4`.

## USUARIO (cambio)

| Columna nueva | Tipo | Restricciones | Uso |
|---|---|---|---|
| version_sesion | INT UNSIGNED | NOT NULL DEFAULT 0 | Viaja en el JWT (`ver`). Sube al cerrar sesión o restablecer la contraseña (R-01) |

## PACIENTE (mínima, la amplía la spec 006)

| Columna | Tipo | Restricciones | API |
|---|---|---|---|
| id_paciente | INT | PK, AUTO_INCREMENT | `idPaciente` |
| id_usuario | INT | NOT NULL, UNIQUE, FK → USUARIO.id_usuario ON UPDATE CASCADE (sin ON DELETE) | `idUsuario` |
| autoriza_datos_sensibles | TINYINT(1) | NOT NULL, CHECK = 1 (Ley 1581) | `autorizaDatosSensibles` |
| fecha_autorizacion | DATETIME(3) | NOT NULL | `fechaAutorizacion` |
| estado | VARCHAR(20) | NOT NULL DEFAULT 'ACTIVO', CHECK IN ('ACTIVO','INACTIVO') | `estado` |
| created_at / updated_at | DATETIME(3) | como el resto | |

Como la FK no tiene ON DELETE, un usuario con ficha no se puede borrar: `DELETE /usuarios/:id` responde 409 `REGISTRO_EN_USO` (coherente con RN-11 de la spec 006).

## TOKEN_RECUPERACION (antes PASSWORD_RESET en la v2)

| Columna | Tipo | Restricciones |
|---|---|---|
| id_token | INT | PK, AUTO_INCREMENT |
| id_usuario | INT | NOT NULL, FK → USUARIO ON DELETE CASCADE ON UPDATE CASCADE, INDEX |
| token_hash | CHAR(64) | NOT NULL, UNIQUE (SHA-256 en hex; el token en claro nunca se guarda) |
| expira_en | DATETIME(3) | NOT NULL (creación + 1 hora, RN-06) |
| usado_en | DATETIME(3) | NULL (uso único: se llena al restablecer o al anularse por un enlace nuevo) |
| created_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) |

## LOG_AUDITORIA (bitácora inalterable)

| Columna | Tipo | Restricciones |
|---|---|---|
| id_log | BIGINT | PK, AUTO_INCREMENT |
| id_usuario | INT | NULL, FK → USUARIO ON DELETE SET NULL ON UPDATE CASCADE |
| correo | VARCHAR(40) | NULL (correo intentado en el login, aunque no exista) |
| accion | VARCHAR(40) | NOT NULL |
| entidad | VARCHAR(40) | NULL |
| id_entidad | INT | NULL |
| detalle | VARCHAR(255) | NULL (nunca contraseñas ni tokens) |
| ip | VARCHAR(45) | NULL (IPv4/IPv6) |
| created_at | DATETIME(3) | NOT NULL DEFAULT CURRENT_TIMESTAMP(3) |

- **Índices**: `(correo, accion, created_at)` para el bloqueo (R-02) y `(id_usuario, created_at)`.
- **Acciones de esta spec**: `LOGIN_OK`, `LOGIN_FALLIDO`, `LOGOUT`, `REGISTRO_PACIENTE`, `SOLICITUD_RECUPERACION` y `CAMBIO_CONTRASENA`.

## Datos semilla

- **PACIENTE**: Fichas mínimas de los usuarios 16 y 17, con autorización vigente.
- **LOG_AUDITORIA y TOKEN_RECUPERACION**: Vacías.
- **`version_sesion`**: 0 para todos los usuarios.
