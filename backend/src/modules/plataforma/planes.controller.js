// Controladores HTTP de planes: leen solo req.valid y delegan en el servicio.
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created, list, noContent } = require('../../utils/respuesta');
const servicio = require('./planes.service');

const listar = asyncHandler(async (req, res) => {
  const { items, page, limit, total } = await servicio.listar(req.valid.query);
  list(res, items, { page, limit, total });
});

const obtener = asyncHandler(async (req, res) => {
  ok(res, await servicio.obtener(req.valid.params.id));
});

const crear = asyncHandler(async (req, res) => {
  created(res, await servicio.crear(req.valid.body));
});

const actualizar = asyncHandler(async (req, res) => {
  ok(res, await servicio.actualizar(req.valid.params.id, req.valid.body));
});

const eliminar = asyncHandler(async (req, res) => {
  await servicio.eliminar(req.valid.params.id);
  noContent(res);
});

module.exports = { listar, obtener, crear, actualizar, eliminar };
