// Controlador de pagos: traduce req.valid a llamadas de servicio (los servicios nunca leen req).
const service = require('./pagos.service');
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created } = require('../../utils/respuesta');

const listar = asyncHandler(async (req, res) => {
  ok(res, await service.listar(req.context, req.valid.params.id));
});

const registrar = asyncHandler(async (req, res) => {
  created(res, await service.registrar(req.context, req.valid.params.id, req.valid.body));
});

module.exports = { listar, registrar };
