// Rutas de reservas (rutas con ruta completa, montadas en '/'): RN-09 a RN-19.
// Control de rol (RN-01, matriz sección 3): todas las rutas para ADMIN_AGENCIA y AGENTE; authorize es el primer
// middleware de cada ruta, tras authenticate, tenant y subscription. Prohibido router.use con middlewares (monta en '/').
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const controlador = require('./reservas.controller');
const { crearBody, actualizarBody, estadoBody, listarQuery } = require('./reservas.schemas');

const router = Router();

router.get('/reservas', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ query: listarQuery }), controlador.listar);
router.post('/reservas', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ body: crearBody }), controlador.crear);
router.get('/reservas/:id', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam }), controlador.obtener);
router.put('/reservas/:id', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam, body: actualizarBody }), controlador.actualizar);
router.delete('/reservas/:id', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam }), controlador.eliminar);
// Solo el ADMIN_AGENCIA completa (RN-18): se verifica en el servicio, después del 404.
router.patch('/reservas/:id/estado', authorize('ADMIN_AGENCIA', 'AGENTE'), validate({ params: idParam, body: estadoBody }), controlador.cambiarEstado);

module.exports = router;
