// Controlador de GET /mi-agencia: usa req.context (puesto por tenant) y delega en el servicio.
const asyncHandler = require('../../utils/asyncHandler');
const { ok } = require('../../utils/respuesta');
const servicio = require('./miAgencia.service');

const obtener = asyncHandler(async (req, res) => {
  ok(res, await servicio.obtener(req.context));
});

module.exports = { obtener };
