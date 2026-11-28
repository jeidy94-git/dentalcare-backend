-- ============================================================================
-- DentalCare · Esquema de la base de datos (solo estructura, sin datos)
-- ----------------------------------------------------------------------------
-- Entregable C9. Motor: MySQL 8 · InnoDB · utf8mb4.
-- Convenciones (constitución, principio IV): snake_case, PK id_<entidad>,
-- FK con integridad referencial, UNIQUE según la spec, created_at/updated_at.
--
-- Cada spec agrega aquí SUS tablas en su rama feature/ y registra el cambio
-- en CAMBIOS.md. Fuente de partida: SRS/dentalCareBd.sql.
--
-- IDEMPOTENTE: borra y vuelve a crear SUS tablas. No fija la base de datos:
-- se ejecuta sobre la base que usted elija (research R-08 de la spec 001).
--   mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS dentalcare_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci"
--   mysql -u root -p dentalcare_dev < schema.sql
--   mysql -u root -p dentalcare_dev < seed.sql
-- ¡No lo ejecute sobre una base con datos que quiera conservar!
-- ============================================================================

SET NAMES utf8mb4;

-- ----------------------------------------------------------------------------
-- Limpieza (orden inverso de dependencias)
-- ----------------------------------------------------------------------------
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `USUARIO`;
DROP TABLE IF EXISTS `ROL_PERMISO`;
DROP TABLE IF EXISTS `PERMISO`;
DROP TABLE IF EXISTS `ROL`;
SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- Spec 001 · Roles y permisos (RN-01..RN-03 y RN-25)
-- ============================================================================

-- Perfil de acceso. es_base marca los roles del sistema (RN-01);
-- updated_at con milisegundos sirve de versión para el bloqueo optimista (FR-004).
CREATE TABLE `ROL` (
  `id_rol`      INT          NOT NULL AUTO_INCREMENT,
  `nombre_rol`  VARCHAR(40)  NOT NULL,
  `descripcion` VARCHAR(120) NULL,
  `es_base`     TINYINT(1)   NOT NULL DEFAULT 0,
  `estado`      VARCHAR(20)  NOT NULL DEFAULT 'ACTIVO',
  `created_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_rol`),
  UNIQUE KEY `uq_rol_nombre` (`nombre_rol`),
  CONSTRAINT `chk_rol_estado`  CHECK (`estado` IN ('ACTIVO', 'INACTIVO')),
  CONSTRAINT `chk_rol_es_base` CHECK (`es_base` IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Catálogo de permisos modulo.accion (solo lectura desde la API).
CREATE TABLE `PERMISO` (
  `id_permiso`  INT          NOT NULL AUTO_INCREMENT,
  `modulo`      VARCHAR(40)  NOT NULL,
  `accion`      ENUM('ver', 'crear', 'editar', 'cambiar_estado', 'eliminar', 'anular') NOT NULL,
  `nombre`      VARCHAR(80)  NOT NULL,
  `descripcion` VARCHAR(255) NULL,
  `created_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_permiso`),
  UNIQUE KEY `uq_permiso_nombre` (`nombre`),
  UNIQUE KEY `uq_permiso_modulo_accion` (`modulo`, `accion`),
  CONSTRAINT `chk_permiso_nombre` CHECK (`nombre` = CONCAT(`modulo`, '.', `accion`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Permisos de cada rol (tabla intermedia: eliminación física en cascada).
CREATE TABLE `ROL_PERMISO` (
  `id_rol`     INT         NOT NULL,
  `id_permiso` INT         NOT NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_rol`, `id_permiso`),
  KEY `idx_rp_permiso` (`id_permiso`),
  CONSTRAINT `fk_rp_rol`     FOREIGN KEY (`id_rol`)     REFERENCES `ROL` (`id_rol`)         ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_rp_permiso` FOREIGN KEY (`id_permiso`) REFERENCES `PERMISO` (`id_permiso`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- Spec 002 · Gestión de usuarios (RN-04, RN-05, RN-26, RN-27)
-- Cuenta de acceso + datos personales de cualquier rol (reemplaza PERSONAL de la v2).
-- Sin ON DELETE CASCADE hacia ROL: un rol con usuarios no se puede borrar (RN-03).
-- updated_at con milisegundos: versión para el bloqueo optimista (FR-007).
-- ============================================================================
CREATE TABLE `USUARIO` (
  `id_usuario`       INT          NOT NULL AUTO_INCREMENT,
  `id_rol`           INT          NOT NULL,
  `nombre`           VARCHAR(20)  NOT NULL,
  `apellido`         VARCHAR(40)  NOT NULL,
  `correo`           VARCHAR(40)  NOT NULL,
  `tipo_documento`   ENUM('CC', 'CE', 'TI', 'PAS') NOT NULL,
  `numero_documento` VARCHAR(13)  NOT NULL,
  `celular`          VARCHAR(12)  NOT NULL,
  `direccion`        VARCHAR(50)  NOT NULL,
  `ciudad`           VARCHAR(40)  NOT NULL,
  `contrasena_hash`  VARCHAR(255) NOT NULL,
  `estado`           VARCHAR(20)  NOT NULL DEFAULT 'ACTIVO',
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_usuario`),
  UNIQUE KEY `uq_usuario_correo` (`correo`),
  UNIQUE KEY `uq_usuario_documento` (`numero_documento`),
  UNIQUE KEY `uq_usuario_celular` (`celular`),
  KEY `idx_usuario_rol` (`id_rol`),
  KEY `idx_usuario_apellido_nombre` (`apellido`, `nombre`),
  CONSTRAINT `fk_usuario_rol` FOREIGN KEY (`id_rol`) REFERENCES `ROL` (`id_rol`) ON UPDATE CASCADE,
  CONSTRAINT `chk_usuario_contrasena_bcrypt` CHECK (`contrasena_hash` REGEXP '^[$]2[aby][$][0-9]{2}[$][./A-Za-z0-9]{53}$'),
  CONSTRAINT `chk_usuario_celular` CHECK (`celular` REGEXP '^[0-9]{10,12}$'),
  CONSTRAINT `chk_usuario_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- (pendiente) Tablas de las siguientes specs, en orden de dependencias:
-- 003-gestion-acceso     PASSWORD_RESET, LOG_AUDITORIA
-- 004-especialistas      ESPECIALISTA
-- 005-horarios-novedades HORARIO, NOVEDAD_OPERATIVA
-- 006-pacientes          PACIENTE
-- 007-tratamientos       SERVICIO
-- 008-citas              CITA
-- 009-historia-clinica   HISTORIA_CLINICA, CONSULTA, CONSULTA_SERVICIO, ODONTOGRAMA, DIENTE
-- 010-cobros-pagos       VENTA, PAGO_VENTA, METODO_PAGO
