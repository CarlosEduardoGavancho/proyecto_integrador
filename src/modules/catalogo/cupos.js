// Cálculo de cupos de una salida (RN-10): ocupados = pasajeros de reservas PENDIENTE/CONFIRMADA.
// bloquearSalida serializa reservas concurrentes con SELECT ... FOR UPDATE.
const { Prisma } = require('../../config/prisma');
const { dec } = require('../../utils/dinero');

const ESTADOS_QUE_OCUPAN = ['PENDIENTE', 'CONFIRMADA'];

// db: forTenant(...) o tx. Devuelve Map<salidaId, ocupados> (0 si no hay reservas).
async function contarOcupados(db, salidaIds) {
  const mapa = new Map(salidaIds.map((id) => [id, 0]));
  if (salidaIds.length === 0) return mapa;
  const reservas = await db.reserva.findMany({
    where: { salidaId: { in: salidaIds }, estado: { in: ESTADOS_QUE_OCUPAN } },
    select: { salidaId: true, _count: { select: { pasajeros: true } } },
  });
  for (const r of reservas) mapa.set(r.salidaId, mapa.get(r.salidaId) + r._count.pasajeros);
  return mapa;
}

async function conDisponibilidad(db, salidas) {
  const ocupados = await contarOcupados(db, salidas.map((s) => s.id));
  return salidas.map((s) => {
    const cupoOcupado = ocupados.get(s.id) || 0;
    return { ...s, cupoOcupado, cupoDisponible: s.cupoTotal - cupoOcupado };
  });
}

// Debe llamarse dentro de una transacción. Devuelve null si la salida no existe en la agencia.
// MySQL: se bloquea solo la fila de la salida (SELECT ... FOR UPDATE, sin JOIN para que funcione igual en
// MySQL 8 y MariaDB) y el paquete se lee después con una consulta normal. La transacción debe ser
// READ COMMITTED (ver config/prisma.js) para que el conteo posterior de ocupados vea lo ya confirmado.
async function bloquearSalida(tx, agenciaId, salidaId) {
  const filas = await tx.$queryRaw(Prisma.sql`
    SELECT id, cupoTotal, estado, fechaSalida, paqueteId
    FROM salidas
    WHERE id = ${salidaId} AND agenciaId = ${agenciaId}
    FOR UPDATE`);
  if (filas.length === 0) return null;
  const f = filas[0];
  const paquete = await tx.paquete.findFirst({
    where: { id: Number(f.paqueteId), agenciaId },
    select: { activo: true, precioPersona: true },
  });
  return {
    id: Number(f.id),
    cupoTotal: Number(f.cupoTotal),
    estado: f.estado,
    fechaSalida: f.fechaSalida,
    paqueteId: Number(f.paqueteId),
    paqueteActivo: Boolean(paquete && paquete.activo),
    precioPersona: dec(paquete ? paquete.precioPersona : 0),
  };
}

module.exports = { ESTADOS_QUE_OCUPAN, contarOcupados, conDisponibilidad, bloquearSalida };
