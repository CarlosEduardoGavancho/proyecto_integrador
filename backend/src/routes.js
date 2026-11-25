// Router principal de la API (montado en /api/v1). El contexto (devContext) se aplica en app.js.
const { Router } = require('express');

const router = Router();

router.use('/clientes', require('./modules/clientes/clientes.routes'));
router.use('/', require('./modules/catalogo/paquetes.routes'));
router.use('/', require('./modules/catalogo/salidas.routes'));
router.use('/', require('./modules/reservas/reservas.routes'));
router.use('/', require('./modules/reservas/pagos.routes'));
router.use('/panel', require('./modules/panel/panel.routes'));

module.exports = router;
