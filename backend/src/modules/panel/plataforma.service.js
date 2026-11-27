// Panel de la plataforma (SUPER_ADMIN, D14): solo cifras de agencias, suscripciones, planes y usuarios.
// RN-01: no incluye clientes, reservas ni pagos. "Vigente" usa la regla de RN-04 (whereVigente, D9).
const { prisma } = require('../../config/prisma');
const { dec, sumar } = require('../../utils/dinero');
const { hoyISO, aFechaDB } = require('../../utils/fechas');
const { whereVigente } = require('../../utils/vigencia');

async function obtener() {
  const hoy = hoyISO();
  const fechaHoy = aFechaDB(hoy);

  const [
    totalAgencias, agenciasActivas, vigentesPorPlan, activasNoVigentes, suspendidas, vencidas, planes, usuariosActivos,
  ] = await Promise.all([
    prisma.agencia.count(),
    prisma.agencia.count({ where: { activa: true } }),
    prisma.suscripcion.groupBy({ by: ['planId'], where: whereVigente(hoy), _count: { _all: true } }),
    // ACTIVA pero fuera de fechas (vencida por fecha, D9): no escribe en BD, solo se informa.
    prisma.suscripcion.count({
      where: { estado: 'ACTIVA', OR: [{ fechaFin: { lt: fechaHoy } }, { fechaInicio: { gt: fechaHoy } }] },
    }),
    prisma.suscripcion.count({ where: { estado: 'SUSPENDIDA' } }),
    prisma.suscripcion.count({ where: { estado: 'VENCIDA' } }),
    prisma.plan.findMany({ orderBy: [{ precioMensual: 'asc' }, { id: 'asc' }] }),
    // RN-01: el SUPER_ADMIN no cuenta como usuario de la plataforma.
    prisma.usuario.count({ where: { activo: true, rol: { not: 'SUPER_ADMIN' } } }),
  ]);

  const vigentesDe = new Map(vigentesPorPlan.map((g) => [g.planId, g._count._all]));
  const vigentes = vigentesPorPlan.reduce((acc, g) => acc + g._count._all, 0);
  // Suma de precioMensual de las suscripciones vigentes (Decimal, nunca number).
  const ingreso = sumar(...planes.map((p) => dec(p.precioMensual).mul(vigentesDe.get(p.id) || 0)));

  return {
    agencias: { total: totalAgencias, activas: agenciasActivas, inactivas: totalAgencias - agenciasActivas },
    suscripciones: { vigentes, activasVencidasPorFecha: activasNoVigentes, suspendidas, vencidas },
    planes: planes.map((p) => ({
      id: p.id, nombre: p.nombre, precioMensual: p.precioMensual, agenciasVigentes: vigentesDe.get(p.id) || 0,
    })),
    usuariosActivos,
    ingresoMensualEstimado: ingreso.toFixed(2),
  };
}

module.exports = { obtener };
