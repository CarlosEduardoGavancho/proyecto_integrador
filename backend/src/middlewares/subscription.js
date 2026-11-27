// subscription: RN-04 / D8. Las lecturas (GET, HEAD, OPTIONS) siempre pasan, sin consultar la BD.
// Las escrituras (POST, PUT, PATCH, DELETE y cualquier otro método) exigen agencia activa
// (403 AGENCIA_INACTIVA) y suscripción vigente (403 SUSCRIPCION_NO_VIGENTE).
const { prisma } = require('../config/prisma');
const { ForbiddenError } = require('../utils/errores');
const { suscripcionVigente } = require('../modules/plataforma/limites');

const METODOS_DE_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS']);

async function subscription(req, res, next) {
  try {
    if (METODOS_DE_LECTURA.has(req.method)) return next();

    if (!req.auth) throw new Error('subscription sin authenticate');
    const { agenciaId, agenciaActiva } = req.auth;
    if (agenciaId === null || agenciaId === undefined) {
      // No debería llegar (tenant lo detiene antes); se falla cerrado.
      throw new ForbiddenError('El SUPER_ADMIN no opera sobre datos de agencias');
    }
    if (agenciaActiva !== true) {
      throw new ForbiddenError('La agencia está desactivada; solo se permiten consultas', 'AGENCIA_INACTIVA');
    }
    const vigente = await suscripcionVigente(prisma, agenciaId);
    if (!vigente) {
      throw new ForbiddenError(
        'La suscripción de la agencia no está vigente; solo se permiten consultas',
        'SUSCRIPCION_NO_VIGENTE',
      );
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = subscription;
