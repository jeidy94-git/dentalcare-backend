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
DROP TABLE IF EXISTS `MOVIMIENTO_INSUMO`;    -- spec 011
DROP TABLE IF EXISTS `INSUMO`;               -- spec 011
DROP TABLE IF EXISTS `PACIENTE_ACUDIENTE`;   -- spec 006
DROP TABLE IF EXISTS `PACIENTE_FICHA`;       -- spec 006
DROP TABLE IF EXISTS `CONSENTIMIENTO`;
DROP TABLE IF EXISTS `PLAN_TRATAMIENTO_DETALLE`;
DROP TABLE IF EXISTS `PLAN_TRATAMIENTO`;
DROP TABLE IF EXISTS `ARCHIVO_CLINICO`;
DROP TABLE IF EXISTS `ODONTOGRAMA_REGISTRO`;
DROP TABLE IF EXISTS `EVOLUCION`;
DROP TABLE IF EXISTS `ANAMNESIS_REGISTRO`;
DROP TABLE IF EXISTS `HISTORIA_CLINICA`;
DROP TABLE IF EXISTS `PAGO_CUOTA`;
DROP TABLE IF EXISTS `CUOTA`;
DROP TABLE IF EXISTS `PLAN_PAGO`;
DROP TABLE IF EXISTS `PAGO`;
DROP TABLE IF EXISTS `COBRO_DETALLE`;
DROP TABLE IF EXISTS `COBRO`;
DROP TABLE IF EXISTS `CONSECUTIVO`;
DROP TABLE IF EXISTS `CITA_TRATAMIENTO`;
DROP TABLE IF EXISTS `CITA`;
DROP TABLE IF EXISTS `ASISTENCIA`;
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
  `requiere_consentimiento` TINYINT(1) NOT NULL DEFAULT 0,   -- spec 009 (HU-77, RN-19): columna aditiva, la API de la 007 no cambia
  `estado`         VARCHAR(20)       NOT NULL DEFAULT 'ACTIVO',
  `created_at`     DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`     DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_tratamiento`),
  UNIQUE KEY `uq_tratamiento_nombre` (`nombre`),
  KEY `idx_tratamiento_estado_nombre` (`estado`, `nombre`),
  CONSTRAINT `chk_tratamiento_precio` CHECK (`precio` >= 1000),
  CONSTRAINT `chk_tratamiento_duracion` CHECK (`duracion_min` BETWEEN 15 AND 240),
  CONSTRAINT `chk_tratamiento_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO')),
  CONSTRAINT `chk_tratamiento_consentimiento` CHECK (`requiere_consentimiento` IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- Spec 004 · Especialistas (RN-07)
-- Amplía la tabla mínima que creó la spec 008 CONSERVANDO sus columnas (id_especialista, id_usuario,
-- estado, timestamps; contrato specs/008-citas/contracts/integracion-004-005-006.md §1).
-- Los datos personales y de contacto viven en USUARIO (decisión del PO en la spec 002): aquí solo los
-- profesionales. Las columnas nuevas admiten NULL o tienen DEFAULT para que los INSERT mínimos de otras
-- specs sigan siendo válidos; la obligatoriedad (p. ej. registro profesional del odontólogo) la valida el servicio.
-- ============================================================================
CREATE TABLE `ESPECIALISTA` (
  `id_especialista`      INT         NOT NULL AUTO_INCREMENT,
  `id_usuario`           INT         NOT NULL,
  `tipo`                 VARCHAR(20) NOT NULL DEFAULT 'ODONTOLOGO',
  `especialidad`         VARCHAR(60) NULL,
  `registro_profesional` VARCHAR(20) NULL,
  `fecha_nacimiento`     DATE        NULL,
  `fecha_contrato`       DATE        NULL,
  `color_agenda`         CHAR(7)     NULL,
  `estado`               VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
  `created_at`           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_especialista`),
  UNIQUE KEY `uq_especialista_usuario` (`id_usuario`),
  KEY `idx_especialista_estado_tipo` (`estado`, `tipo`),
  CONSTRAINT `fk_especialista_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO` (`id_usuario`) ON UPDATE CASCADE,
  CONSTRAINT `chk_especialista_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO')),
  CONSTRAINT `chk_especialista_tipo` CHECK (`tipo` IN ('ODONTOLOGO', 'ESPECIALISTA', 'HIGIENISTA', 'AUXILIAR')),
  CONSTRAINT `chk_especialista_color` CHECK (`color_agenda` IS NULL OR `color_agenda` REGEXP '^#[0-9A-Fa-f]{6}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- Spec 005 · Horarios, novedades y asistencia (RN-08, RN-09)
-- HORARIO y NOVEDAD las creó mínimas la spec 008: se conservan sus columnas y valores de estado
-- (contrato specs/008-citas/contracts/integracion-004-005-006.md §1). La no-superposición de franjas (RN-08)
-- la garantiza el servicio en una transacción con FOR UPDATE sobre ESPECIALISTA (MySQL no tiene
-- restricciones de exclusión por rango). Una novedad PENDIENTE o VIGENTE reemplaza el horario de su fecha.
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

-- Llegada y salida del personal (HU-41). Un registro por especialista y día; horas del servidor.
-- minutos_retraso: minutos tarde frente al inicio de su primera franja del día; solo se guarda si son 15 o más
-- (FR-015), si no queda en 0.
-- Sin ON DELETE hacia ESPECIALISTA: con asistencias no se elimina (spec 004, HU-30).
CREATE TABLE `ASISTENCIA` (
  `id_asistencia`     INT               NOT NULL AUTO_INCREMENT,
  `id_especialista`   INT               NOT NULL,
  `fecha`             DATE              NOT NULL,
  `hora_llegada`      TIME              NOT NULL,
  `hora_salida`       TIME              NULL,
  `minutos_retraso`   SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  `observacion`       VARCHAR(200)      NULL,
  `id_registrado_por` INT               NULL,
  `created_at`        DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`        DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_asistencia`),
  UNIQUE KEY `uq_asistencia_especialista_fecha` (`id_especialista`, `fecha`),
  KEY `idx_asistencia_fecha` (`fecha`),
  CONSTRAINT `fk_asistencia_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE,
  CONSTRAINT `fk_asistencia_registrado_por` FOREIGN KEY (`id_registrado_por`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_asistencia_horas` CHECK (`hora_salida` IS NULL OR `hora_salida` >= `hora_llegada`)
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

-- ============================================================================
-- Spec 010 · Cobros y planes de pago (RN-20, RN-21, RN-22)
-- Reemplaza VENTA, PAGO_VENTA y METODO_PAGO de la v2. Montos en COP; los calcula el servidor.
-- Una cita se cobra una sola vez: UNIQUE sobre la columna generada id_cita_vigente (research R-05);
-- por esa columna la FK hacia CITA no puede tener CASCADE. Un cobro anulado no se borra (RN-22).
-- ============================================================================

-- Contador del número consecutivo CB-000001 (research R-03): sin huecos aunque se revierta una transacción.
CREATE TABLE `CONSECUTIVO` (
  `nombre` VARCHAR(20)  NOT NULL,
  `valor`  INT UNSIGNED NOT NULL,
  PRIMARY KEY (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `COBRO` (
  `id_cobro`              INT           NOT NULL AUTO_INCREMENT,
  `numero`                VARCHAR(15)   NOT NULL,
  `id_paciente`           INT           NOT NULL,
  `id_cita`               INT           NULL,
  `estado`                VARCHAR(20)   NOT NULL,
  `id_cita_vigente`       INT           AS (IF(`estado` <> 'ANULADO', `id_cita`, NULL)) STORED,
  `fecha`                 DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `subtotal`              DECIMAL(12,2) NOT NULL,
  `descuento`             DECIMAL(12,2) NOT NULL DEFAULT 0,
  `total`                 DECIMAL(12,2) NOT NULL,
  `forma_pago`            VARCHAR(20)   NOT NULL,
  `motivo_anulacion`      VARCHAR(200)  NULL,
  `anulado_por`           INT           NULL,
  `anulado_en`            DATETIME(3)   NULL,
  `devolucion_metodo`     VARCHAR(20)   NULL,
  `devolucion_valor`      DECIMAL(12,2) NULL,
  `devolucion_referencia` VARCHAR(40)   NULL,
  `id_registrado_por`     INT           NULL,
  `created_at`            DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`            DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_cobro`),
  UNIQUE KEY `uq_cobro_numero` (`numero`),
  UNIQUE KEY `uq_cobro_cita_vigente` (`id_cita_vigente`),
  KEY `idx_cobro_fecha` (`fecha`),
  KEY `idx_cobro_paciente_fecha` (`id_paciente`, `fecha`),
  KEY `idx_cobro_estado_fecha` (`estado`, `fecha`),
  KEY `idx_cobro_cita` (`id_cita`),
  CONSTRAINT `fk_cobro_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `PACIENTE` (`id_paciente`),
  CONSTRAINT `fk_cobro_cita` FOREIGN KEY (`id_cita`) REFERENCES `CITA` (`id_cita`),
  CONSTRAINT `fk_cobro_registrado_por` FOREIGN KEY (`id_registrado_por`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL,
  CONSTRAINT `fk_cobro_anulado_por` FOREIGN KEY (`anulado_por`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL,
  CONSTRAINT `chk_cobro_montos` CHECK (`subtotal` >= 0 AND `descuento` >= 0 AND `descuento` <= `subtotal` AND `total` = `subtotal` - `descuento`),
  CONSTRAINT `chk_cobro_forma` CHECK (`forma_pago` IN ('CONTADO', 'PLAN_PAGO')),
  CONSTRAINT `chk_cobro_estado` CHECK (`estado` IN ('PAGADO', 'PENDIENTE', 'ANULADO')),
  CONSTRAINT `chk_cobro_motivo` CHECK (`estado` <> 'ANULADO' OR `motivo_anulacion` IS NOT NULL),
  CONSTRAINT `chk_cobro_devolucion` CHECK (`devolucion_metodo` IS NULL OR (`devolucion_metodo` IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA') AND `devolucion_valor` > 0))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `COBRO_DETALLE` (
  `id_detalle`      INT              NOT NULL AUTO_INCREMENT,
  `id_cobro`        INT              NOT NULL,
  `id_tratamiento`  INT              NOT NULL,
  `cantidad`        TINYINT UNSIGNED NOT NULL DEFAULT 1,
  `precio_unitario` DECIMAL(12,2)    NOT NULL,
  `subtotal`        DECIMAL(12,2)    NOT NULL,
  PRIMARY KEY (`id_detalle`),
  UNIQUE KEY `uq_detalle_tratamiento` (`id_cobro`, `id_tratamiento`),
  KEY `idx_detalle_tratamiento` (`id_tratamiento`),
  CONSTRAINT `fk_detalle_cobro` FOREIGN KEY (`id_cobro`) REFERENCES `COBRO` (`id_cobro`) ON DELETE CASCADE,
  CONSTRAINT `fk_detalle_tratamiento` FOREIGN KEY (`id_tratamiento`) REFERENCES `TRATAMIENTO` (`id_tratamiento`),
  CONSTRAINT `chk_detalle_cantidad` CHECK (`cantidad` BETWEEN 1 AND 20),
  CONSTRAINT `chk_detalle_precio` CHECK (`precio_unitario` >= 1000 AND `subtotal` = `precio_unitario` * `cantidad`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `PAGO` (
  `id_pago`           INT           NOT NULL AUTO_INCREMENT,
  `id_cobro`          INT           NOT NULL,
  `concepto`          VARCHAR(20)   NOT NULL,
  `metodo`            VARCHAR(20)   NOT NULL,
  `valor`             DECIMAL(12,2) NOT NULL,
  `referencia`        VARCHAR(40)   NULL,
  `fecha`             DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `id_registrado_por` INT           NULL,
  PRIMARY KEY (`id_pago`),
  KEY `idx_pago_cobro` (`id_cobro`),
  KEY `idx_pago_fecha` (`fecha`),
  CONSTRAINT `fk_pago_cobro` FOREIGN KEY (`id_cobro`) REFERENCES `COBRO` (`id_cobro`) ON DELETE CASCADE,
  CONSTRAINT `fk_pago_registrado_por` FOREIGN KEY (`id_registrado_por`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL,
  CONSTRAINT `chk_pago_concepto` CHECK (`concepto` IN ('CONTADO', 'CUOTA_INICIAL', 'ABONO')),
  CONSTRAINT `chk_pago_metodo` CHECK (`metodo` IN ('EFECTIVO', 'TARJETA', 'TRANSFERENCIA')),
  CONSTRAINT `chk_pago_valor` CHECK (`valor` > 0),
  CONSTRAINT `chk_pago_referencia` CHECK (`metodo` = 'EFECTIVO' OR `referencia` IS NOT NULL)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `PLAN_PAGO` (
  `id_plan_pago`        INT              NOT NULL AUTO_INCREMENT,
  `id_cobro`            INT              NOT NULL,
  `cuota_inicial`       DECIMAL(12,2)    NOT NULL DEFAULT 0,
  `numero_cuotas`       TINYINT UNSIGNED NOT NULL,
  `periodicidad`        VARCHAR(20)      NOT NULL,
  `fecha_primera_cuota` DATE             NOT NULL,
  `saldo`               DECIMAL(12,2)    NOT NULL,
  `estado`              VARCHAR(20)      NOT NULL DEFAULT 'VIGENTE',
  `created_at`          DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`          DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_plan_pago`),
  UNIQUE KEY `uq_plan_cobro` (`id_cobro`),
  KEY `idx_plan_estado` (`estado`),
  CONSTRAINT `fk_plan_cobro` FOREIGN KEY (`id_cobro`) REFERENCES `COBRO` (`id_cobro`) ON DELETE CASCADE,
  CONSTRAINT `chk_plan_montos` CHECK (`cuota_inicial` >= 0 AND `saldo` >= 0),
  CONSTRAINT `chk_plan_cuotas` CHECK (`numero_cuotas` BETWEEN 1 AND 36),
  CONSTRAINT `chk_plan_periodicidad` CHECK (`periodicidad` IN ('QUINCENAL', 'MENSUAL')),
  CONSTRAINT `chk_plan_estado` CHECK (`estado` IN ('VIGENTE', 'PAGADO', 'EN_MORA', 'ANULADO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

CREATE TABLE `CUOTA` (
  `id_cuota`          INT              NOT NULL AUTO_INCREMENT,
  `id_plan_pago`      INT              NOT NULL,
  `numero`            TINYINT UNSIGNED NOT NULL,
  `fecha_vencimiento` DATE             NOT NULL,
  `valor`             DECIMAL(12,2)    NOT NULL,
  `valor_pagado`      DECIMAL(12,2)    NOT NULL DEFAULT 0,
  `estado`            VARCHAR(20)      NOT NULL DEFAULT 'PENDIENTE',
  `updated_at`        DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_cuota`),
  UNIQUE KEY `uq_cuota_numero` (`id_plan_pago`, `numero`),
  KEY `idx_cuota_estado_vencimiento` (`estado`, `fecha_vencimiento`),
  CONSTRAINT `fk_cuota_plan` FOREIGN KEY (`id_plan_pago`) REFERENCES `PLAN_PAGO` (`id_plan_pago`) ON DELETE CASCADE,
  CONSTRAINT `chk_cuota_valores` CHECK (`valor` > 0 AND `valor_pagado` >= 0 AND `valor_pagado` <= `valor`),
  CONSTRAINT `chk_cuota_estado` CHECK (`estado` IN ('PENDIENTE', 'PAGADA', 'VENCIDA'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Distribución de cada abono entre las cuotas (RN-21: primero la más antigua; research R-07).
CREATE TABLE `PAGO_CUOTA` (
  `id_pago`  INT           NOT NULL,
  `id_cuota` INT           NOT NULL,
  `valor`    DECIMAL(12,2) NOT NULL,
  PRIMARY KEY (`id_pago`, `id_cuota`),
  KEY `idx_pc_cuota` (`id_cuota`),
  CONSTRAINT `fk_pc_pago` FOREIGN KEY (`id_pago`) REFERENCES `PAGO` (`id_pago`) ON DELETE CASCADE,
  CONSTRAINT `fk_pc_cuota` FOREIGN KEY (`id_cuota`) REFERENCES `CUOTA` (`id_cuota`) ON DELETE CASCADE,
  CONSTRAINT `chk_pc_valor` CHECK (`valor` > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- Spec 009 · Historia clínica (RN-17, RN-18, RN-19 · RNF-SEG-07, RNF-PRI-02/04, RNF-SAF-01/02)
-- La historia, la anamnesis registrada, las evoluciones y el odontograma NUNCA se eliminan ni se
-- sobrescriben desde la API (constitución, reglas del dominio): las correcciones son aclaraciones o
-- registros nuevos que reemplazan al vigente. Sin ON DELETE CASCADE hacia PACIENTE, ESPECIALISTA ni
-- TRATAMIENTO. EVOLUCION.id_cita usa ON DELETE SET NULL: la anotación clínica sobrevive a la cita.
-- ============================================================================

-- Expediente único por paciente con la anamnesis vigente (HU-71 · FR-001).
CREATE TABLE `HISTORIA_CLINICA` (
  `id_historia`                INT          NOT NULL AUTO_INCREMENT,
  `id_paciente`                INT          NOT NULL,
  `fecha_apertura`             DATE         NOT NULL,
  `antecedentes_medicos`       TEXT         NULL,
  `antecedentes_odontologicos` TEXT         NULL,
  `alergias`                   VARCHAR(300) NULL,
  `medicamentos`               VARCHAR(300) NULL,
  `habitos`                    VARCHAR(300) NULL,
  `id_especialista_apertura`   INT          NOT NULL,
  `created_at`                 DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`                 DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_historia`),
  UNIQUE KEY `uq_historia_paciente` (`id_paciente`),
  KEY `idx_historia_especialista` (`id_especialista_apertura`),
  CONSTRAINT `fk_historia_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `PACIENTE` (`id_paciente`) ON UPDATE CASCADE,
  CONSTRAINT `fk_historia_especialista` FOREIGN KEY (`id_especialista_apertura`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Cada apertura o actualización de la anamnesis, con fecha y autor (FR-003). Solo INSERT.
CREATE TABLE `ANAMNESIS_REGISTRO` (
  `id_registro`                INT          NOT NULL AUTO_INCREMENT,
  `id_historia`                INT          NOT NULL,
  `antecedentes_medicos`       TEXT         NULL,
  `antecedentes_odontologicos` TEXT         NULL,
  `alergias`                   VARCHAR(300) NULL,
  `medicamentos`               VARCHAR(300) NULL,
  `habitos`                    VARCHAR(300) NULL,
  `id_especialista`            INT          NOT NULL,
  `created_at`                 DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_registro`),
  KEY `idx_anamnesis_historia` (`id_historia`, `created_at`),
  CONSTRAINT `fk_anamnesis_historia` FOREIGN KEY (`id_historia`) REFERENCES `HISTORIA_CLINICA` (`id_historia`) ON UPDATE CASCADE,
  CONSTRAINT `fk_anamnesis_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Anotación de una atención (HU-72). Inmutable: las correcciones son aclaraciones (es_aclaracion_de, RN-18).
-- codigo_cie10: diagnóstico codificado opcional (guía del equipo; research R-07 de la spec 009).
CREATE TABLE `EVOLUCION` (
  `id_evolucion`     INT          NOT NULL AUTO_INCREMENT,
  `id_historia`      INT          NOT NULL,
  `id_cita`          INT          NULL,
  `id_especialista`  INT          NOT NULL,
  `fecha_hora`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `motivo_consulta`  VARCHAR(300) NOT NULL,
  `diagnostico`      TEXT         NULL,
  `codigo_cie10`     VARCHAR(10)  NULL,
  `procedimiento`    TEXT         NULL,
  `observaciones`    TEXT         NULL,
  `es_aclaracion_de` INT          NULL,
  PRIMARY KEY (`id_evolucion`),
  KEY `idx_evolucion_historia` (`id_historia`, `fecha_hora`),
  KEY `idx_evolucion_cita` (`id_cita`),
  KEY `idx_evolucion_especialista` (`id_especialista`),
  CONSTRAINT `fk_evolucion_historia` FOREIGN KEY (`id_historia`) REFERENCES `HISTORIA_CLINICA` (`id_historia`) ON UPDATE CASCADE,
  CONSTRAINT `fk_evolucion_cita` FOREIGN KEY (`id_cita`) REFERENCES `CITA` (`id_cita`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_evolucion_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE,
  CONSTRAINT `fk_evolucion_aclaracion` FOREIGN KEY (`es_aclaracion_de`) REFERENCES `EVOLUCION` (`id_evolucion`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Estado de cada pieza y superficie con numeración FDI (HU-73). Un nuevo registro deja el anterior
-- con vigente = 0 (historial de la pieza, RN-18). La validez FDI la verifica el servicio (FR-009).
CREATE TABLE `ODONTOGRAMA_REGISTRO` (
  `id_registro`     INT         NOT NULL AUTO_INCREMENT,
  `id_historia`     INT         NOT NULL,
  `pieza`           TINYINT     NOT NULL,
  `superficie`      VARCHAR(20) NOT NULL,
  `hallazgo`        VARCHAR(30) NOT NULL,
  `fecha`           DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `id_especialista` INT         NOT NULL,
  `vigente`         TINYINT(1)  NOT NULL DEFAULT 1,
  PRIMARY KEY (`id_registro`),
  KEY `idx_odontograma_pieza` (`id_historia`, `pieza`, `superficie`, `vigente`),
  CONSTRAINT `fk_odontograma_historia` FOREIGN KEY (`id_historia`) REFERENCES `HISTORIA_CLINICA` (`id_historia`) ON UPDATE CASCADE,
  CONSTRAINT `fk_odontograma_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE,
  CONSTRAINT `chk_odontograma_pieza` CHECK ((`pieza` BETWEEN 11 AND 48) OR (`pieza` BETWEEN 51 AND 85)),
  CONSTRAINT `chk_odontograma_superficie` CHECK (`superficie` IN ('VESTIBULAR', 'LINGUAL', 'MESIAL', 'DISTAL', 'OCLUSAL', 'COMPLETA')),
  CONSTRAINT `chk_odontograma_hallazgo` CHECK (`hallazgo` IN ('SANO', 'CARIES', 'OBTURADO', 'AUSENTE', 'EXTRACCION_INDICADA', 'ENDODONCIA', 'CORONA', 'SELLANTE', 'FRACTURA')),
  CONSTRAINT `chk_odontograma_vigente` CHECK (`vigente` IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Radiografías, fotos y documentos escaneados (HU-74). El archivo vive FUERA de la carpeta pública
-- (ARCHIVOS_CLINICOS_DIR) y solo se sirve por la API a usuarios autorizados (RNF-PRI-04).
CREATE TABLE `ARCHIVO_CLINICO` (
  `id_archivo`      INT          NOT NULL AUTO_INCREMENT,
  `id_historia`     INT          NOT NULL,
  `tipo`            VARCHAR(20)  NOT NULL,
  `descripcion`     VARCHAR(200) NULL,
  `nombre_original` VARCHAR(150) NULL,
  `mime`            VARCHAR(50)  NOT NULL,
  `tamano_bytes`    INT UNSIGNED NOT NULL,
  `ruta_privada`    VARCHAR(255) NOT NULL,
  `fecha`           DATE         NOT NULL,
  `id_subido_por`   INT          NULL,
  `created_at`      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_archivo`),
  UNIQUE KEY `uq_archivo_ruta` (`ruta_privada`),
  KEY `idx_archivo_historia` (`id_historia`, `fecha`),
  CONSTRAINT `fk_archivo_historia` FOREIGN KEY (`id_historia`) REFERENCES `HISTORIA_CLINICA` (`id_historia`) ON UPDATE CASCADE,
  CONSTRAINT `fk_archivo_usuario` FOREIGN KEY (`id_subido_por`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_archivo_tipo` CHECK (`tipo` IN ('PERIAPICAL', 'PANORAMICA', 'BITE_WING', 'FOTO', 'OTRO')),
  CONSTRAINT `chk_archivo_mime` CHECK (`mime` IN ('image/jpeg', 'image/png', 'application/pdf')),
  CONSTRAINT `chk_archivo_tamano` CHECK (`tamano_bytes` BETWEEN 1 AND 10485760)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Plan de tratamiento propuesto (HU-76). total lo calcula el backend.
CREATE TABLE `PLAN_TRATAMIENTO` (
  `id_plan`         INT           NOT NULL AUTO_INCREMENT,
  `id_historia`     INT           NOT NULL,
  `id_especialista` INT           NOT NULL,
  `fecha`           DATE          NOT NULL,
  `estado`          VARCHAR(20)   NOT NULL DEFAULT 'PROPUESTO',
  `total`           DECIMAL(12,2) NOT NULL,
  `created_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`      DATETIME(3)   NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_plan`),
  KEY `idx_plantrat_historia` (`id_historia`, `fecha`),
  CONSTRAINT `fk_plantrat_historia` FOREIGN KEY (`id_historia`) REFERENCES `HISTORIA_CLINICA` (`id_historia`) ON UPDATE CASCADE,
  CONSTRAINT `fk_plantrat_especialista` FOREIGN KEY (`id_especialista`) REFERENCES `ESPECIALISTA` (`id_especialista`) ON UPDATE CASCADE,
  CONSTRAINT `chk_plantrat_estado` CHECK (`estado` IN ('PROPUESTO', 'ACEPTADO', 'EN_CURSO', 'TERMINADO')),
  CONSTRAINT `chk_plantrat_total` CHECK (`total` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Ítems del plan con su precio y avance. Sin ON DELETE hacia TRATAMIENTO (RN-13).
CREATE TABLE `PLAN_TRATAMIENTO_DETALLE` (
  `id_detalle`      INT           NOT NULL AUTO_INCREMENT,
  `id_plan`         INT           NOT NULL,
  `id_tratamiento`  INT           NOT NULL,
  `pieza`           TINYINT       NULL,
  `precio`          DECIMAL(12,2) NOT NULL,
  `realizado`       TINYINT(1)    NOT NULL DEFAULT 0,
  `fecha_realizado` DATETIME(3)   NULL,
  `id_evolucion`    INT           NULL,
  PRIMARY KEY (`id_detalle`),
  KEY `idx_ptd_plan` (`id_plan`),
  KEY `idx_ptd_tratamiento` (`id_tratamiento`),
  CONSTRAINT `fk_ptd_plan` FOREIGN KEY (`id_plan`) REFERENCES `PLAN_TRATAMIENTO` (`id_plan`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_ptd_tratamiento` FOREIGN KEY (`id_tratamiento`) REFERENCES `TRATAMIENTO` (`id_tratamiento`) ON UPDATE CASCADE,
  CONSTRAINT `fk_ptd_evolucion` FOREIGN KEY (`id_evolucion`) REFERENCES `EVOLUCION` (`id_evolucion`) ON UPDATE CASCADE,
  CONSTRAINT `chk_ptd_precio` CHECK (`precio` >= 1000),
  CONSTRAINT `chk_ptd_pieza` CHECK (`pieza` IS NULL OR (`pieza` BETWEEN 11 AND 48) OR (`pieza` BETWEEN 51 AND 85)),
  CONSTRAINT `chk_ptd_realizado` CHECK (`realizado` IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Consentimiento informado aceptado antes de un procedimiento (HU-77 · RN-19). El documento firmado
-- escaneado es un ARCHIVO_CLINICO (tipo OTRO); archivo_url de la spec = /api/v1/archivos-clinicos/:id_archivo.
CREATE TABLE `CONSENTIMIENTO` (
  `id_consentimiento` INT          NOT NULL AUTO_INCREMENT,
  `id_historia`       INT          NOT NULL,
  `id_tratamiento`    INT          NOT NULL,
  `texto_version`     VARCHAR(20)  NOT NULL,
  `aceptado_por`      VARCHAR(100) NOT NULL,
  `fecha_hora`        DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `id_archivo`        INT          NULL,
  `id_registrado_por` INT          NULL,
  PRIMARY KEY (`id_consentimiento`),
  KEY `idx_consentimiento_historia` (`id_historia`, `id_tratamiento`),
  KEY `idx_consentimiento_tratamiento` (`id_tratamiento`),
  CONSTRAINT `fk_consentimiento_historia` FOREIGN KEY (`id_historia`) REFERENCES `HISTORIA_CLINICA` (`id_historia`) ON UPDATE CASCADE,
  CONSTRAINT `fk_consentimiento_tratamiento` FOREIGN KEY (`id_tratamiento`) REFERENCES `TRATAMIENTO` (`id_tratamiento`) ON UPDATE CASCADE,
  CONSTRAINT `fk_consentimiento_archivo` FOREIGN KEY (`id_archivo`) REFERENCES `ARCHIVO_CLINICO` (`id_archivo`) ON UPDATE CASCADE,
  CONSTRAINT `fk_consentimiento_usuario` FOREIGN KEY (`id_registrado_por`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- (pendiente) Tablas de las siguientes specs, en orden de dependencias:
-- 006-pacientes          PACIENTE (ampliación de la ficha mínima)
-- 009-historia-clinica   HISTORIA_CLINICA, CONSULTA, CONSULTA_SERVICIO, ODONTOGRAMA, DIENTE

-- ============================================================================
-- Spec 011 · Insumos (RN-23 · specs/011-insumos/data-model.md)
-- Control básico de existencias. La existencia nunca queda negativa (CHECK + FOR UPDATE en el servicio).
-- La existencia es la suma de las variaciones de sus movimientos (SC-001).
-- ============================================================================

CREATE TABLE `INSUMO` (
  `id_insumo`    INT            NOT NULL AUTO_INCREMENT,
  `nombre`       VARCHAR(60)    NOT NULL,
  `unidad`       VARCHAR(20)    NOT NULL,
  `existencia`   DECIMAL(10,2)  NOT NULL DEFAULT 0,
  `stock_minimo` DECIMAL(10,2)  NOT NULL DEFAULT 5,
  `estado`       VARCHAR(20)    NOT NULL DEFAULT 'ACTIVO',
  `created_at`   DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`   DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_insumo`),
  UNIQUE KEY `uq_insumo_nombre` (`nombre`),
  KEY `idx_insumo_estado_nombre` (`estado`, `nombre`),
  CONSTRAINT `chk_insumo_existencia` CHECK (`existencia` >= 0),               -- RN-23
  CONSTRAINT `chk_insumo_stock_minimo` CHECK (`stock_minimo` >= 0),
  CONSTRAINT `chk_insumo_estado` CHECK (`estado` IN ('ACTIVO', 'INACTIVO'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Entradas, consumos y ajustes. `variacion` lleva el signo (+ entrada, − consumo, ± ajuste); `cantidad` siempre > 0.
-- id_cita sin ON DELETE: solo se asocian citas REALIZADAS, que la spec 008 no permite eliminar.
CREATE TABLE `MOVIMIENTO_INSUMO` (
  `id_movimiento`         INT            NOT NULL AUTO_INCREMENT,
  `id_insumo`             INT            NOT NULL,
  `tipo`                  VARCHAR(10)    NOT NULL,
  `cantidad`              DECIMAL(10,2)  NOT NULL,
  `variacion`             DECIMAL(10,2)  NOT NULL,
  `existencia_resultante` DECIMAL(10,2)  NOT NULL,
  `id_cita`               INT            NULL,
  `observacion`           VARCHAR(200)   NULL,
  `id_usuario`            INT            NULL,
  `fecha`                 DATETIME(3)    NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_movimiento`),
  KEY `idx_movimiento_insumo_fecha` (`id_insumo`, `fecha`),
  KEY `idx_movimiento_tipo_fecha` (`tipo`, `fecha`),
  KEY `idx_movimiento_cita` (`id_cita`),
  CONSTRAINT `fk_movimiento_insumo` FOREIGN KEY (`id_insumo`) REFERENCES `INSUMO` (`id_insumo`) ON UPDATE CASCADE,
  CONSTRAINT `fk_movimiento_cita` FOREIGN KEY (`id_cita`) REFERENCES `CITA` (`id_cita`) ON UPDATE CASCADE,
  CONSTRAINT `fk_movimiento_usuario` FOREIGN KEY (`id_usuario`) REFERENCES `USUARIO` (`id_usuario`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `chk_movimiento_tipo` CHECK (`tipo` IN ('ENTRADA', 'CONSUMO', 'AJUSTE')),
  CONSTRAINT `chk_movimiento_cantidad` CHECK (`cantidad` > 0),
  CONSTRAINT `chk_movimiento_variacion` CHECK (
    (`tipo` = 'ENTRADA' AND `variacion` = `cantidad`) OR
    (`tipo` = 'CONSUMO' AND `variacion` = -`cantidad`) OR
    (`tipo` = 'AJUSTE'  AND ABS(`variacion`) = `cantidad`)),
  CONSTRAINT `chk_movimiento_resultante` CHECK (`existencia_resultante` >= 0),
  CONSTRAINT `chk_movimiento_ajuste_observacion` CHECK (`tipo` <> 'AJUSTE' OR `observacion` IS NOT NULL)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- ============================================================================
-- Spec 006 · Pacientes (RN-10, RN-11 · specs/006-pacientes/data-model.md)
-- Regla de inmutabilidad: USUARIO (002) y PACIENTE (003) NO se alteran. La identidad del paciente
-- sigue en USUARIO; la 006 agrega dos tablas satélite 1:1 con PACIENTE.
-- ON DELETE CASCADE solo hacia las satélites: PACIENTE sigue sin borrarse si tiene citas o cobros.
-- ============================================================================

-- Datos demográficos y de emergencia (HU-42). Sin fila = ficha incompleta (registro en línea, R-07).
CREATE TABLE `PACIENTE_FICHA` (
  `id_paciente`         INT          NOT NULL,
  `fecha_nacimiento`    DATE         NOT NULL,
  `sexo`                VARCHAR(5)   NULL,
  `eps`                 VARCHAR(60)  NOT NULL,
  `contacto_emergencia` VARCHAR(80)  NOT NULL,
  `telefono_emergencia` VARCHAR(13)  NOT NULL,
  `created_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`          DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_paciente`),
  CONSTRAINT `fk_ficha_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `PACIENTE` (`id_paciente`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_ficha_sexo` CHECK (`sexo` IS NULL OR `sexo` IN ('F', 'M', 'OTRO')),
  CONSTRAINT `chk_ficha_telefono_emergencia` CHECK (`telefono_emergencia` REGEXP '^[0-9]{7,13}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- Acudiente del paciente menor de edad (HU-42 esc. 3: «el acudiente y su documento son obligatorios»).
CREATE TABLE `PACIENTE_ACUDIENTE` (
  `id_paciente`      INT          NOT NULL,
  `nombre`           VARCHAR(80)  NOT NULL,
  `tipo_documento`   VARCHAR(3)   NOT NULL,
  `numero_documento` VARCHAR(13)  NOT NULL,
  `parentesco`       VARCHAR(30)  NOT NULL,
  `celular`          VARCHAR(13)  NULL,
  `created_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at`       DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id_paciente`),
  CONSTRAINT `fk_acudiente_paciente` FOREIGN KEY (`id_paciente`) REFERENCES `PACIENTE` (`id_paciente`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `chk_acudiente_tipo_documento` CHECK (`tipo_documento` IN ('CC', 'CE', 'PAS')),
  CONSTRAINT `chk_acudiente_celular` CHECK (`celular` IS NULL OR `celular` REGEXP '^[0-9]{10,13}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
