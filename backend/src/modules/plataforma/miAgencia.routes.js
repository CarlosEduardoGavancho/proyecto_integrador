// Rutas de "Mi agencia" (montadas en /mi-agencia, tras tenant y subscription). Solo ADMIN_AGENCIA (RF-08).
// En GET, subscription no bloquea: una agencia vencida o inactiva puede ver su estado (RN-04).
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const controlador = require('./miAgencia.controller');

const router = Router();

router.get('/', authorize('ADMIN_AGENCIA'), controlador.obtener);

module.exports = router;
