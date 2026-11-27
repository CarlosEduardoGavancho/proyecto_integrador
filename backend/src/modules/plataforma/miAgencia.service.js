// Servicio de "Mi agencia" (RF-08): datos de la agencia del usuario, su suscripción actual y el consumo frente
// a los límites del plan (RN-05). El agenciaId sale SIEMPRE del contexto (token validado), nunca de la petición.
// RN-04: soloLectura = agencia inactiva o sin suscripción vigente (el frontend lo usa para deshabilitar acciones).
const { prisma, forTenant } = require('../../config/prisma');
const { NotFoundError } = require('../../utils/errores');
const { consumo } = require('./limites');
const { agenciaDTO } = require('./plataforma.dto');
const { suscripcionActualDe } = require('./suscripciones.service');

async function obtener(ctx) {
  // Agencia y Suscripcion no son modelos tenant: se filtra por el id del contexto de forma explícita.
  const agencia = await prisma.agencia.findUnique({ where: { id: ctx.agenciaId } });
  if (!agencia) throw new NotFoundError('Agencia no encontrada');

  const dto = agenciaDTO(agencia, await suscripcionActualDe(prisma, ctx.agenciaId));
  const suscripcion = dto.suscripcionActual;

  return {
    agencia: {
      id: dto.id, nombre: dto.nombre, ruc: dto.ruc, email: dto.email, telefono: dto.telefono, activa: dto.activa,
    },
    suscripcion,
    consumo: await consumo(forTenant(ctx.agenciaId), ctx.agenciaId),
    soloLectura: !agencia.activa || !(suscripcion && suscripcion.vigente),
  };
}

module.exports = { obtener };
