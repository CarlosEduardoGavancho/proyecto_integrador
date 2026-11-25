// Controlador de salidas: traduce req.valid a llamadas de servicio y respuestas estándar.
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created, list, noContent } = require('../../utils/respuesta');
const servicio = require('./salidas.service');

const responderLista = (res, { items, page, limit, total }) => list(res, items, { page, limit, total });

const listar = asyncHandler(async (req, res) =>
  responderLista(res, await servicio.listar(req.context, req.valid.query)));
const listarPorPaquete = asyncHandler(async (req, res) =>
  responderLista(res, await servicio.listarPorPaquete(req.context, req.valid.params.id, req.valid.query)));
const obtener = asyncHandler(async (req, res) => ok(res, await servicio.obtener(req.context, req.valid.params.id)));
const crear = asyncHandler(async (req, res) =>
  created(res, await servicio.crear(req.context, req.valid.params.id, req.valid.body)));
const actualizar = asyncHandler(async (req, res) =>
  ok(res, await servicio.actualizar(req.context, req.valid.params.id, req.valid.body)));
const eliminar = asyncHandler(async (req, res) => {
  await servicio.eliminar(req.context, req.valid.params.id);
  noContent(res);
});

module.exports = { listar, listarPorPaquete, obtener, crear, actualizar, eliminar };
