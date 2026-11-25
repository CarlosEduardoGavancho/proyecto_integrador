// Rutas de pagos (ruta completa /reservas/:id/pagos). Sin PUT/DELETE: los pagos son inmutables (RN-14).
const { Router } = require('express');
const validate = require('../../middlewares/validate');
const controller = require('./pagos.controller');
const { reservaIdParams, crearPagoBody } = require('./pagos.schemas');

const router = Router();

router.get('/reservas/:id/pagos', validate({ params: reservaIdParams }), controller.listar);
// FASE 3: authorize('ADMIN_AGENCIA', 'AGENTE')
router.post('/reservas/:id/pagos', validate({ params: reservaIdParams, body: crearPagoBody }), controller.registrar);

module.exports = router;
