/**
 * Rutas de la spec 009-historia-clinica. Exporta un enrutador por prefijo, montados en routes/index.js:
 *   /pacientes (solo /:id/historia-clinica) · /historias-clinicas · /evoluciones · /archivos-clinicos · /planes-tratamiento
 * Permisos `historia-clinica.*`: la Recepcionista y el Paciente no los tienen (403, RNF-PRI-02). Además, el
 * servicio exige ser el especialista tratante o el Administrador (RN-17) y registra cada acceso en la bitácora.
 * La historia solo crece (RN-18, RNF-SAF-02): TODA escritura clínica es `historia-clinica.crear`, incluidas la
 * actualización de la anamnesis (agrega una versión), el estado del plan y su avance (anotaciones con fecha y
 * autor). `editar`, `cambiar_estado` y `eliminar` del módulo no se usan (research R-08).
 * Contrato: specs/009-historia-clinica/contracts/historia-clinica.api.md
 */

const express = require('express');
const autenticar = require('../middlewares/autenticar');
const autorizar = require('../middlewares/autorizar');
const hc = require('../controllers/historia-clinica.controller');
const { MAX_BYTES } = require('../services/archivo-clinico.service');
const ErrorNegocio = require('../utils/ErrorNegocio');

const VER = autorizar('historia-clinica.ver');
const CREAR = autorizar('historia-clinica.crear');

/** Cuerpo binario de radiografías (HU-74) sin dependencias nuevas (research R-06). */
const cuerpoArchivo = express.raw({ type: ['image/jpeg', 'image/png', 'application/pdf'], limit: MAX_BYTES });

function nuevo() {
    const router = express.Router();
    router.use(autenticar);
    return router;
}

/** /pacientes/:id/historia-clinica (HU-71, HU-75). No choca con /me/citas, /me/cobros ni /:id/citas (008, 010). */
const pacienteHistoriaRoutes = nuevo();
pacienteHistoriaRoutes.post('/:id/historia-clinica', CREAR, hc.abrir);
pacienteHistoriaRoutes.get('/:id/historia-clinica', VER, hc.dePaciente);

/** /historias-clinicas */
const historiaRoutes = nuevo();
historiaRoutes.get('/:id', VER, hc.obtener); //                                         HU-75
historiaRoutes.get('/:id/pdf', VER, hc.pdf); //                                         HU-75 esc. 4
historiaRoutes.patch('/:id/anamnesis', CREAR, hc.anamnesis); //                        HU-71
historiaRoutes.get('/:id/evoluciones', VER, hc.evoluciones); //                         HU-72, HU-75
historiaRoutes.post('/:id/evoluciones', CREAR, hc.registrarEvolucion); //               HU-72
historiaRoutes.get('/:id/odontograma', VER, hc.odontograma); //                         HU-73
historiaRoutes.post('/:id/odontograma', CREAR, hc.registrarOdontograma); //             HU-73
historiaRoutes.get('/:id/odontograma/piezas/:pieza', VER, hc.pieza); //                 HU-73 esc. 3
historiaRoutes.get('/:id/archivos', VER, hc.archivos); //                               HU-74
historiaRoutes.post('/:id/archivos', CREAR, cuerpoArchivo, hc.subirArchivo); //         HU-74
historiaRoutes.get('/:id/planes-tratamiento', VER, hc.planes); //                       HU-76
historiaRoutes.post('/:id/planes-tratamiento', CREAR, hc.crearPlan); //                 HU-76
historiaRoutes.get('/:id/consentimientos', VER, hc.consentimientos); //                 HU-77
historiaRoutes.post('/:id/consentimientos', CREAR, hc.registrarConsentimiento); //      HU-77
// HU-74 esc. 2: un archivo de más de 10 MB es un error de validación (422), no un 413 genérico.
// eslint-disable-next-line no-unused-vars
historiaRoutes.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
        return next(new ErrorNegocio(422, 'VALIDACION', 'Hay campos inválidos', { archivo: 'El archivo supera 10 MB' }));
    }
    return next(err);
});

/** /evoluciones: aclaraciones (HU-72 esc. 2). Modificar o eliminar responde 409 EVOLUCION_INMUTABLE (RN-18). */
const evolucionRoutes = nuevo();
evolucionRoutes.post('/:id/aclaraciones', CREAR, hc.aclarar);
evolucionRoutes.put('/:id', VER, hc.modificarEvolucion);
evolucionRoutes.patch('/:id', VER, hc.modificarEvolucion);
evolucionRoutes.delete('/:id', VER, hc.modificarEvolucion);

/** /archivos-clinicos/:id: descarga autenticada (HU-74 esc. 3, RNF-PRI-04). */
const archivoRoutes = nuevo();
archivoRoutes.get('/:id', VER, hc.descargarArchivo);

/** /planes-tratamiento (HU-76 esc. 2, 3). */
const planRoutes = nuevo();
planRoutes.patch('/:id/estado', CREAR, hc.estadoPlan);
planRoutes.patch('/:id/detalles/:idDetalle', CREAR, hc.detallePlan);

module.exports = { pacienteHistoriaRoutes, historiaRoutes, evolucionRoutes, archivoRoutes, planRoutes };
