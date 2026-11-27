// Controladores HTTP de suscripciones: leen solo req.valid y delegan en el servicio.
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created } = require('../../utils/respuesta');
const servicio = require('./suscripciones.service');

const renovar = asyncHandler(async (req, res) => {
  created(res, await servicio.renovar(req.valid.params.id, req.valid.body));
});

const cambiarEstado = asyncHandler(async (req, res) => {
  ok(res, await servicio.cambiarEstado(req.valid.params.id, req.valid.body));
});

module.exports = { renovar, cambiarEstado };
