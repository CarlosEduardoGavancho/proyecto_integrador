// Rutas del panel de la agencia (montadas en /panel). GET /panel/resumen para ADMIN_AGENCIA y AGENTE (matriz sección 3);
// el alcance del AGENTE (RN-18) se aplica en el servicio. authorize va antes que asyncHandler, tras authenticate,
// tenant y subscription. El panel de plataforma (/panel/plataforma) tiene su propio router.
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const asyncHandler = require('../../utils/asyncHandler');
const controller = require('./panel.controller');

const router = Router();

router.get('/resumen', authorize('ADMIN_AGENCIA', 'AGENTE'), asyncHandler(controller.obtenerResumen));

module.exports = router;
