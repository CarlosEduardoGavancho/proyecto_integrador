// Rutas de salidas (ruta completa; montado en '/'). Control de rol pendiente para Fase 3.
const { Router } = require('express');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const schemas = require('./salidas.schemas');
const c = require('./salidas.controller');

const router = Router();

router.get('/paquetes/:id/salidas', validate({ params: idParam, query: schemas.listarPorPaqueteQuery }), c.listarPorPaquete);
// FASE 3: authorize('ADMIN_AGENCIA')
router.post('/paquetes/:id/salidas', validate({ params: idParam, body: schemas.crearBody }), c.crear);
router.get('/salidas', validate({ query: schemas.listarQuery }), c.listar);
router.get('/salidas/:id', validate({ params: idParam }), c.obtener);
// FASE 3: authorize('ADMIN_AGENCIA')
router.put('/salidas/:id', validate({ params: idParam, body: schemas.actualizarBody }), c.actualizar);
// FASE 3: authorize('ADMIN_AGENCIA')
router.delete('/salidas/:id', validate({ params: idParam }), c.eliminar);

module.exports = router;
