// Controladores HTTP de Usuarios: leen solo de req.valid y req.context, delegan en el servicio y responden con
// los helpers estándar. Nunca exponen passwordHash ni tokenVersion (el servicio devuelve UsuarioPublico).
const asyncHandler = require('../../utils/asyncHandler');
const { ok, created, list } = require('../../utils/respuesta');
const usuariosService = require('./usuarios.service');

const listar = asyncHandler(async (req, res) => {
  const { items, page, limit, total } = await usuariosService.listar(req.context, req.valid.query);
  list(res, items, { page, limit, total });
});

const obtener = asyncHandler(async (req, res) => {
  const usuario = await usuariosService.obtener(req.context, req.valid.params.id);
  ok(res, usuario);
});

const crear = asyncHandler(async (req, res) => {
  const usuario = await usuariosService.crear(req.context, req.valid.body);
  created(res, usuario);
});

const AVISO_PASSWORD_AJENA = 'Se cambió la contraseña de otro usuario; sus sesiones activas se cerraron.';

// A1: si un admin cambia la contraseña de OTRO usuario, la respuesta lleva meta.aviso y queda un log de auditoría
// mínimo (quién, a quién y en qué agencia; nunca contraseñas ni hashes). Cambiar la propia exige passwordActual.
const actualizar = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  const usuario = await usuariosService.actualizar(req.context, id, req.valid.body);
  const cambioAjeno = req.valid.body.password !== undefined && id !== req.context.usuarioId;
  if (!cambioAjeno) return ok(res, usuario);

  if (process.env.NODE_ENV !== 'test') {
    console.info('[auditoria] cambio de contraseña de otro usuario', {
      usuarioId: req.context.usuarioId,
      afectadoId: id,
      agenciaId: req.context.agenciaId,
    });
  }
  return res.status(200).json({ data: usuario, meta: { aviso: AVISO_PASSWORD_AJENA } });
});

module.exports = { listar, obtener, crear, actualizar };
