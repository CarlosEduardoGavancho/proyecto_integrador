// Rutas del panel de plataforma (montadas en /panel ANTES que las de agencia). GET /panel/plataforma: solo
// SUPER_ADMIN (D14, RN-01). authorize va por ruta; sin tenant ni subscription.
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const controlador = require('./plataforma.controller');

const router = Router();

router.get('/plataforma', authorize('SUPER_ADMIN'), controlador.obtener);

module.exports = router;
