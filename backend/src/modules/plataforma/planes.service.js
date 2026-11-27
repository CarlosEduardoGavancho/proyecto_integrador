// Servicio de planes (SUPER_ADMIN, cliente base: Plan no es modelo tenant). Define los límites de RN-05
// (null = ilimitado). Bajar un límite por debajo del uso actual está permitido: solo impide nuevas altas.
// Un plan con suscripciones no se elimina (PLAN_EN_USO): se desactiva con activo:false.
const { prisma, Prisma } = require('../../config/prisma');
const { NotFoundError, ConflictError } = require('../../utils/errores');
const { paginar } = require('../../utils/paginacion');

const noEncontrado = () => new NotFoundError('Plan no encontrado');
const duplicado = () => new ConflictError('PLAN_DUPLICADO', 'Ya existe un plan con ese nombre');

async function buscar(id) {
  const plan = await prisma.plan.findUnique({ where: { id } });
  if (!plan) throw noEncontrado();
  return plan;
}

// query: { page, limit, activo? } ya validado. Orden: precioMensual asc, id asc.
async function listar(query) {
  const where = {};
  if (query.activo !== undefined) where.activo = query.activo;
  const { page, limit, skip, take } = paginar(query);
  const [total, items] = await Promise.all([
    prisma.plan.count({ where }),
    prisma.plan.findMany({ where, orderBy: [{ precioMensual: 'asc' }, { id: 'asc' }], skip, take }),
  ]);
  return { items, page, limit, total };
}

// Plan & { agenciasConSuscripcionActiva }: suscripciones en estado ACTIVA con este plan (a lo sumo una por
// agencia, RN-04), aunque alguna esté vencida por fecha.
async function obtener(id) {
  const plan = await buscar(id);
  const agenciasConSuscripcionActiva = await prisma.suscripcion.count({
    where: { planId: id, estado: 'ACTIVA' },
  });
  return { ...plan, agenciasConSuscripcionActiva };
}

// El nombre es único; se comprueba antes y la restricción (P2002 -> PLAN_DUPLICADO) cierra la carrera.
async function crear(datos) {
  const existente = await prisma.plan.findUnique({ where: { nombre: datos.nombre } });
  if (existente) throw duplicado();
  return prisma.plan.create({ data: datos });
}

async function actualizar(id, datos) {
  await buscar(id);
  if (datos.nombre !== undefined) {
    const otro = await prisma.plan.findUnique({ where: { nombre: datos.nombre } });
    if (otro && otro.id !== id) throw duplicado();
  }
  return prisma.plan.update({ where: { id }, data: datos });
}

async function eliminar(id) {
  await buscar(id);
  const usos = await prisma.suscripcion.count({ where: { planId: id } });
  if (usos > 0) {
    throw new ConflictError(
      'PLAN_EN_USO',
      'El plan tiene suscripciones y no puede eliminarse; desactívelo con activo: false',
    );
  }
  try {
    await prisma.plan.delete({ where: { id } });
  } catch (err) {
    // Carrera: una suscripción se creó entre el conteo y el borrado (clave foránea).
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
      throw new ConflictError(
        'PLAN_EN_USO',
        'El plan tiene suscripciones y no puede eliminarse; desactívelo con activo: false',
      );
    }
    throw err;
  }
}

module.exports = { listar, obtener, crear, actualizar, eliminar };
