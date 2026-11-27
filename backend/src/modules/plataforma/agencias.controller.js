// Controladores HTTP de agencias: leen solo req.valid y delegan en el servicio.
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created, list } = require('../../utils/respuesta');
const servicio = require('./agencias.service');

const listar = asyncHandler(async (req, res) => {
  const { items, page, limit, total } = await servicio.listar(req.valid.query);
  list(res, items, { page, limit, total });
});

const obtener = asyncHandler(async (req, res) => {
  ok(res, await servicio.obtener(req.valid.params.id));
});

// POST /agencias: alta por el SUPER_ADMIN con plan y duración a elección (sin token en la respuesta).
const crear = asyncHandler(async (req, res) => {
  const { agencia, admin, suscripcion } = req.valid.body;
  created(res, await servicio.crearConAdmin({
    agencia, admin, planId: suscripcion.planId, dias: suscripcion.dias,
  }));
});

const actualizar = asyncHandler(async (req, res) => {
  ok(res, await servicio.actualizar(req.valid.params.id, req.valid.body));
});

module.exports = { listar, obtener, crear, actualizar };
