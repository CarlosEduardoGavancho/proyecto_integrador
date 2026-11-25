// Rutas del panel (montadas en /panel). GET /panel/resumen para ADMIN_AGENCIA y AGENTE (RN-18 en el servicio).
const { Router } = require('express');
const asyncHandler = require('../../utils/asyncHandler');
const controller = require('./panel.controller');

const router = Router();

// FASE 3: authorize('ADMIN_AGENCIA', 'AGENTE')
router.get('/resumen', asyncHandler(controller.obtenerResumen));

module.exports = router;
