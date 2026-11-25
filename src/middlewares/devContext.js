// TEMPORAL FASE 2 – reemplazar por authenticate + tenant (JWT) en Fase 3
// Construye req.context = { agenciaId, usuarioId, rol } desde X-Agencia-Id, X-Usuario-Id y X-Rol.
// Es lo único que conoce estas cabeceras; los servicios solo reciben ctx.
const env = require('../config/env');
const { prisma } = require('../config/prisma');
const { UnauthorizedError, ForbiddenError } = require('../utils/errores');

if (env.NODE_ENV === 'production' || !env.DEV_CONTEXT_ENABLED) {
  throw new Error(
    'devContext requiere DEV_CONTEXT_ENABLED=true y NODE_ENV distinto de production (solo Fase 2)',
  );
}

const ROLES = ['ADMIN_AGENCIA', 'AGENTE', 'SUPER_ADMIN'];
// Entero positivo dentro de INT4 (las columnas id son INT4); cualquier otra cosa -> null -> 401.
const entero = (v) => (/^\d{1,10}$/.test(String(v || '')) && Number(v) > 0 && Number(v) <= 2147483647 ? Number(v) : null);

async function devContext(req, res, next) {
  try {
    const cabeceraAgencia = req.get('X-Agencia-Id');
    const agenciaId = entero(cabeceraAgencia);
    const usuarioId = entero(req.get('X-Usuario-Id'));
    const rol = req.get('X-Rol');
    // El SUPER_ADMIN no tiene agencia (agenciaId null): X-Agencia-Id es opcional para él,
    // pero si la envía debe ser un entero válido.
    const agenciaValida = rol === 'SUPER_ADMIN' ? (cabeceraAgencia === undefined || !!agenciaId) : !!agenciaId;
    if (!agenciaValida || !usuarioId || !ROLES.includes(rol)) {
      throw new UnauthorizedError('Faltan o son inválidas las cabeceras de contexto');
    }

    const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId } });
    if (!usuario || !usuario.activo || usuario.rol !== rol) {
      throw new UnauthorizedError('Contexto de usuario inválido');
    }
    // RN-01: un SUPER_ADMIN autenticado no accede a datos de agencias -> 403 (antes de comparar agencia,
    // porque su agenciaId es null y nunca coincidiría).
    if (usuario.rol === 'SUPER_ADMIN') {
      throw new ForbiddenError('El SUPER_ADMIN no opera sobre datos de agencias');
    }
    if (usuario.agenciaId !== agenciaId) {
      throw new UnauthorizedError('Contexto de usuario inválido');
    }

    // FASE 3: tenant (agencia.activa) y subscription (RN-04)
    req.context = { agenciaId, usuarioId, rol };
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = devContext;
