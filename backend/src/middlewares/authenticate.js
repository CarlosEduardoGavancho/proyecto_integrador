// authenticate: exige un JWT válido en Authorization: Bearer y lo contrasta con la BD en CADA petición (D3).
// Rechaza (401) si el usuario no existe, está inactivo, su tokenVersion no coincide con tv, o su rol/agenciaId
// en BD difieren de los del token. Deja req.auth; NO asigna req.context (lo hace tenant). Cubre RN-01 y RNF-02.
// Nunca acepta el token por query ni por cookie, y no lee cabeceras X-* de contexto.
const { prisma } = require('../config/prisma');
const { UnauthorizedError } = require('../utils/errores');
const { verificarToken } = require('../modules/auth/tokens');

const FORMATO_BEARER = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/;

async function authenticate(req, res, next) {
  try {
    const cabecera = req.get('Authorization');
    const coincidencia = typeof cabecera === 'string' ? FORMATO_BEARER.exec(cabecera) : null;
    if (!coincidencia) {
      throw new UnauthorizedError('Falta el token de acceso o tiene formato inválido');
    }

    const token = verificarToken(coincidencia[1]); // { usuarioId, rol, agenciaId, tv } o 401

    // Cliente base a propósito: aquí todavía no hay tenant.
    const usuario = await prisma.usuario.findUnique({
      where: { id: token.usuarioId },
      select: {
        id: true,
        rol: true,
        agenciaId: true,
        activo: true,
        tokenVersion: true,
        agencia: { select: { id: true, activa: true } },
      },
    });

    if (
      !usuario
      || !usuario.activo
      || usuario.tokenVersion !== token.tv
      || usuario.rol !== token.rol
      || usuario.agenciaId !== token.agenciaId
    ) {
      throw new UnauthorizedError('Sesión no válida; inicie sesión nuevamente');
    }

    req.auth = {
      usuarioId: usuario.id,
      rol: usuario.rol,
      agenciaId: usuario.agenciaId ?? null,
      agenciaActiva: usuario.agencia ? usuario.agencia.activa : null,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = authenticate;
