// Rutas de Usuarios de la agencia (montadas en /api/v1/usuarios, tras tenant + subscription): listado, alta,
// detalle y edición. Solo ADMIN_AGENCIA (RN-01, RF-03); como el router está montado en /usuarios,
// router.use(authorize(...)) es válido aquí y va antes que validate.
const { Router } = require('express');
const authorize = require('../../middlewares/authorize');
const validate = require('../../middlewares/validate');
const usuariosController = require('./usuarios.controller');
const { listarQuery, crearBody, actualizarBody, idParam } = require('./usuarios.schemas');

const router = Router();

router.use(authorize('ADMIN_AGENCIA'));

router.get('/', validate({ query: listarQuery }), usuariosController.listar);
router.post('/', validate({ body: crearBody }), usuariosController.crear);
router.get('/:id', validate({ params: idParam }), usuariosController.obtener);
router.put('/:id', validate({ params: idParam, body: actualizarBody }), usuariosController.actualizar);

module.exports = router;
