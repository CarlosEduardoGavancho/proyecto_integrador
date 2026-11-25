// Rutas de reservas (rutas con ruta completa, montadas en '/'): RN-09 a RN-19.
const { Router } = require('express');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const controlador = require('./reservas.controller');
const { crearBody, actualizarBody, estadoBody, listarQuery } = require('./reservas.schemas');

const router = Router();

router.get('/reservas', validate({ query: listarQuery }), controlador.listar);
router.post('/reservas', validate({ body: crearBody }), controlador.crear);
router.get('/reservas/:id', validate({ params: idParam }), controlador.obtener);
router.put('/reservas/:id', validate({ params: idParam, body: actualizarBody }), controlador.actualizar);
router.delete('/reservas/:id', validate({ params: idParam }), controlador.eliminar);
// Solo el ADMIN_AGENCIA completa (RN-18): se verifica en el servicio, después del 404.
router.patch('/reservas/:id/estado', validate({ params: idParam, body: estadoBody }), controlador.cambiarEstado);

module.exports = router;
