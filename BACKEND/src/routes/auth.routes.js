/**
 * Rutas /api/v1/auth (spec 003-gestion-acceso).
 * Públicas: login, registro, recuperar y restablecer (RNF-SEG-03). Solo logout exige token.
 * Contrato: specs/003-gestion-acceso/contracts/acceso.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const auth = require('../controllers/auth.controller');

const router = Router();

router.post('/login', auth.login); //                  HU-20
router.post('/registro', auth.registro); //            HU-21
router.post('/logout', autenticar, auth.logout); //    HU-22
router.post('/recuperar', auth.recuperar); //          HU-23
router.post('/restablecer', auth.restablecer); //      HU-23

module.exports = router;
