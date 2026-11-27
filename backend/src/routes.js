// Router principal de la API (montado en /api/v1). Cadena de seguridad (RN-01, RN-04):
//   authenticate -> tenant -> subscription -> authorize (por ruta) -> validate -> controlador.
// Auth (login y registro) es público; todo lo demás exige JWT. tenant y subscription se montan SOLO en los
// prefijos de la zona de agencia; la plataforma (SUPER_ADMIN) no pasa por ellos.
// Regla dura: en los routers montados en '/' está prohibido router.use(...) con middlewares (authorize va por ruta).
const { Router } = require('express');
const authenticate = require('./middlewares/authenticate');
const tenant = require('./middlewares/tenant');
const subscription = require('./middlewares/subscription');

const router = Router();

router.use('/auth', require('./modules/auth/auth.routes')); // login y registro públicos; me y password con authenticate interno

router.use(authenticate); // todo lo que sigue exige JWT

// Plataforma (SUPER_ADMIN): sin tenant ni subscription
router.use('/planes', require('./modules/plataforma/planes.routes'));
router.use('/agencias', require('./modules/plataforma/agencias.routes'));
router.use('/', require('./modules/plataforma/suscripciones.routes')); // /agencias/:id/suscripciones, /suscripciones/:id
router.use('/panel', require('./modules/panel/plataforma.routes')); // /panel/plataforma

// Zona de agencia: tenant + subscription SOLO en estos prefijos
const RUTAS_AGENCIA = ['/clientes', '/paquetes', '/salidas', '/reservas', '/usuarios', '/mi-agencia', '/panel/resumen'];
router.use(RUTAS_AGENCIA, tenant, subscription);
router.use('/usuarios', require('./modules/usuarios/usuarios.routes'));
router.use('/mi-agencia', require('./modules/plataforma/miAgencia.routes'));
router.use('/clientes', require('./modules/clientes/clientes.routes'));
router.use('/', require('./modules/catalogo/paquetes.routes'));
router.use('/', require('./modules/catalogo/salidas.routes'));
router.use('/', require('./modules/reservas/reservas.routes'));
router.use('/', require('./modules/reservas/pagos.routes'));
router.use('/panel', require('./modules/panel/panel.routes'));

module.exports = router;
