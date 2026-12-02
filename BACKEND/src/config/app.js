/**
 * Configuración de la aplicación Express (sin levantar el servidor).
 * Orden: middlewares globales -> rutas /api/v1 -> 404 -> manejador central de errores.
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const { responder } = require('../utils/respuesta');
const noEncontrado = require('../middlewares/noEncontrado');
const manejarErrores = require('../middlewares/manejarErrores');

const app = express();

// Cabeceras HTTP de seguridad (constitución, principio III).
app.use(helmet());

// CORS restringido a los orígenes de CORS_ORIGIN (separados por coma). Sin valor: se permite cualquiera (desarrollo).
const origenes = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
app.use(cors({ origin: origenes.length ? origenes : true }));

// Logs HTTP (se silencian durante las pruebas).
if (process.env.NODE_ENV !== 'test') {
    app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
}

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// Verificación de que la API está arriba (no consulta la base de datos).
app.get('/api/v1/health', (req, res) => {
    responder(res, { estado: 'UP', fecha: new Date().toISOString() });
});

// Spec 001 · Roles y permisos
app.use('/api/v1/roles', require('../routes/rol.routes'));
app.use('/api/v1/permisos', require('../routes/permiso.routes'));

// Spec 003 · Gestión de acceso (rutas públicas + logout)
app.use('/api/v1/auth', require('../routes/auth.routes'));

// Spec 002 · Gestión de usuarios y reportes
app.use('/api/v1/usuarios', require('../routes/usuario.routes'));
app.use('/api/v1/reportes', require('../routes/reporte.routes'));

// Spec 007 · Tratamientos
app.use('/api/v1/tratamientos', require('../routes/tratamiento.routes'));

// Spec 008 + Spec 013 · Citas, disponibilidad y festivos Nager.Date (GET /api/v1/citas/festivos, errores 502/503/504)
app.use('/api/v1/citas', require('../routes/cita.routes'));
app.use('/api/v1/disponibilidad', require('../routes/disponibilidad.routes'));
app.use('/api/v1/especialistas', require('../routes/especialista-citas.routes'));
app.use('/api/v1/pacientes', require('../routes/paciente-citas.routes'));

// Spec 010 · Cobros y planes de pago (paciente-cobros antes que paciente.routes: /me/citas antes que /:id/citas).
app.use('/api/v1/cobros', require('../routes/cobro.routes'));
app.use('/api/v1/planes-pago', require('../routes/plan-pago.routes'));
app.use('/api/v1/cuotas', require('../routes/cuota.routes'));
app.use('/api/v1/pagos', require('../routes/pago.routes'));
app.use('/api/v1/pacientes', require('../routes/paciente-cobros.routes'));

// Spec 011 · Insumos
app.use('/api/v1/insumos', require('../routes/insumo.routes'));

// Spec 006 · Pacientes (después de paciente-citas y paciente-cobros: maneja /, /me y /:id).
app.use('/api/v1/pacientes', require('../routes/paciente.routes'));

// Spec 004 · Especialistas (después de especialista-citas: /me/citas y /:id/disponibilidad son de la 008).
app.use('/api/v1/especialistas', require('../routes/especialista.routes'));

// Spec 005 · Horarios, novedades y asistencia (puerto `agenda` de la 008).
const horario = require('../routes/horario.routes');
app.use('/api/v1/horarios', horario.horarioRoutes);
app.use('/api/v1/novedades', horario.novedadRoutes);
app.use('/api/v1/asistencias', horario.asistenciaRoutes);
app.use('/api/v1/especialistas', horario.especialistaNovedadesRoutes);

// Spec 009 · Historia clínica (puerto `alertas` de la 008; en /pacientes solo /:id/historia-clinica).
const historia = require('../routes/historia-clinica.routes');
app.use('/api/v1/pacientes', historia.pacienteHistoriaRoutes);
app.use('/api/v1/historias-clinicas', historia.historiaRoutes);
app.use('/api/v1/evoluciones', historia.evolucionRoutes);
app.use('/api/v1/archivos-clinicos', historia.archivoRoutes);
app.use('/api/v1/planes-tratamiento', historia.planRoutes);

// Spec 012 · Tablero de indicadores
app.use('/api/v1/indicadores', require('../routes/indicador.routes'));

app.use(noEncontrado);
app.use(manejarErrores);

module.exports = app;