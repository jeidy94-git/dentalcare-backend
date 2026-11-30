/**
 * Rutas /api/v1/pacientes de la spec 006-pacientes. Se montan DESPUÉS de las de la 008 (paciente-citas) y la 010
 * (paciente-cobros), cuyas rutas /me/citas, /me/cobros y /:id/citas no se redefinen aquí.
 * /me se declara ANTES que /:id. «Mis datos» funciona por identidad: el rol PACIENTE no recibe pacientes.*.
 * Contrato: specs/006-pacientes/contracts/pacientes.api.md
 */

const { Router } = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const paciente = require('../controllers/paciente.controller');
const portal = require('../controllers/portal-paciente.controller');

const router = Router();

router.use(autenticar);

router.get('/me', portal.misDatos); //                                                             HU-49 esc. 1
router.put('/me', portal.actualizarMisDatos); //                                                   HU-49 esc. 2

router.get('/', autorizar('pacientes.ver'), paciente.listar); //                                   HU-43, HU-44
router.post('/', autorizar('pacientes.crear'), paciente.crear); //                                 HU-42
router.get('/:id', autorizar('pacientes.ver'), paciente.obtener); //                               HU-45
router.put('/:id', autorizar('pacientes.editar'), paciente.actualizar); //                         HU-46
router.patch('/:id/estado', autorizar('pacientes.cambiar_estado'), paciente.cambiarEstado); //     HU-47
router.delete('/:id', autorizar('pacientes.eliminar'), paciente.eliminar); //                      HU-48

module.exports = router;
