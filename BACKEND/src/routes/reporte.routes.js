/**
 * Rutas /api/v1/reportes. Cada spec agrega aquí sus reportes.
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const reporte = require('../controllers/reporte.controller');

const router = Router();

router.use(autenticar);

// Spec 002 · HU-19: solo el Administrador (usuarios.ver + usuarios.crear, research R-02).
router.get('/usuarios', autorizar('usuarios.ver', 'usuarios.crear'), reporte.usuarios);

module.exports = router;
