// Controladores HTTP de Clientes: leen solo de req.valid y req.context, delegan en el servicio y responden con helpers.
// Cubre los endpoints de RN-03 y RN-17 definidos en clientes.service.js.
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created, list, noContent } = require('../../utils/respuesta');
const clientesService = require('./clientes.service');

const listar = asyncHandler(async (req, res) => {
  const { items, total } = await clientesService.listar(req.context, req.valid.query);
  const { page, limit } = req.valid.query;
  list(res, items, { page, limit, total });
});

const obtener = asyncHandler(async (req, res) => {
  const cliente = await clientesService.obtener(req.context, req.valid.params.id);
  ok(res, cliente);
});

const crear = asyncHandler(async (req, res) => {
  const cliente = await clientesService.crear(req.context, req.valid.body);
  created(res, cliente);
});

const actualizar = asyncHandler(async (req, res) => {
  const cliente = await clientesService.actualizar(req.context, req.valid.params.id, req.valid.body);
  ok(res, cliente);
});

const eliminar = asyncHandler(async (req, res) => {
  await clientesService.eliminar(req.context, req.valid.params.id);
  noContent(res);
});

module.exports = { listar, obtener, crear, actualizar, eliminar };
