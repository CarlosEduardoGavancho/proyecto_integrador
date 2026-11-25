// Lógica de salidas: CRUD, RN-07 (fechas/cupo), RN-08 (cupo >= ocupados, con bloqueo) y RN-17 (no borrar con reservas).
const { forTenant } = require('../../config/prisma');
const { NotFoundError, ConflictError, ValidationError } = require('../../utils/errores');
const { paginar } = require('../../utils/paginacion');
const { hoyISO, aFechaDB, aISOFecha } = require('../../utils/fechas');
const { conDisponibilidad, contarOcupados, bloquearSalida } = require('./cupos');

const INCLUDE_PAQUETE = { paquete: { select: { id: true, nombre: true, destino: true, precioPersona: true } } };
const ORDEN = [{ fechaSalida: 'asc' }, { id: 'asc' }];

// DTO: columnas @db.Date como 'YYYY-MM-DD' (mismo formato que reservas y panel).
const dto = (s) => ({ ...s, fechaSalida: aISOFecha(s.fechaSalida), fechaRegreso: aISOFecha(s.fechaRegreso) });

// RN-07. validarFutura solo si se crea o cambia fechaSalida.
function validarFechas({ fechaSalida, fechaRegreso }, validarFutura) {
  const errores = [];
  if (validarFutura && !(fechaSalida > hoyISO())) {
    errores.push({ campo: 'fechaSalida', mensaje: 'La fecha de salida debe ser futura' });
  }
  if (fechaRegreso < fechaSalida) {
    errores.push({ campo: 'fechaRegreso', mensaje: 'La fecha de regreso no puede ser anterior a la de salida' });
  }
  if (errores.length) throw new ValidationError(errores);
}

async function listarSalidas(ctx, query, paqueteId) {
  const db = forTenant(ctx.agenciaId);
  const { page, limit, skip, take } = paginar(query);
  const where = {};
  if (paqueteId !== undefined) where.paqueteId = paqueteId;
  if (query.estado) where.estado = query.estado;
  if (query.desde || query.hasta) {
    where.fechaSalida = {};
    if (query.desde) where.fechaSalida.gte = aFechaDB(query.desde);
    if (query.hasta) where.fechaSalida.lte = aFechaDB(query.hasta);
  }

  if (query.conCupo === undefined) {
    const [salidas, total] = await Promise.all([
      db.salida.findMany({ where, include: INCLUDE_PAQUETE, orderBy: ORDEN, skip, take }),
      db.salida.count({ where }),
    ]);
    return { items: (await conDisponibilidad(db, salidas)).map(dto), page, limit, total };
  }

  // conCupo depende de un valor calculado: se filtra tras calcular la disponibilidad y se pagina en memoria.
  const todas = await conDisponibilidad(db, await db.salida.findMany({ where, include: INCLUDE_PAQUETE, orderBy: ORDEN }));
  const filtradas = todas.filter((s) => (query.conCupo ? s.cupoDisponible > 0 : s.cupoDisponible <= 0));
  return { items: filtradas.slice(skip, skip + take).map(dto), page, limit, total: filtradas.length };
}

async function listar(ctx, query) {
  // El filtro ?paqueteId= se valida en el esquema y se aplica igual que en /paquetes/:id/salidas.
  return listarSalidas(ctx, query, query.paqueteId);
}

async function listarPorPaquete(ctx, paqueteId, query) {
  const paquete = await forTenant(ctx.agenciaId).paquete.findFirst({ where: { id: paqueteId }, select: { id: true } });
  if (!paquete) throw new NotFoundError('Paquete no encontrado');
  return listarSalidas(ctx, query, paqueteId);
}

async function obtener(ctx, id) {
  const db = forTenant(ctx.agenciaId);
  const salida = await db.salida.findFirst({ where: { id }, include: INCLUDE_PAQUETE });
  if (!salida) throw new NotFoundError('Salida no encontrada');
  return dto((await conDisponibilidad(db, [salida]))[0]);
}

// FASE 3: authorize('ADMIN_AGENCIA')
async function crear(ctx, paqueteId, datos) {
  const db = forTenant(ctx.agenciaId);
  const paquete = await db.paquete.findFirst({ where: { id: paqueteId }, select: { id: true } });
  if (!paquete) throw new NotFoundError('Paquete no encontrado');
  validarFechas(datos, true);
  const salida = await db.salida.create({
    data: {
      paqueteId,
      fechaSalida: aFechaDB(datos.fechaSalida),
      fechaRegreso: aFechaDB(datos.fechaRegreso),
      cupoTotal: datos.cupoTotal,
      ...(datos.estado ? { estado: datos.estado } : {}),
    },
  });
  return obtener(ctx, salida.id);
}

// FASE 3: authorize('ADMIN_AGENCIA')
async function actualizar(ctx, id, datos) {
  const db = forTenant(ctx.agenciaId);
  await db.$transaction(async (tx) => {
    // Bloqueo antes de leer ocupados (RN-08) para serializar con reservas concurrentes.
    const bloqueada = await bloquearSalida(tx, ctx.agenciaId, id);
    if (!bloqueada) throw new NotFoundError('Salida no encontrada');
    const actual = await tx.salida.findFirst({ where: { id } });

    const fechaSalida = datos.fechaSalida ?? aISOFecha(actual.fechaSalida);
    const fechaRegreso = datos.fechaRegreso ?? aISOFecha(actual.fechaRegreso);
    const cambiaSalida = datos.fechaSalida !== undefined && datos.fechaSalida !== aISOFecha(actual.fechaSalida);
    validarFechas({ fechaSalida, fechaRegreso }, cambiaSalida);

    if (datos.cupoTotal !== undefined && datos.cupoTotal !== actual.cupoTotal) {
      const ocupados = (await contarOcupados(tx, [id])).get(id) || 0;
      if (datos.cupoTotal < ocupados) {
        throw new ConflictError('CUPO_MENOR_OCUPADOS', 'El cupo total no puede ser menor que los cupos ocupados', { ocupados });
      }
    }

    const data = {};
    if (datos.fechaSalida !== undefined) data.fechaSalida = aFechaDB(datos.fechaSalida);
    if (datos.fechaRegreso !== undefined) data.fechaRegreso = aFechaDB(datos.fechaRegreso);
    if (datos.cupoTotal !== undefined) data.cupoTotal = datos.cupoTotal;
    if (datos.estado !== undefined) data.estado = datos.estado;
    await tx.salida.update({ where: { id }, data });
  });
  return obtener(ctx, id);
}

// FASE 3: authorize('ADMIN_AGENCIA')
async function eliminar(ctx, id) {
  const db = forTenant(ctx.agenciaId);
  await db.$transaction(async (tx) => {
    const bloqueada = await bloquearSalida(tx, ctx.agenciaId, id);
    if (!bloqueada) throw new NotFoundError('Salida no encontrada');
    const reservas = await tx.reserva.count({ where: { salidaId: id } });
    if (reservas > 0) {
      throw new ConflictError('TIENE_RESERVAS', 'La salida tiene reservas y no puede eliminarse', { reservas });
    }
    await tx.salida.delete({ where: { id } });
  });
}

module.exports = { listar, listarPorPaquete, obtener, crear, actualizar, eliminar };
