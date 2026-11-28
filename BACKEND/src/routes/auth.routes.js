/**
 * Rutas /api/v1/auth (spec 003-gestion-acceso).
 * Públicas: login, registro, recuperar y restablecer (RNF-SEG-03). Solo logout exige token.
 * Contrato: specs/003-gestion-acceso/contracts/acceso.api.md
 */

const { Router } = require('express');

const router = Router();

module.exports = router;
