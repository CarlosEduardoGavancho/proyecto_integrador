// Rutas de salidas (ruta completa; montado en '/').
// Control de rol (RN-01, RF-03, matriz sección 3): listados y detalle para ADMIN_AGENCIA y AGENTE; alta, edición y baja
// solo para ADMIN_AGENCIA. authorize es el primer middleware de cada ruta, tras authenticate, tenant y subscription.
// Prohibido router.use con middlewares: este router se monta en '/' y atravesaría todas las peticiones.
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const schemas = require('./salidas.schemas');
const c = require('./salidas.controller');

const router = Router();

router.get('/paquetes/:id/salidas', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam, query: schemas.listarPorPaqueteQuery }), c.listarPorPaquete);
// Solo ADMIN_AGENCIA.
router.post('/paquetes/:id/salidas', authorize('ADMIN_AGENCIA'), validate({ params: idParam, body: schemas.crearBody }), c.crear);
router.get('/salidas', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ query: schemas.listarQuery }), c.listar);
router.get('/salidas/:id', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam }), c.obtener);
// Solo ADMIN_AGENCIA.
router.put('/salidas/:id', authorize('ADMIN_AGENCIA'), validate({ params: idParam, body: schemas.actualizarBody }), c.actualizar);
// Solo ADMIN_AGENCIA.
router.delete('/salidas/:id', authorize('ADMIN_AGENCIA'), validate({ params: idParam }), c.eliminar);

module.exports = router;
