// Rutas de Auth (montadas en /api/v1/auth). Sin authorize (matriz, sección 3): cualquier usuario autenticado
// puede ver su perfil y cambiar su contraseña.
//  - POST /login y POST /register-agencia: públicos, con límite de intentos por IP (D7) y un contador por ruta.
//  - GET /me y PATCH /password: authenticate por ruta (no router.use) y sin tenant ni subscription (D8: cambiar
//    la propia contraseña no es una acción de negocio, y el SUPER_ADMIN también usa /me).
const { Router } = require('express');
const authenticate = require('../../middlewares/authenticate');
const validate = require('../../middlewares/validate');
const { crearLimitadorAuth } = require('../../middlewares/rateLimit');
const authController = require('./auth.controller');
const { loginBody, registrarAgenciaBody, cambiarPasswordBody } = require('./auth.schemas');

const router = Router();

router.post('/login', crearLimitadorAuth(), validate({ body: loginBody }), authController.login);
router.post(
  '/register-agencia',
  crearLimitadorAuth(),
  validate({ body: registrarAgenciaBody }),
  authController.registrarAgencia,
);
router.get('/me', authenticate, authController.perfil);
router.patch('/password', authenticate, validate({ body: cambiarPasswordBody }), authController.cambiarPassword);

module.exports = router;
