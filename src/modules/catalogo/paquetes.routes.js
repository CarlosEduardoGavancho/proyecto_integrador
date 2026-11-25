// Rutas de paquetes (ruta completa; montado en '/'). Control de rol pendiente para Fase 3.
const { Router } = require('express');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const schemas = require('./paquetes.schemas');
const c = require('./paquetes.controller');

const router = Router();

router.get('/paquetes', validate({ query: schemas.listarQuery }), c.listar);
// FASE 3: authorize('ADMIN_AGENCIA')
router.post('/paquetes', validate({ body: schemas.crearBody }), c.crear);
router.get('/paquetes/:id', validate({ params: idParam }), c.obtener);
// FASE 3: authorize('ADMIN_AGENCIA')
router.put('/paquetes/:id', validate({ params: idParam, body: schemas.actualizarBody }), c.actualizar);
// FASE 3: authorize('ADMIN_AGENCIA')
router.delete('/paquetes/:id', validate({ params: idParam }), c.eliminar);

module.exports = router;
