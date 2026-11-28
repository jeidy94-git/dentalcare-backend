-- ============================================================================
-- DentalCare · Esquema de la base de datos (solo estructura, sin datos)
-- ----------------------------------------------------------------------------
-- Entregable C9. Motor: MySQL 8 · InnoDB · utf8mb4.
-- Convenciones (constitución, principio IV): snake_case, PK id_<entidad>,
-- FK con integridad referencial, UNIQUE según la spec, created_at/updated_at.
--
-- Cada spec agrega aquí SUS tablas en su rama feature/ y registra el cambio
-- en CAMBIOS.md. Fuente de partida: SRS/dentalCareBd.sql (estructura + datos).
--
-- Uso:  mysql -u root -p < schema.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `dentalcare_bd`
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;
USE `dentalcare_bd`;
SET NAMES utf8mb4;

-- (pendiente) Tablas por spec, en orden de dependencias:
-- 001-roles-permisos     ROL, PERMISO, ROL_PERMISO
-- 002-gestion-usuarios   USUARIO, PERSONAL
-- 003-gestion-acceso     PASSWORD_RESET, LOG_AUDITORIA
-- 004-especialistas      ESPECIALISTA
-- 005-horarios-novedades HORARIO, NOVEDAD_OPERATIVA
-- 006-pacientes          PACIENTE
-- 007-tratamientos       SERVICIO
-- 008-citas              CITA
-- 009-historia-clinica   HISTORIA_CLINICA, CONSULTA, CONSULTA_SERVICIO, ODONTOGRAMA, DIENTE
-- 010-cobros-pagos       VENTA, PAGO_VENTA, METODO_PAGO
