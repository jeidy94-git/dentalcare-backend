/**
 * Enrutador principal montado en /api/v1.
 * Cada spec registra aquí su enrutador.
 */

const { Router } = require('express');
const { responder } = require('../utils/respuesta');

const router = Router();

// Verificación de que la API está arriba (no consulta la base de datos).
router.get('/health', (req, res) => {
    responder(res, { estado: 'UP', fecha: new Date().toISOString() });
});

// Spec 001 · Roles y permisos
router.use('/roles', require('./rol.routes'));
router.use('/permisos', require('./permiso.routes'));

// Spec 003 · Gestión de acceso (rutas públicas + logout)
router.use('/auth', require('./auth.routes'));

// Spec 002 · Gestión de usuarios
router.use('/usuarios', require('./usuario.routes'));
router.use('/reportes', require('./reporte.routes'));

// Spec 007 · Tratamientos
router.use('/tratamientos', require('./tratamiento.routes'));

// Spec 008 · Citas (+ portales del especialista y del paciente, y disponibilidad)
router.use('/citas', require('./cita.routes'));
router.use('/disponibilidad', require('./disponibilidad.routes'));
router.use('/especialistas', require('./especialista-citas.routes')); // la spec 004 agregará el suyo
router.use('/pacientes', require('./paciente-citas.routes')); //         la spec 006 agregará el suyo

// Spec 010 · Cobros y planes de pago. paciente-cobros va DESPUÉS de paciente-citas (/me/citas antes que /:id/citas).
router.use('/cobros', require('./cobro.routes'));
router.use('/planes-pago', require('./plan-pago.routes'));
router.use('/cuotas', require('./cuota.routes'));
router.use('/pagos', require('./pago.routes'));
router.use('/pacientes', require('./paciente-cobros.routes'));

// Spec 011 · Insumos
router.use('/insumos', require('./insumo.routes'));
// Spec 006 · Pacientes. Va DESPUÉS de paciente-citas y paciente-cobros: maneja /, /me y /:id.
router.use('/pacientes', require('./paciente.routes'));
// Spec 004 · Especialistas. Después de especialista-citas (008): /me/citas y /:id/disponibilidad son de la 008.
router.use('/especialistas', require('./especialista.routes'));

// Spec 005 · Horarios, novedades y asistencia (configura el puerto `agenda` de la 008).
const horario = require('./horario.routes');
router.use('/horarios', horario.horarioRoutes);
router.use('/novedades', horario.novedadRoutes);
router.use('/asistencias', horario.asistenciaRoutes);
router.use('/especialistas', horario.especialistaNovedadesRoutes);

// Spec 009 · Historia clínica (configura el puerto `alertas` de la 008). En /pacientes solo /:id/historia-clinica.
const historia = require('./historia-clinica.routes');
router.use('/pacientes', historia.pacienteHistoriaRoutes);
router.use('/historias-clinicas', historia.historiaRoutes);
router.use('/evoluciones', historia.evolucionRoutes);
router.use('/archivos-clinicos', historia.archivoRoutes);
router.use('/planes-tratamiento', historia.planRoutes);

// Spec 012 · Tablero de indicadores
router.use('/indicadores', require('./indicador.routes'));

module.exports = router;
