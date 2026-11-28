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
DROP TABLE IF EXISTS `CITA_TRATAMIENTO`;
DROP TABLE IF EXISTS `CITA`;
DROP TABLE IF EXISTS `NOVEDAD`;
DROP TABLE IF EXISTS `HORARIO`;
DROP TABLE IF EXISTS `ESPECIALISTA`;
DROP TABLE IF EXISTS `TRATAMIENTO`;
DROP TABLE IF EXISTS `LOG_AUDITORIA`;
DROP TABLE IF EXISTS `TOKEN_RECUPERACION`;
DROP TABLE IF EXISTS `PACIENTE`;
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
  `version_sesion`   INT UNSIGNED NOT NULL DEFAULT 0,   -- spec 003: viaja en el JWT (ver); sube al cerrar sesión o restablecer la contraseña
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

-- ============================================================================
-- Spec 003 · Gestión de acceso (RN-06, RNF-SEG-02/03/05)
-- ============================================================================

-- Ficha mínima del paciente creada en el registro en línea (HU-21). La spec 006 la amplía
-- (EPS, fecha de nacimiento, contacto de emergencia…). Sin ON DELETE: un usuario con ficha no se borra.
CREATE TABLE `PACIENTE` (
  `id_paciente`              INT         NOT NULL AUTO_INCREMENT,
  `id_usuario`               INT         NOT NULL,
  `autoriza_datos_sensibles` TINYINT(1)  NOT NULL,
  `fecha_autorizacion`       DATETIME(3) NOT NULL,
  `estado`                   VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
  `created_at`               DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`               DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_paciente`),
  UNIQUE KEY `uq_paciente_usuario` (`id_usuario`),
  CONSTRAINT `fk_paciente_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO` (`id_usuario`) ON UPDATE CASCADE,
  CONSTRAINT `chk_paciente_autoriza` CHECK (`autoriza_datos_sensibles` = 1),   -- Ley 1581 de 2012
  CONSTRAINT `chk_paciente_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Enlaces de recuperación de contraseña (antes PASSWORD_RESET en la v2). Solo se guarda el hash
-- SHA-256 del token; vale 1 hora y un solo uso (RN-06).
CREATE TABLE `TOKEN_RECUPERACION` (
  `id_token`   INT         NOT NULL AUTO_INCREMENT,
  `id_usuario` INT         NOT NULL,
  `token_hash` CHAR(64)    NOT NULL,
  `expira_en`  DATETIME(3) NOT NULL,
  `usado_en`   DATETIME(3) NULL,
  `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_token`),
  UNIQUE KEY `uq_token_hash` (`token_hash`),
  KEY `idx_token_usuario` (`id_usuario`),
  CONSTRAINT `fk_token_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Bitácora inalterable (solo INSERT desde la aplicación). Nunca guarda contraseñas ni tokens.
-- También cuenta los intentos fallidos de inicio de sesión para el bloqueo (RNF-SEG-05).
CREATE TABLE `LOG_AUDITORIA` (
  `id_log`     BIGINT       NOT NULL AUTO_INCREMENT,
  `id_usuario` INT          NULL,
  `correo`     VARCHAR(40)  NULL,
  `accion`     VARCHAR(40)  NOT NULL,
  `entidad`    VARCHAR(40)  NULL,
  `id_entidad` INT          NULL,
  `detalle`    VARCHAR(255) NULL,
  `ip`         VARCHAR(45)  NULL,
  `created_at` DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_log`),
  KEY `idx_log_correo_accion` (`correo`, `accion`, `created_at`),
  KEY `idx_log_usuario` (`id_usuario`, `created_at`),
  CONSTRAINT `fk_log_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- Spec 007 · Tratamientos (RN-12, RN-13)
-- Catálogo de servicios odontológicos. Reemplaza SERVICIO de la v2 (sin codigo_servicio).
-- Precio en COP; los tratamientos inactivos no se agendan ni se cobran (RN-12).
-- CITA y VENTA (specs 008/010) lo referenciarán sin ON DELETE: uno usado no se borra (RN-13).
-- ============================================================================
CREATE TABLE `TRATAMIENTO` (
  `id_tratamiento` INT               NOT NULL AUTO_INCREMENT,
  `nombre`         VARCHAR(40)       NOT NULL,
  `descripcion`    VARCHAR(120)      NULL,
  `precio`         DECIMAL(12,2)     NOT NULL,
  `duracion_min`   SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  `estado`         VARCHAR(20)       NOT NULL DEFAULT 'ACTIVO',
  `created_at`     DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`     DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_tratamiento`),
  UNIQUE KEY `uq_tratamiento_nombre` (`nombre`),
  KEY `idx_tratamiento_estado_nombre` (`estado`, `nombre`),
  CONSTRAINT `chk_tratamiento_precio` CHECK (`precio` >= 1000),
  CONSTRAINT `chk_tratamiento_duracion` CHECK (`duracion_min` BETWEEN 15 AND 240),
  CONSTRAINT `chk_tratamiento_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- PROPIEDAD DE LA SPEC 004 · Especialistas  (tabla MÍNIMA creada por la spec 008)
-- La 004 reemplaza esta sección con su definición completa CONSERVANDO estas columnas
-- (ver specs/008-citas/contracts/integracion-004-005-006.md). Los datos personales están en USUARIO.
-- ============================================================================
CREATE TABLE `ESPECIALISTA` (
  `id_especialista` INT         NOT NULL AUTO_INCREMENT,
  `id_usuario`      INT         NOT NULL,
  `estado`          VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
  `created_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_especialista`),
  UNIQUE KEY `uq_especialista_usuario` (`id_usuario`),
  CONSTRAINT `fk_especialista_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO` (`id_usuario`) ON UPDATE CASCADE,
  CONSTRAINT `chk_especialista_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- PROPIEDAD DE LA SPEC 005 · Horarios y novedades  (tablas MÍNIMAS creadas por la spec 008)
-- La 005 las amplía (RN-08, RN-09, CRUD) conservando estas columnas y valores de estado.
-- ============================================================================
CREATE TABLE `HORARIO` (
  `id_horario`      INT         NOT NULL AUTO_INCREMENT,
  `id_especialista` INT         NOT NULL,
  `dia_semana`      TINYINT     NOT NULL,                 -- 1 = lunes … 7 = domingo
  `hora_inicio`     TIME        NOT NULL,
  `hora_fin`        TIME        NOT NULL,
  `consultorio`     VARCHAR(20) NULL,
  `estado`          VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
  `created_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_horario`),
  KEY `idx_horario_especialista_dia` (`id_especialista`, `dia_semana`),
  CONSTRAINT `fk_horario_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE,
  CONSTRAINT `chk_horario_dia` CHECK (`dia_semana` BETWEEN 1 AND 7),
  CONSTRAINT `chk_horario_horas` CHECK (`hora_fin` > `hora_inicio`),
  CONSTRAINT `chk_horario_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `NOVEDAD` (
  `id_novedad`      INT         NOT NULL AUTO_INCREMENT,
  `id_especialista` INT         NOT NULL,
  `fecha`           DATE        NOT NULL,
  `hora_entrada`    TIME        NOT NULL,
  `hora_salida`     TIME        NOT NULL,
  `motivo`          TEXT        NOT NULL,
  `estado`          VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
  `created_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_novedad`),
  KEY `idx_novedad_especialista_fecha` (`id_especialista`, `fecha`),
  CONSTRAINT `fk_novedad_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE,
  CONSTRAINT `chk_novedad_horas` CHECK (`hora_salida` > `hora_entrada`),
  CONSTRAINT `chk_novedad_estado` CHECK (`estado` IN ('PENDIENTE', 'VIGENTE', 'CANCELADA', 'TERMINADA'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- Spec 008 · Citas (RN-14, RN-15, RN-16, RN-28)
-- Sin ON DELETE hacia PACIENTE, ESPECIALISTA ni TRATAMIENTO: con citas no se borran (RN-07, RN-11, RN-13).
-- El no-cruce de horarios lo garantiza el servicio en una transacción con FOR UPDATE (research R-06).
-- ============================================================================
CREATE TABLE `CITA` (
  `id_cita`               INT              NOT NULL AUTO_INCREMENT,
  `id_paciente`           INT              NOT NULL,
  `id_especialista`       INT              NOT NULL,
  `fecha`                 DATE             NOT NULL,
  `hora_inicio`           TIME             NOT NULL,
  `hora_fin`              TIME             NOT NULL,
  `descripcion`           VARCHAR(120)     NULL,
  `estado`                VARCHAR(20)      NOT NULL DEFAULT 'PENDIENTE',
  `motivo_cancelacion`    VARCHAR(200)     NULL,
  `origen`                VARCHAR(20)      NOT NULL DEFAULT 'RECEPCION',
  `recordatorio_enviado`  TINYINT(1)       NOT NULL DEFAULT 0,
  `recordatorio_intentos` TINYINT UNSIGNED NOT NULL DEFAULT 0,
  `created_at`            DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`            DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_cita`),
  KEY `idx_cita_especialista_fecha` (`id_especialista`, `fecha`, `hora_inicio`),
  KEY `idx_cita_paciente_fecha` (`id_paciente`, `fecha`),
  KEY `idx_cita_estado_fecha` (`estado`, `fecha`),
  CONSTRAINT `fk_cita_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `PACIENTE` (`id_paciente`) ON UPDATE CASCADE,
  CONSTRAINT `fk_cita_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE,
  CONSTRAINT `chk_cita_horas` CHECK (`hora_fin` > `hora_inicio`),
  CONSTRAINT `chk_cita_estado` CHECK (`estado` IN ('PENDIENTE', 'REALIZADA', 'CANCELADA')),
  CONSTRAINT `chk_cita_motivo` CHECK (`estado` <> 'CANCELADA' OR `motivo_cancelacion` IS NOT NULL),
  CONSTRAINT `chk_cita_origen` CHECK (`origen` IN ('RECEPCION', 'PACIENTE')),
  CONSTRAINT `chk_cita_intentos` CHECK (`recordatorio_intentos` <= 3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Tratamientos de la cita con el precio vigente al agregarlos (FR-015). La PK impide repetirlos (RN-14).
CREATE TABLE `CITA_TRATAMIENTO` (
  `id_cita`        INT           NOT NULL,
  `id_tratamiento` INT           NOT NULL,
  `precio`         DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (`id_cita`, `id_tratamiento`),
  KEY `idx_ct_tratamiento` (`id_tratamiento`),
  CONSTRAINT `fk_ct_cita` FOREIGN KEY (`id_cita`) REFERENCES `CITA` (`id_cita`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ct_tratamiento` FOREIGN KEY (`id_tratamiento`) REFERENCES `TRATAMIENTO` (`id_tratamiento`) ON UPDATE CASCADE,
  CONSTRAINT `chk_ct_precio` CHECK (`precio` >= 1000)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- (pendiente) Tablas de las siguientes specs, en orden de dependencias:
-- 004-especialistas      ampliación de ESPECIALISTA
-- 005-horarios-novedades ampliación de HORARIO y NOVEDAD; ASISTENCIA
-- 006-pacientes          PACIENTE (ampliación de la ficha mínima)
-- 009-historia-clinica   HISTORIA_CLINICA, CONSULTA, CONSULTA_SERVICIO, ODONTOGRAMA, DIENTE
-- 010-cobros-pagos       VENTA, PAGO_VENTA, METODO_PAGO
