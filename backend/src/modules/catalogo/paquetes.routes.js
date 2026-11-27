// Rutas de paquetes (ruta completa; montado en '/').
// Control de rol (RN-01, RF-03, matriz sección 3): listar y detalle para ADMIN_AGENCIA y AGENTE; alta, edición y baja
// solo para ADMIN_AGENCIA. authorize es el primer middleware de cada ruta, tras authenticate, tenant y subscription.
// Prohibido router.use con middlewares: este router se monta en '/' y atravesaría todas las peticiones.
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const schemas = require('./paquetes.schemas');
const c = require('./paquetes.controller');

const router = Router();

router.get('/paquetes', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ query: schemas.listarQuery }), c.listar);
// Solo ADMIN_AGENCIA.
router.post('/paquetes', authorize('ADMIN_AGENCIA'), validate({ body: schemas.crearBody }), c.crear);
router.get('/paquetes/:id', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam }), c.obtener);
// Solo ADMIN_AGENCIA.
router.put('/paquetes/:id', authorize('ADMIN_AGENCIA'), validate({ params: idParam, body: schemas.actualizarBody }), c.actualizar);
// Solo ADMIN_AGENCIA.
router.delete('/paquetes/:id', authorize('ADMIN_AGENCIA'), validate({ params: idParam }), c.eliminar);

module.exports = router;
