// RN-05 (límites del plan) y consulta de vigencia (RN-04). D10: se aplica dentro de la transacción que
// crea o reactiva el recurso, después de bloquear la fila de la agencia (SELECT ... FOR UPDATE).
// `null` en un límite = ilimitado. `db` puede ser el cliente base, un cliente forTenant o un tx.
const { Prisma } = require('../../config/prisma');
const { rangoMesActual } = require('../../utils/fechas');
const { ConflictError, ForbiddenError } = require('../../utils/errores');
const { whereVigente } = require('../../utils/vigencia');

const RECURSOS = { usuarios: 'maxUsuarios', reservasMes: 'maxReservasMes', paquetes: 'maxPaquetes' };
const ETIQUETAS = { usuarios: 'usuarios activos', reservasMes: 'reservas del mes', paquetes: 'paquetes activos' };

// Serializa las altas concurrentes de la misma agencia. Debe llamarse dentro de una transacción.
async function bloquearAgencia(tx, agenciaId) {
  await tx.$queryRaw(Prisma.sql`SELECT id FROM agencias WHERE id = ${agenciaId} FOR UPDATE`);
}

// Suscripción ACTIVA y dentro de fechas (con su plan) o null.
async function suscripcionVigente(db, agenciaId) {
  const s = await db.suscripcion.findFirst({
    where: { agenciaId, ...whereVigente() },
    include: { plan: true },
  });
  return s || null;
}

async function contarUso(db, agenciaId, recurso) {
  switch (recurso) {
    case 'usuarios':
      return db.usuario.count({ where: { agenciaId, activo: true } });
    case 'reservasMes': {
      const { desde, hasta } = rangoMesActual();
      // Cuentan todas las reservas creadas en el mes, incluidas las canceladas (D10).
      return db.reserva.count({ where: { agenciaId, createdAt: { gte: desde, lt: hasta } } });
    }
    case 'paquetes':
      return db.paquete.count({ where: { agenciaId, activo: true } });
    default:
      throw new Error(`Recurso de plan desconocido: ${recurso}`);
  }
}

// Precondición: bloquearAgencia(tx, agenciaId) en la misma transacción.
async function verificarLimite(tx, agenciaId, recurso) {
  if (!RECURSOS[recurso]) throw new Error(`Recurso de plan desconocido: ${recurso}`);
  const vigente = await suscripcionVigente(tx, agenciaId);
  if (!vigente) {
    // Defensivo: la ruta ya pasó por subscription.
    throw new ForbiddenError(
      'La suscripción de la agencia no está vigente; solo se permiten consultas',
      'SUSCRIPCION_NO_VIGENTE',
    );
  }
  const { plan } = vigente;
  const limite = plan[RECURSOS[recurso]];
  if (limite === null || limite === undefined) return; // ilimitado
  const usados = await contarUso(tx, agenciaId, recurso);
  if (usados >= limite) {
    throw new ConflictError(
      'LIMITE_PLAN',
      `Se alcanzó el límite de ${ETIQUETAS[recurso]} del plan ${plan.nombre}`,
      { recurso, limite, usados },
    );
  }
}

// Consumo = { usuarios: { usados, limite }, reservasMes: { usados, limite }, paquetes: { usados, limite } }.
// limite = null si es ilimitado o si no hay suscripción vigente.
async function consumo(db, agenciaId) {
  const vigente = await suscripcionVigente(db, agenciaId);
  const resultado = {};
  for (const recurso of Object.keys(RECURSOS)) {
    const usados = await contarUso(db, agenciaId, recurso);
    const limite = vigente ? vigente.plan[RECURSOS[recurso]] ?? null : null;
    resultado[recurso] = { usados, limite };
  }
  return resultado;
}

module.exports = { RECURSOS, bloquearAgencia, suscripcionVigente, contarUso, verificarLimite, consumo };
