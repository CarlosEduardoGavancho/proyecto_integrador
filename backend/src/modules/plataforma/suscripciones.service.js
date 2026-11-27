// Servicio de suscripciones (SUPER_ADMIN, cliente base). Cubre RF-07 y RN-04:
//  - A lo sumo UNA suscripción ACTIVA por agencia: todo cambio se hace en una transacción bajo
//    SELECT ... FOR UPDATE de la fila de la agencia (bloquearAgencia).
//  - Vigente = ACTIVA y fechaInicio <= hoy <= fechaFin (D9); una ACTIVA con fechaFin pasada pasa a
//    VENCIDA solo cuando se renueva (no se escribe en lecturas).
const { prisma } = require('../../config/prisma');
const { NotFoundError, ConflictError } = require('../../utils/errores');
const { hoyISO, aFechaDB, aISOFecha } = require('../../utils/fechas');
const { esVigente } = require('../../utils/vigencia');
const { bloquearAgencia } = require('./limites');
const { suscripcionDTO } = require('./plataforma.dto');
const { DIAS_DEFECTO } = require('./suscripciones.schemas');

const MS_DIA = 24 * 60 * 60 * 1000;
const ORDEN_RECIENTE = [{ createdAt: 'desc' }, { id: 'desc' }];

// 'YYYY-MM-DD' + n días, en UTC (las columnas @db.Date no tienen zona).
const sumarDias = (iso, dias) => aISOFecha(new Date(aFechaDB(iso).getTime() + dias * MS_DIA));

// Suscripción actual de una agencia (con plan): la ACTIVA; si no hay, la más reciente; si no, null.
async function suscripcionActualDe(db, agenciaId) {
  const include = { plan: true };
  const activa = await db.suscripcion.findFirst({
    where: { agenciaId, estado: 'ACTIVA' }, include, orderBy: ORDEN_RECIENTE,
  });
  if (activa) return activa;
  const ultima = await db.suscripcion.findFirst({ where: { agenciaId }, include, orderBy: ORDEN_RECIENTE });
  return ultima || null;
}

// Asignar o renovar (RF-07). Conserva los días que quedan si la ACTIVA sigue vigente (RN-04).
async function renovar(agenciaId, { planId, dias = DIAS_DEFECTO }) {
  return prisma.$transaction(async (tx) => {
    await bloquearAgencia(tx, agenciaId);
    const agencia = await tx.agencia.findUnique({ where: { id: agenciaId }, select: { id: true } });
    if (!agencia) throw new NotFoundError('Agencia no encontrada');

    const plan = await tx.plan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundError('Plan no encontrado');
    if (!plan.activo) throw new ConflictError('PLAN_INACTIVO', 'El plan está inactivo y no puede asignarse');

    const actual = await tx.suscripcion.findFirst({
      where: { agenciaId, estado: 'ACTIVA' }, orderBy: ORDEN_RECIENTE,
    });
    const hoy = hoyISO();
    const base = actual && esVigente(actual, hoy) ? aISOFecha(actual.fechaFin) : hoy;

    // La anterior (vigente o vencida por fecha) se cierra: queda como historial.
    if (actual) await tx.suscripcion.update({ where: { id: actual.id }, data: { estado: 'VENCIDA' } });

    const nueva = await tx.suscripcion.create({
      data: {
        agenciaId,
        planId,
        estado: 'ACTIVA',
        fechaInicio: aFechaDB(hoy),
        fechaFin: aFechaDB(sumarDias(base, dias)),
      },
      include: { plan: true },
    });
    return suscripcionDTO(nueva);
  });
}

// Transiciones permitidas de PATCH /suscripciones/:id. VENCIDA no tiene salida (se renueva con POST).
const TRANSICIONES = { ACTIVA: ['SUSPENDIDA'], SUSPENDIDA: ['ACTIVA'], VENCIDA: [] };

// Suspender o reactivar (RN-04), bajo FOR UPDATE de la agencia dueña.
async function cambiarEstado(id, { estado: nuevo }) {
  return prisma.$transaction(async (tx) => {
    // La agencia dueña se conoce leyendo la suscripción; se relee tras el bloqueo.
    const previa = await tx.suscripcion.findUnique({ where: { id }, select: { agenciaId: true } });
    if (!previa) throw new NotFoundError('Suscripción no encontrada');
    await bloquearAgencia(tx, previa.agenciaId);
    const s = await tx.suscripcion.findUnique({ where: { id }, include: { plan: true } });
    if (!s) throw new NotFoundError('Suscripción no encontrada');

    if (!(TRANSICIONES[s.estado] || []).includes(nuevo)) {
      throw new ConflictError(
        'TRANSICION_INVALIDA',
        `No se puede pasar una suscripción de ${s.estado} a ${nuevo}`,
        { actual: s.estado, nuevo },
      );
    }

    if (nuevo === 'ACTIVA') {
      const otra = await tx.suscripcion.findFirst({
        where: { agenciaId: s.agenciaId, estado: 'ACTIVA', id: { not: s.id } },
      });
      if (otra) {
        throw new ConflictError(
          'SUSCRIPCION_ACTIVA_EXISTENTE',
          'La agencia ya tiene otra suscripción activa',
        );
      }
      if (aISOFecha(s.fechaFin) < hoyISO()) {
        throw new ConflictError(
          'SUSCRIPCION_EXPIRADA',
          'La suscripción ya expiró; renueve la agencia con una nueva suscripción',
        );
      }
    }

    const actualizada = await tx.suscripcion.update({
      where: { id }, data: { estado: nuevo }, include: { plan: true },
    });
    return suscripcionDTO(actualizada);
  });
}

module.exports = { sumarDias, suscripcionActualDe, renovar, cambiarEstado, TRANSICIONES };
