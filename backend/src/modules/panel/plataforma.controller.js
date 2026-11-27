// Controlador de GET /panel/plataforma: delega en el servicio (sin parámetros).
const asyncHandler = require('../../utils/asyncHandler');
const { ok } = require('../../utils/respuesta');
const servicio = require('./plataforma.service');

const obtener = asyncHandler(async (req, res) => {
  ok(res, await servicio.obtener());
});

module.exports = { obtener };
