-- ============================================================================
-- DentalCare · Datos semilla
-- ----------------------------------------------------------------------------
-- Entregable C9. Ejecutar DESPUÉS de schema.sql y sobre la misma base.
-- Constitución (principio VI): al menos 5 registros realistas por recurso
-- y un usuario por rol (Administrador, Recepcionista, Especialista, Paciente).
-- Contraseñas SIEMPRE como hash bcrypt (costo >= 10), nunca en texto plano.
--
-- Cada spec agrega aquí sus datos en su rama feature/ (ver CAMBIOS.md).
--
-- Uso:  mysql -u root -p dentalcare_dev < seed.sql
-- ============================================================================

SET NAMES utf8mb4;

-- ============================================================================
-- Spec 001 · Roles y permisos
-- ============================================================================

-- Roles base (es_base = 1, RN-01) + un rol no base sin usuarios para la demo.
INSERT INTO `ROL` (`id_rol`, `nombre_rol`, `descripcion`, `es_base`, `estado`) VALUES
(1, 'ADMINISTRADOR', 'Acceso total al sistema',             1, 'ACTIVO'),
(2, 'RECEPCIONISTA', 'Gestión de citas, pacientes y cobros', 1, 'ACTIVO'),
(3, 'ESPECIALISTA',  'Atención clínica y odontograma',       1, 'ACTIVO'),
(4, 'PACIENTE',      'Acceso al portal del paciente',        1, 'ACTIVO'),
(5, 'AUXILIAR',      'Apoyo clínico en consultorio',         0, 'ACTIVO');

-- Catálogo modulo.accion (research R-01): 10 módulos × 5 acciones + cobros.anular + tablero.ver = 52.
INSERT INTO `PERMISO` (`id_permiso`, `modulo`, `accion`, `nombre`, `descripcion`) VALUES
( 1, 'roles',             'ver',            'roles.ver',                 'Ver roles'),
( 2, 'roles',             'crear',          'roles.crear',               'Crear roles'),
( 3, 'roles',             'editar',         'roles.editar',              'Editar roles'),
( 4, 'roles',             'cambiar_estado', 'roles.cambiar_estado',      'Cambiar el estado de roles'),
( 5, 'roles',             'eliminar',       'roles.eliminar',            'Eliminar roles'),
( 6, 'usuarios',          'ver',            'usuarios.ver',              'Ver usuarios'),
( 7, 'usuarios',          'crear',          'usuarios.crear',            'Crear usuarios'),
( 8, 'usuarios',          'editar',         'usuarios.editar',           'Editar usuarios'),
( 9, 'usuarios',          'cambiar_estado', 'usuarios.cambiar_estado',   'Cambiar el estado de usuarios'),
(10, 'usuarios',          'eliminar',       'usuarios.eliminar',         'Eliminar usuarios'),
(11, 'especialistas',     'ver',            'especialistas.ver',         'Ver especialistas'),
(12, 'especialistas',     'crear',          'especialistas.crear',       'Crear especialistas'),
(13, 'especialistas',     'editar',         'especialistas.editar',      'Editar especialistas'),
(14, 'especialistas',     'cambiar_estado', 'especialistas.cambiar_estado', 'Cambiar el estado de especialistas'),
(15, 'especialistas',     'eliminar',       'especialistas.eliminar',    'Eliminar especialistas'),
(16, 'horarios',          'ver',            'horarios.ver',              'Ver horarios y novedades'),
(17, 'horarios',          'crear',          'horarios.crear',            'Crear horarios y novedades'),
(18, 'horarios',          'editar',         'horarios.editar',           'Editar horarios y novedades'),
(19, 'horarios',          'cambiar_estado', 'horarios.cambiar_estado',   'Cambiar el estado de horarios y novedades'),
(20, 'horarios',          'eliminar',       'horarios.eliminar',         'Eliminar horarios y novedades'),
(21, 'pacientes',         'ver',            'pacientes.ver',             'Ver pacientes'),
(22, 'pacientes',         'crear',          'pacientes.crear',           'Crear pacientes'),
(23, 'pacientes',         'editar',         'pacientes.editar',          'Editar pacientes'),
(24, 'pacientes',         'cambiar_estado', 'pacientes.cambiar_estado',  'Cambiar el estado de pacientes'),
(25, 'pacientes',         'eliminar',       'pacientes.eliminar',        'Eliminar pacientes'),
(26, 'tratamientos',      'ver',            'tratamientos.ver',          'Ver tratamientos'),
(27, 'tratamientos',      'crear',          'tratamientos.crear',        'Crear tratamientos'),
(28, 'tratamientos',      'editar',         'tratamientos.editar',       'Editar tratamientos'),
(29, 'tratamientos',      'cambiar_estado', 'tratamientos.cambiar_estado', 'Cambiar el estado de tratamientos'),
(30, 'tratamientos',      'eliminar',       'tratamientos.eliminar',     'Eliminar tratamientos'),
(31, 'citas',             'ver',            'citas.ver',                 'Ver citas'),
(32, 'citas',             'crear',          'citas.crear',               'Crear citas'),
(33, 'citas',             'editar',         'citas.editar',              'Editar citas'),
(34, 'citas',             'cambiar_estado', 'citas.cambiar_estado',      'Cambiar el estado de citas'),
(35, 'citas',             'eliminar',       'citas.eliminar',            'Eliminar citas'),
(36, 'historia-clinica',  'ver',            'historia-clinica.ver',      'Ver historias clínicas'),
(37, 'historia-clinica',  'crear',          'historia-clinica.crear',    'Crear historias clínicas'),
(38, 'historia-clinica',  'editar',         'historia-clinica.editar',   'Editar historias clínicas'),
(39, 'historia-clinica',  'cambiar_estado', 'historia-clinica.cambiar_estado', 'Cambiar el estado de historias clínicas'),
(40, 'historia-clinica',  'eliminar',       'historia-clinica.eliminar', 'Eliminar historias clínicas'),
(41, 'cobros',            'ver',            'cobros.ver',                'Ver cobros y pagos'),
(42, 'cobros',            'crear',          'cobros.crear',              'Crear cobros y pagos'),
(43, 'cobros',            'editar',         'cobros.editar',             'Editar cobros y pagos'),
(44, 'cobros',            'cambiar_estado', 'cobros.cambiar_estado',     'Cambiar el estado de cobros y pagos'),
(45, 'cobros',            'eliminar',       'cobros.eliminar',           'Eliminar cobros y pagos'),
(46, 'insumos',           'ver',            'insumos.ver',               'Ver insumos'),
(47, 'insumos',           'crear',          'insumos.crear',             'Crear insumos'),
(48, 'insumos',           'editar',         'insumos.editar',            'Editar insumos'),
(49, 'insumos',           'cambiar_estado', 'insumos.cambiar_estado',    'Cambiar el estado de insumos'),
(50, 'insumos',           'eliminar',       'insumos.eliminar',          'Eliminar insumos'),
(51, 'cobros',            'anular',         'cobros.anular',             'Anular cobros y pagos'),
(52, 'tablero',           'ver',            'tablero.ver',               'Ver el tablero de indicadores');

-- Asignación de transición desde los permisos de la BD v2 (research R-02).
-- Cada spec la confirma al implementar su módulo. Todo rol tiene al menos un permiso (RN-02).

-- ADMINISTRADOR: todo el catálogo (incluye roles.*, protegidos por RN-25).
INSERT INTO `ROL_PERMISO` (`id_rol`, `id_permiso`)
SELECT 1, `id_permiso` FROM `PERMISO`;

-- RECEPCIONISTA
INSERT INTO `ROL_PERMISO` (`id_rol`, `id_permiso`)
SELECT 2, `id_permiso` FROM `PERMISO` WHERE `nombre` IN (
  'citas.ver', 'citas.crear', 'citas.cambiar_estado',
  'cobros.ver', 'cobros.crear',
  'pacientes.ver', 'pacientes.crear', 'pacientes.editar', 'pacientes.cambiar_estado',
  'horarios.ver', 'horarios.crear',
  -- Spec 005 (HU-33): la recepción ajusta e inactiva franjas de horario.
  'horarios.editar', 'horarios.cambiar_estado',
  -- Spec 002 (HU-12 a HU-16): el Recepcionista consulta, edita y cambia el estado de usuarios.
  'usuarios.ver', 'usuarios.editar', 'usuarios.cambiar_estado',
  -- Spec 008 (HU-60, HU-63): la recepción edita citas y sus tratamientos.
  'citas.editar',
  -- Spec 007 (HU-54, HU-55): el Recepcionista consulta el catálogo de tratamientos.
  'tratamientos.ver'
);

-- ESPECIALISTA
INSERT INTO `ROL_PERMISO` (`id_rol`, `id_permiso`)
SELECT 3, `id_permiso` FROM `PERMISO` WHERE `nombre` IN (
  'citas.ver', 'citas.crear', 'citas.cambiar_estado',
  'historia-clinica.ver', 'historia-clinica.crear',
  'horarios.ver', 'horarios.crear'
);

-- PACIENTE
INSERT INTO `ROL_PERMISO` (`id_rol`, `id_permiso`)
SELECT 4, `id_permiso` FROM `PERMISO` WHERE `nombre` IN (
  'citas.ver', 'citas.crear', 'citas.cambiar_estado'
);

-- AUXILIAR (rol de demostración, no base)
INSERT INTO `ROL_PERMISO` (`id_rol`, `id_permiso`)
SELECT 5, `id_permiso` FROM `PERMISO` WHERE `nombre` IN (
  'citas.ver', 'pacientes.ver'
);

-- ============================================================================
-- Spec 002 · Gestión de usuarios
-- ============================================================================

-- Usuarios con sus datos personales (al menos uno por rol): datos de PERSONAL y PACIENTE
-- de la v2 y sus hashes bcrypt. Sofía López queda INACTIVA para la demo de eliminación (HU-17).
-- Contraseñas de demo (spec 003, research R-10): Admin2026* (administrador), Recepcion2026* (recepción),
-- Especialista2026* (especialistas) y Paciente2026* (pacientes). Solo para demostración.
INSERT INTO `USUARIO` (`id_usuario`, `id_rol`, `nombre`, `apellido`, `correo`, `tipo_documento`, `numero_documento`, `celular`, `direccion`, `ciudad`, `contrasena_hash`, `estado`) VALUES
( 1, 1, 'Laura', 'Gómez', 'admin@dentalcare.com', 'CC', '1010101001', '3009990001', 'Carrera 50 # 49-20', 'Rionegro', '$2a$10$QUOB1imQipamM.ht3H2rV.Jw4ywM8z81947SjJHnnBAsjwtppK80.', 'ACTIVO'),
( 2, 2, 'Carlos', 'Pérez', 'recepcion@dentalcare.com', 'CC', '1010101002', '3009990002', 'Calle 47 # 52-15', 'Rionegro', '$2b$10$PNblrROtlhP1Rj.kgneZQ.Ac7rhv.657yWWnAy.rM39Mnajl7RqGG', 'ACTIVO'),
( 3, 3, 'Roberto', 'Martínez', 'dr.roberto@dentalcare.com', 'CC', '1010101003', '3009990003', 'Carrera 48 # 45-30', 'Rionegro', '$2b$10$R98yG2R1eQ3v/QcF9rCbz.aWLkAZPTf5W0tVYG/LtuOt6r05FL55u', 'ACTIVO'),
( 4, 3, 'Sofía', 'López', 'dra.sofia@dentalcare.com', 'CC', '1010101004', '3009990004', 'Calle 43 # 55-08', 'Rionegro', '$2b$10$z.ogUUqcooIzqmFearAEfOV/4pOjviNU8sOtLOse4mapniW6MmlIC', 'INACTIVO'),
(16, 4, 'Andrés', 'Galvis', 'andres.galvis@gmail.com', 'CC', '1036000101', '3001110001', 'Calle 10 # 43-12', 'Rionegro', '$2b$10$XZDEpXklnUrkNKfUIWL4pO5Zc2cK5kAjCOTJimQoj5olaYiRaFQ5m', 'ACTIVO'),
(17, 4, 'Carolina', 'Villa', 'carolina.villa@hotmail.com', 'CC', '1036000102', '3001110002', 'Carrera 70 # 32-45', 'Rionegro', '$2b$10$jB92jEm8vmh3.2T5tZHYU.JmYPVZ7s3hIUpcpzhQY9.bLwBJM08B.', 'ACTIVO');

-- ============================================================================
-- Spec 003 · Gestión de acceso
-- ============================================================================

-- Fichas mínimas de los pacientes semilla, con la autorización de datos sensibles (Ley 1581).
INSERT INTO `PACIENTE` (`id_paciente`, `id_usuario`, `autoriza_datos_sensibles`, `fecha_autorizacion`, `estado`) VALUES
(1, 16, 1, '2026-09-11 17:40:31.000', 'ACTIVO'),
(2, 17, 1, '2026-09-11 17:40:31.000', 'ACTIVO');

-- ============================================================================
-- Spec 007 · Tratamientos
-- ============================================================================

-- Los 5 servicios de la v2 (tabla SERVICIO) con duraciones de demostración, y uno inactivo (HU-52, HU-54).
INSERT INTO `TRATAMIENTO` (`id_tratamiento`, `nombre`, `descripcion`, `precio`, `duracion_min`, `estado`) VALUES
(1, 'Valoración general',            'Consulta inicial y diagnóstico',               50000.00,  30, 'ACTIVO'),
(2, 'Limpieza dental profunda',      'Profilaxis y detartraje',                     120000.00,  45, 'ACTIVO'),
(3, 'Resina estética',               'Obturación en resina fotocurable',             90000.00,  45, 'ACTIVO'),
(4, 'Tratamiento de conducto',       'Endodoncia unirradicular',                    350000.00,  90, 'ACTIVO'),
(5, 'Diseño de sonrisa',             'Carillas estéticas',                         1500000.00, 120, 'ACTIVO'),
(6, 'Blanqueamiento en consultorio', 'Blanqueamiento dental con lámpara LED',       450000.00,  60, 'INACTIVO');

-- ============================================================================
-- Spec 008 · Citas  (+ datos mínimos de las specs 004 y 005, que ellas reemplazan al fusionar)
-- ============================================================================

-- Especialista: Roberto Martínez (usuario 3). Solo él, para no amarrar a otros usuarios que las
-- pruebas de la spec 002 inactivan o eliminan.
INSERT INTO `ESPECIALISTA` (`id_especialista`, `id_usuario`, `estado`) VALUES (1, 3, 'ACTIVO');

-- Spec 004: datos profesionales de Roberto. No se agregan especialistas con usuarios nuevos: las pruebas
-- de la spec 002 cuentan los usuarios de la semilla (reporte HU-19) y eliminan a Sofía (usuario 4), que no
-- puede quedar referenciada por ESPECIALISTA (research R-06 de la spec 004).
UPDATE `ESPECIALISTA`
   SET `tipo` = 'ODONTOLOGO', `especialidad` = 'Endodoncia', `registro_profesional` = 'RP-05-123456',
       `fecha_nacimiento` = '1984-03-15', `fecha_contrato` = '2019-02-01', `color_agenda` = '#0F766E'
 WHERE `id_especialista` = 1;

-- Horario de Roberto: lunes a viernes de 08:00 a 12:00 y de 14:00 a 18:00.
INSERT INTO `HORARIO` (`id_horario`, `id_especialista`, `dia_semana`, `hora_inicio`, `hora_fin`, `consultorio`, `estado`) VALUES
( 1, 1, 1, '08:00', '12:00', 'Consultorio 1', 'ACTIVO'), ( 2, 1, 1, '14:00', '18:00', 'Consultorio 1', 'ACTIVO'),
( 3, 1, 2, '08:00', '12:00', 'Consultorio 1', 'ACTIVO'), ( 4, 1, 2, '14:00', '18:00', 'Consultorio 1', 'ACTIVO'),
( 5, 1, 3, '08:00', '12:00', 'Consultorio 1', 'ACTIVO'), ( 6, 1, 3, '14:00', '18:00', 'Consultorio 1', 'ACTIVO'),
( 7, 1, 4, '08:00', '12:00', 'Consultorio 1', 'ACTIVO'), ( 8, 1, 4, '14:00', '18:00', 'Consultorio 1', 'ACTIVO'),
( 9, 1, 5, '08:00', '12:00', 'Consultorio 1', 'ACTIVO'), (10, 1, 5, '14:00', '18:00', 'Consultorio 1', 'ACTIVO');

-- Novedad vigente: el viernes 2026-12-04 Roberto solo atiende de 08:00 a 11:00.
INSERT INTO `NOVEDAD` (`id_novedad`, `id_especialista`, `fecha`, `hora_entrada`, `hora_salida`, `motivo`, `estado`) VALUES
(1, 1, '2026-12-04', '08:00', '11:00', 'Capacitación en la tarde', 'VIGENTE');

-- Spec 005: novedades pasadas (TERMINADA y CANCELADA, no cambian la agenda) y asistencia de Roberto en la
-- semana del 23 al 27 de noviembre de 2026 (una llegada con 20 minutos de retraso y sin registro el viernes).
INSERT INTO `NOVEDAD` (`id_novedad`, `id_especialista`, `fecha`, `hora_entrada`, `hora_salida`, `motivo`, `estado`) VALUES
(2, 1, '2026-11-13', '13:00', '18:00', 'Cita médica personal en la mañana', 'TERMINADA'),
(3, 1, '2026-11-06', '08:00', '12:00', 'Congreso de endodoncia (aplazado)',  'CANCELADA'),
(4, 1, '2026-10-30', '10:00', '16:00', 'Diligencia bancaria',                'TERMINADA'),
(5, 1, '2026-10-23', '08:00', '13:00', 'Capacitación en bioseguridad',       'TERMINADA');

INSERT INTO `ASISTENCIA` (`id_asistencia`, `id_especialista`, `fecha`, `hora_llegada`, `hora_salida`, `minutos_retraso`, `observacion`, `id_registrado_por`) VALUES
(1, 1, '2026-11-23', '07:55', '18:02', 0,  NULL,                  2),
(2, 1, '2026-11-24', '08:20', '18:00', 20, 'Trancón en la vía',   2),
(3, 1, '2026-11-25', '07:58', '17:55', 0,  NULL,                  3),
(4, 1, '2026-11-26', '08:05', '18:10', 0,  NULL,                  2),
(5, 1, '2026-11-20', '08:00', '18:00', 0,  NULL,                  2);

-- Citas de demostración (pacientes 1 = Andrés y 2 = Carolina). Pendientes en diciembre de 2026 sin el
-- festivo del 8; realizada y cancelada en noviembre. Ninguna usa el tratamiento 6.
INSERT INTO `CITA` (`id_cita`, `id_paciente`, `id_especialista`, `fecha`, `hora_inicio`, `hora_fin`, `descripcion`, `estado`, `motivo_cancelacion`, `origen`, `recordatorio_enviado`) VALUES
(1, 1, 1, '2026-12-01', '09:00', '09:45', 'Limpieza semestral',         'PENDIENTE', NULL, 'RECEPCION', 0),
(2, 2, 1, '2026-12-02', '10:00', '10:45', 'Resina en molar superior',   'PENDIENTE', NULL, 'PACIENTE',  0),
(3, 1, 1, '2026-12-07', '14:00', '15:30', 'Endodoncia, segunda sesión', 'PENDIENTE', NULL, 'RECEPCION', 0),
(4, 2, 1, '2026-12-10', '08:00', '08:30', 'Valoración de control',      'PENDIENTE', NULL, 'RECEPCION', 0),
(5, 1, 1, '2026-11-20', '09:00', '09:30', 'Valoración inicial',         'REALIZADA', NULL, 'RECEPCION', 1),
(6, 2, 1, '2026-11-23', '15:00', '15:45', 'Limpieza',                   'CANCELADA', 'La paciente reprogramará más adelante', 'PACIENTE', 0);

INSERT INTO `CITA_TRATAMIENTO` (`id_cita`, `id_tratamiento`, `precio`) VALUES
(1, 2, 120000.00), (2, 3, 90000.00), (3, 4, 350000.00), (4, 1, 50000.00), (5, 1, 50000.00), (6, 2, 120000.00);

-- ============================================================================
-- Spec 010 · Cobros y planes de pago
-- ============================================================================

-- 5 cobros (data-model.md). Ninguno usa los tratamientos 2 ni 6 (pruebas de la spec 007) y solo se
-- cobra la cita 5 (REALIZADA); la cita 6 (cancelada) queda libre para la prueba de eliminación de la 008.
INSERT INTO `COBRO` (`id_cobro`, `numero`, `id_paciente`, `id_cita`, `estado`, `fecha`, `subtotal`, `descuento`, `total`, `forma_pago`, `motivo_anulacion`, `anulado_por`, `anulado_en`, `id_registrado_por`) VALUES
(1, 'CB-000001', 1, 5,    'PAGADO',    '2026-11-20 10:00:00.000',   50000.00,     0.00,   50000.00, 'CONTADO',   NULL, NULL, NULL, 2),
(2, 'CB-000002', 2, NULL, 'PAGADO',    '2026-11-05 16:30:00.000',  180000.00, 10000.00,  170000.00, 'CONTADO',   NULL, NULL, NULL, 2),
(3, 'CB-000003', 1, NULL, 'PENDIENTE', '2026-10-15 11:00:00.000', 2430000.00, 30000.00, 2400000.00, 'PLAN_PAGO', NULL, NULL, NULL, 2),
(4, 'CB-000004', 2, NULL, 'PENDIENTE', '2026-10-26 09:15:00.000',  350000.00,     0.00,  350000.00, 'PLAN_PAGO', NULL, NULL, NULL, 2),
(5, 'CB-000005', 1, NULL, 'ANULADO',   '2026-11-20 10:05:00.000',   50000.00,     0.00,   50000.00, 'CONTADO',   'Cobro duplicado de la valoración', 1, '2026-11-20 11:00:00.000', 2);

INSERT INTO `COBRO_DETALLE` (`id_cobro`, `id_tratamiento`, `cantidad`, `precio_unitario`, `subtotal`) VALUES
(1, 1, 1,   50000.00,   50000.00),
(2, 3, 2,   90000.00,  180000.00),
(3, 5, 1, 1500000.00, 1500000.00), (3, 4, 2, 350000.00, 700000.00), (3, 3, 2, 90000.00, 180000.00), (3, 1, 1, 50000.00, 50000.00),
(4, 4, 1,  350000.00,  350000.00),
(5, 1, 1,   50000.00,   50000.00);

-- CB-000003: el ejemplo de HU-86 (2.400.000, inicial 400.000, 4 cuotas mensuales de 500.000; la 1 ya pagada).
-- CB-000004: plan quincenal con dos cuotas vencidas -> EN_MORA (HU-88).
INSERT INTO `PLAN_PAGO` (`id_plan_pago`, `id_cobro`, `cuota_inicial`, `numero_cuotas`, `periodicidad`, `fecha_primera_cuota`, `saldo`, `estado`) VALUES
(1, 3, 400000.00, 4, 'MENSUAL',   '2026-11-15', 1500000.00, 'VIGENTE'),
(2, 4,  50000.00, 3, 'QUINCENAL', '2026-11-10',  300000.00, 'EN_MORA');

INSERT INTO `CUOTA` (`id_cuota`, `id_plan_pago`, `numero`, `fecha_vencimiento`, `valor`, `valor_pagado`, `estado`) VALUES
(1, 1, 1, '2026-11-15', 500000.00, 500000.00, 'PAGADA'),
(2, 1, 2, '2026-12-15', 500000.00,      0.00, 'PENDIENTE'),
(3, 1, 3, '2027-01-15', 500000.00,      0.00, 'PENDIENTE'),
(4, 1, 4, '2027-02-15', 500000.00,      0.00, 'PENDIENTE'),
(5, 2, 1, '2026-11-10', 100000.00,      0.00, 'VENCIDA'),
(6, 2, 2, '2026-11-25', 100000.00,      0.00, 'VENCIDA'),
(7, 2, 3, '2026-12-10', 100000.00,      0.00, 'PENDIENTE');

-- CB-000002 se pagó con dos métodos (caso límite de la spec).
INSERT INTO `PAGO` (`id_pago`, `id_cobro`, `concepto`, `metodo`, `valor`, `referencia`, `fecha`, `id_registrado_por`) VALUES
(1, 1, 'CONTADO',       'EFECTIVO',       50000.00, NULL,           '2026-11-20 10:00:00.000', 2),
(2, 2, 'CONTADO',       'EFECTIVO',       70000.00, NULL,           '2026-11-05 16:30:00.000', 2),
(3, 2, 'CONTADO',       'TARJETA',       100000.00, 'VOUCHER-4471', '2026-11-05 16:30:00.000', 2),
(4, 3, 'CUOTA_INICIAL', 'EFECTIVO',      400000.00, NULL,           '2026-10-15 11:00:00.000', 2),
(5, 3, 'ABONO',         'TRANSFERENCIA', 500000.00, 'TRF-88120',    '2026-11-14 15:20:00.000', 2),
(6, 4, 'CUOTA_INICIAL', 'EFECTIVO',       50000.00, NULL,           '2026-10-26 09:15:00.000', 2),
(7, 5, 'CONTADO',       'EFECTIVO',       50000.00, NULL,           '2026-11-20 10:05:00.000', 2);

INSERT INTO `PAGO_CUOTA` (`id_pago`, `id_cuota`, `valor`) VALUES (5, 1, 500000.00);

INSERT INTO `CONSECUTIVO` (`nombre`, `valor`) VALUES ('COBRO', 5);

-- ============================================================================
-- Spec 009 · Historia clínica
-- ============================================================================

-- Tratamientos que exigen consentimiento informado (HU-77, RN-19): endodoncia y diseño de sonrisa.
UPDATE `TRATAMIENTO` SET `requiere_consentimiento` = 1 WHERE `id_tratamiento` IN (4, 5);

-- Historias de Andrés (paciente 1, sin alergias: las pruebas de la 008 esperan alertas vacías en sus citas)
-- y de Carolina (paciente 2, alérgica a la penicilina y al látex: demo de RNF-SAF-01). Las abrió Roberto.
INSERT INTO `HISTORIA_CLINICA` (`id_historia`, `id_paciente`, `fecha_apertura`, `antecedentes_medicos`, `antecedentes_odontologicos`, `alergias`, `medicamentos`, `habitos`, `id_especialista_apertura`) VALUES
(1, 1, '2026-11-20', 'Hipertensión arterial controlada', 'Ortodoncia en la adolescencia; última limpieza hace 2 años', NULL, 'Losartán 50 mg diario', 'Bruxismo nocturno; café 3 tazas al día', 1),
(2, 2, '2026-11-23', 'Sin antecedentes de importancia', 'Sensibilidad dental al frío', 'Penicilina; látex', NULL, 'No fuma', 1);

INSERT INTO `ANAMNESIS_REGISTRO` (`id_registro`, `id_historia`, `antecedentes_medicos`, `antecedentes_odontologicos`, `alergias`, `medicamentos`, `habitos`, `id_especialista`, `created_at`) VALUES
(1, 1, 'Hipertensión arterial controlada', 'Ortodoncia en la adolescencia; última limpieza hace 2 años', NULL, 'Losartán 50 mg diario', 'Bruxismo nocturno; café 3 tazas al día', 1, '2026-11-20 09:05:00.000'),
(2, 2, 'Sin antecedentes de importancia', 'Sensibilidad dental al frío', 'Penicilina; látex', NULL, 'No fuma', 1, '2026-11-23 15:05:00.000');

-- Evolución de la cita 5 (valoración inicial, REALIZADA) con una aclaración posterior (RN-18).
INSERT INTO `EVOLUCION` (`id_evolucion`, `id_historia`, `id_cita`, `id_especialista`, `fecha_hora`, `motivo_consulta`, `diagnostico`, `codigo_cie10`, `procedimiento`, `observaciones`, `es_aclaracion_de`) VALUES
(1, 1, 5, 1, '2026-11-20 09:28:00.000', 'Valoración inicial y dolor en molar inferior izquierdo', 'Caries de dentina en la pieza 36', 'K02.1', 'Examen clínico, radiografía periapical y profilaxis', 'Se propone obturación de la 36', NULL),
(2, 1, NULL, 1, '2026-11-20 10:15:00.000', 'Aclaración de la evolución 1', NULL, NULL, NULL, 'La caries compromete la superficie oclusal; no hay compromiso pulpar', 1);

-- Odontograma de Andrés: la 36 pasó de caries a obturada (el registro anterior queda en el historial).
INSERT INTO `ODONTOGRAMA_REGISTRO` (`id_registro`, `id_historia`, `pieza`, `superficie`, `hallazgo`, `fecha`, `id_especialista`, `vigente`) VALUES
(1, 1, 36, 'OCLUSAL',  'CARIES',     '2026-11-20 09:20:00.000', 1, 0),
(2, 1, 36, 'OCLUSAL',  'OBTURADO',   '2026-11-20 09:25:00.000', 1, 1),
(3, 1, 18, 'COMPLETA', 'AUSENTE',    '2026-11-20 09:21:00.000', 1, 1),
(4, 1, 46, 'COMPLETA', 'ENDODONCIA', '2026-11-20 09:22:00.000', 1, 1),
(5, 1, 11, 'VESTIBULAR', 'FRACTURA', '2026-11-20 09:23:00.000', 1, 1),
(6, 2, 26, 'OCLUSAL',  'SELLANTE',   '2026-11-23 15:10:00.000', 1, 1);
