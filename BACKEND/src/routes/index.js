/**
 * Enrutador principal montado en /api/v1.
 * Cada spec registra aquí su enrutador, por ejemplo:
 *   router.use('/roles', require('./rol.routes'));
 */

const { Router } = require('express');
const { responder } = require('../utils/respuesta');

const router = Router();

// Verificación de que la API está arriba (no consulta la base de datos).
router.get('/health', (req, res) => {
    responder(res, { estado: 'UP', fecha: new Date().toISOString() });
});

module.exports = router;
