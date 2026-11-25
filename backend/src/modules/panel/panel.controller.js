// Controlador del panel: entrega el resumen de la agencia del contexto (GET /panel/resumen).
const panelService = require('./panel.service');
const { ok } = require('../../utils/respuesta');

async function obtenerResumen(req, res) {
  const data = await panelService.obtenerResumen(req.context);
  ok(res, data);
}

module.exports = { obtenerResumen };
