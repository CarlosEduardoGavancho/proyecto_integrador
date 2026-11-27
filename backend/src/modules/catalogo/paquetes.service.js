// Lógica de paquetes turísticos: CRUD con filtros. Cubre RN-05 (límite de paquetes activos), RN-06 (vía Zod)
// y RN-17 (no borrar con reservas).
const { forTenant } = require('../../config/prisma');
const { NotFoundError, ConflictError } = require('../../utils/errores');
const { paginar } = require('../../utils/paginacion');
const { bloquearAgencia, verificarLimite } = require('../plataforma/limites');

const ORDEN = [{ nombre: 'asc' }, { id: 'asc' }];

async function listar(ctx, query) {
  const db = forTenant(ctx.agenciaId);
  const { page, limit, skip, take } = paginar(query);
  const where = {};
  if (query.destino) where.destino = { contains: query.destino };
  if (query.tipo) where.tipo = query.tipo;
  if (query.activo !== undefined) where.activo = query.activo;
  if (query.precioMin !== undefined || query.precioMax !== undefined) {
    where.precioPersona = {};
    if (query.precioMin !== undefined) where.precioPersona.gte = query.precioMin;
    if (query.precioMax !== undefined) where.precioPersona.lte = query.precioMax;
  }
  if (query.q) {
    where.OR = [
      { nombre: { contains: query.q } },
      { destino: { contains: query.q } },
      { descripcion: { contains: query.q } },
    ];
  }
  const [items, total] = await Promise.all([
    db.paquete.findMany({ where, orderBy: ORDEN, skip, take }),
    db.paquete.count({ where }),
  ]);
  return { items, page, limit, total };
}

async function obtener(ctx, id) {
  const paquete = await forTenant(ctx.agenciaId).paquete.findFirst({ where: { id } });
  if (!paquete) throw new NotFoundError('Paquete no encontrado');
  return paquete;
}

// RN-05: un paquete que nace activo cuenta contra maxPaquetes (agencia bloqueada en la misma transacción).
async function crear(ctx, datos) {
  const { agenciaId } = ctx;
  return forTenant(agenciaId).$transaction(async (tx) => {
    if (datos.activo !== false) {
      await bloquearAgencia(tx, agenciaId);
      await verificarLimite(tx, agenciaId, 'paquetes');
    }
    return tx.paquete.create({ data: datos });
  });
}

// RN-05: solo la reactivación (inactivo -> activo) consume cupo del plan; el resto de ediciones no cambia.
async function actualizar(ctx, id, datos) {
  const { agenciaId } = ctx;
  const db = forTenant(agenciaId);
  if (datos.activo !== true) {
    await obtener(ctx, id);
    return db.paquete.update({ where: { id }, data: datos });
  }
  return db.$transaction(async (tx) => {
    await bloquearAgencia(tx, agenciaId);
    const actual = await tx.paquete.findFirst({ where: { id } });
    if (!actual) throw new NotFoundError('Paquete no encontrado'); // 404 primero
    if (!actual.activo) await verificarLimite(tx, agenciaId, 'paquetes');
    return tx.paquete.update({ where: { id }, data: datos });
  });
}

// RN-17: con salidas que tengan reservas -> 409; si no, borra salidas y paquete en una transacción.
async function eliminar(ctx, id) {
  const db = forTenant(ctx.agenciaId);
  await obtener(ctx, id);
  await db.$transaction(async (tx) => {
    const reservas = await tx.reserva.count({ where: { salida: { paqueteId: id } } });
    if (reservas > 0) {
      throw new ConflictError(
        'TIENE_RESERVAS',
        'El paquete tiene salidas con reservas; desactívelo en lugar de eliminarlo',
        { reservas },
      );
    }
    await tx.salida.deleteMany({ where: { paqueteId: id } });
    await tx.paquete.delete({ where: { id } });
  });
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
