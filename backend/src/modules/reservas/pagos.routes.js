// Rutas de pagos (ruta completa /reservas/:id/pagos). Sin PUT/DELETE: los pagos son inmutables (RN-14).
// Control de rol (RN-01, matriz sección 3): listar y registrar para ADMIN_AGENCIA y AGENTE. authorize es el primer
// middleware de cada ruta, tras authenticate, tenant y subscription. Prohibido router.use con middlewares (monta en '/').
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const controller = require('./pagos.controller');
const { reservaIdParams, crearPagoBody } = require('./pagos.schemas');

const router = Router();

router.get('/reservas/:id/pagos', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: reservaIdParams }), controller.listar);
router.post('/reservas/:id/pagos', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: reservaIdParams, body: crearPagoBody }), controller.registrar);

module.exports = router;
