// Rutas de suscripciones (SUPER_ADMIN). Router montado en '/' con rutas completas: authorize va POR RUTA
// y NUNCA con router.use (se ejecutaría en peticiones de otros módulos y en rutas inexistentes).
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const controlador = require('./suscripciones.controller');
const { asignarBody, estadoBody } = require('./suscripciones.schemas');

const router = Router();
const soloSuper = authorize('SUPER_ADMIN');

// Asignar o renovar (RF-07)
router.post(
  '/agencias/:id/suscripciones',
  soloSuper,
  validate({ params: idParam, body: asignarBody }),
  controlador.renovar,
);
// Suspender o reactivar (RN-04)
router.patch(
  '/suscripciones/:id',
  soloSuper,
  validate({ params: idParam, body: estadoBody }),
  controlador.cambiarEstado,
);

module.exports = router;
