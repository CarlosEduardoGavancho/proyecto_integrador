// Rutas de Clientes (montadas en /api/v1/clientes): listado, alta, detalle, edición y baja.
// Control de rol (RN-01, RF-03, matriz sección 3): listar, crear, detalle y edición para ADMIN_AGENCIA y AGENTE;
// la baja solo para ADMIN_AGENCIA. authorize es el primer middleware de cada ruta, tras authenticate, tenant y subscription.
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const clientesController = require('./clientes.controller');
const { listarQuery, crearBody, actualizarBody, idParam } = require('./clientes.schemas');

const router = Router();

router.get('/', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ query: listarQuery }), clientesController.listar);
router.post('/', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ body: crearBody }), clientesController.crear);
router.get('/:id', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam }), clientesController.obtener);
router.put('/:id', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam, body: actualizarBody }), clientesController.actualizar);
// Solo ADMIN_AGENCIA.
router.delete('/:id', authorize('ADMIN_AGENCIA'), validate({ params: idParam }), clientesController.eliminar);

module.exports = router;
