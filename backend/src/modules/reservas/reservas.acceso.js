// Acceso a reservas respetando agencia y rol (RN-18: el AGENTE solo ve las suyas) y totales de pagos.
// bloquearReserva toma SELECT ... FOR UPDATE para serializar cambios de estado y pagos.
const { Prisma } = require('../../config/prisma');
const { NotFoundError } = require('../../utils/errores');
const { dec } = require('../../utils/dinero');

const alcanceReservas = (ctx) => (ctx.rol === 'AGENTE' ? { creadaPorId: ctx.usuarioId } : {});

async function buscarReservaVisible(db, ctx, id, { include } = {}) {
  const reserva = await db.reserva.findFirst({ where: { id, ...alcanceReservas(ctx) }, include });
  if (!reserva) throw new NotFoundError('Reserva no encontrada');
  return reserva;
}

// Debe llamarse dentro de una transacción. 404 si no existe o no es visible para el usuario.
async function bloquearReserva(tx, ctx, id) {
  const filtroAgente = ctx.rol === 'AGENTE' ? Prisma.sql`AND r.creadaPorId = ${ctx.usuarioId}` : Prisma.empty;
  const filas = await tx.$queryRaw(Prisma.sql`
    SELECT r.id, r.salidaId, r.clienteId, r.creadaPorId, r.estado,
           r.precioPersona, r.total
    FROM reservas r
    WHERE r.id = ${id} AND r.agenciaId = ${ctx.agenciaId} ${filtroAgente}
    FOR UPDATE`);
  if (filas.length === 0) throw new NotFoundError('Reserva no encontrada');
  const f = filas[0];
  return {
    id: Number(f.id),
    salidaId: Number(f.salidaId),
    clienteId: Number(f.clienteId),
    creadaPorId: Number(f.creadaPorId),
    estado: f.estado,
    precioPersona: dec(f.precioPersona),
    total: dec(f.total),
  };
}

async function totalPagado(db, reservaId) {
  const r = await db.pago.aggregate({ where: { reservaId }, _sum: { monto: true } });
  return dec(r._sum.monto);
}

// Map<reservaId, Decimal> (0 para reservas sin pagos).
async function totalesPagadosPorReserva(db, reservaIds) {
  const mapa = new Map(reservaIds.map((id) => [id, dec(0)]));
  if (reservaIds.length === 0) return mapa;
  const filas = await db.pago.groupBy({
    by: ['reservaId'],
    where: { reservaId: { in: reservaIds } },
    _sum: { monto: true },
  });
  for (const f of filas) mapa.set(f.reservaId, dec(f._sum.monto));
  return mapa;
}

module.exports = { alcanceReservas, buscarReservaVisible, bloquearReserva, totalPagado, totalesPagadosPorReserva };
