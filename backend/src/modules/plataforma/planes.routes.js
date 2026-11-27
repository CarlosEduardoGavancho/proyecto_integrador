// Rutas de planes (montadas en /planes). Solo SUPER_ADMIN (RN-01); sin tenant ni subscription.
// authorize va por ruta como primer middleware, antes de validate.
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const { idParam } = require('../../utils/zodComun');
const controlador = require('./planes.controller');
const { crearBody, actualizarBody, listarQuery } = require('./planes.schemas');

const router = Router();
const soloSuper = authorize('SUPER_ADMIN');

router.get('/', soloSuper, validate({ query: listarQuery }), controlador.listar);
router.post('/', soloSuper, validate({ body: crearBody }), controlador.crear);
router.get('/:id', soloSuper, validate({ params: idParam }), controlador.obtener);
router.put('/:id', soloSuper, validate({ params: idParam, body: actualizarBody }), controlador.actualizar);
router.delete('/:id', soloSuper, validate({ params: idParam }), controlador.eliminar);

module.exports = router;
