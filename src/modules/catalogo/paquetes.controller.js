// Controlador de paquetes: traduce req.valid a llamadas de servicio y respuestas estándar.
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created, list, noContent } = require('../../utils/respuesta');
const servicio = require('./paquetes.service');

const listar = asyncHandler(async (req, res) => {
  const { items, page, limit, total } = await servicio.listar(req.context, req.valid.query);
  list(res, items, { page, limit, total });
});
const obtener = asyncHandler(async (req, res) => ok(res, await servicio.obtener(req.context, req.valid.params.id)));
const crear = asyncHandler(async (req, res) => created(res, await servicio.crear(req.context, req.valid.body)));
const actualizar = asyncHandler(async (req, res) =>
  ok(res, await servicio.actualizar(req.context, req.valid.params.id, req.valid.body)));
const eliminar = asyncHandler(async (req, res) => {
  await servicio.eliminar(req.context, req.valid.params.id);
  noContent(res);
});

module.exports = { listar, obtener, crear, actualizar, eliminar };
