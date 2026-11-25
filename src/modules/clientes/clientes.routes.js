// Rutas de Clientes (montadas en /api/v1/clientes): listado, alta, detalle, edición y baja.
// Sin control de rol en esta fase; los puntos FASE 3 quedan para el authorize de Fase 3.
const { Router } = require('express');
const validate = require('../../middlewares/validate');
const clientesController = require('./clientes.controller');
const { listarQuery, crearBody, actualizarBody, idParam } = require('./clientes.schemas');

const router = Router();

router.get('/', validate({ query: listarQuery }), clientesController.listar);
router.post('/', validate({ body: crearBody }), clientesController.crear);
router.get('/:id', validate({ params: idParam }), clientesController.obtener);
router.put('/:id', validate({ params: idParam, body: actualizarBody }), clientesController.actualizar);
// FASE 3: authorize('ADMIN_AGENCIA')
router.delete('/:id', validate({ params: idParam }), clientesController.eliminar);

module.exports = router;
