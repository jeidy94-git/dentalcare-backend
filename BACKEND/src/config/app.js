/**
 * Configuración de la aplicación Express (sin levantar el servidor).
 * Orden: middlewares globales -> rutas /api/v1 -> 404 -> manejador central de errores.
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const rutas = require('../routes');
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

app.use('/api/v1', rutas);

app.use(noEncontrado);
app.use(manejarErrores);

module.exports = app;
