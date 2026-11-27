// Servicio de reservas y pasajeros: límite mensual del plan (RN-05), cupos con bloqueo (RN-09/10), precio fijo
// (RN-11), estados (RN-12/13/15), cancelación (RN-16), eliminación (RN-17), visibilidad por rol (RN-18)
// y código RES-AAAA-NNNN (RN-19).
const { forTenant, Prisma } = require('../../config/prisma');
const { NotFoundError, ForbiddenError, ConflictError } = require('../../utils/errores');
const { paginar } = require('../../utils/paginacion');
const { dec, sumar } = require('../../utils/dinero');
const { aFechaDB, aISOFecha, anioActual, inicioDiaISO, finDiaISO } = require('../../utils/fechas');
const { contarOcupados, bloquearSalida } = require('../catalogo/cupos');
const { bloquearAgencia, verificarLimite } = require('../plataforma/limites');
const {
  alcanceReservas, buscarReservaVisible, bloquearReserva, totalPagado, totalesPagadosPorReserva,
} = require('./reservas.acceso');
const {
  validarTransicion, validarAdelanto, validarSaldoCero, calcularTotal, calcularSaldo, resumenFinanciero,
} = require('./reservas.reglas');

const INCLUDE_LISTA = {
  cliente: { select: { id: true, nombres: true, apellidos: true, documento: true } },
  salida: { select: { id: true, fechaSalida: true, paquete: { select: { id: true, nombre: true, destino: true } } } },
  creadaPor: { select: { id: true, nombre: true } },
  _count: { select: { pasajeros: true } },
};

const INCLUDE_DETALLE = {
  ...INCLUDE_LISTA,
  pasajeros: { orderBy: { id: 'asc' } },
  pagos: { orderBy: [{ fechaPago: 'asc' }, { id: 'asc' }] },
};

const aFechaNull = (f) => (f ? aISOFecha(f) : null);

function dtoLista(r, pagado) {
  return {
    id: r.id,
    codigo: r.codigo,
    estado: r.estado,
    total: r.total,
    pagado: dec(pagado),
    saldo: calcularSaldo(r.total, pagado),
    cantidadPasajeros: r._count.pasajeros,
    cliente: r.cliente,
    salida: { id: r.salida.id, fechaSalida: aISOFecha(r.salida.fechaSalida), paquete: r.salida.paquete },
    creadaPor: r.creadaPor,
    createdAt: r.createdAt,
  };
}

// r debe venir con INCLUDE_DETALLE; el pagado se calcula con los pagos incluidos (Decimal).
function dtoDetalle(r) {
  const pagado = sumar(...r.pagos.map((p) => p.monto));
  return {
    ...dtoLista(r, pagado),
    precioPersona: r.precioPersona,
    observaciones: r.observaciones,
    adelantoMinimo: resumenFinanciero(r.total, pagado).adelantoMinimo,
    pasajeros: r.pasajeros.map((p) => ({
      id: p.id,
      tipoDocumento: p.tipoDocumento,
      documento: p.documento,
      nombres: p.nombres,
      apellidos: p.apellidos,
      fechaNacimiento: aFechaNull(p.fechaNacimiento),
    })),
    pagos: r.pagos,
  };
}

const filaPasajero = (agenciaId, reservaId, p) => ({
  agenciaId,
  reservaId,
  tipoDocumento: p.tipoDocumento,
  documento: p.documento,
  nombres: p.nombres,
  apellidos: p.apellidos,
  fechaNacimiento: p.fechaNacimiento ? aFechaDB(p.fechaNacimiento) : null,
});

async function leerDetalle(db, ctx, id) {
  const r = await buscarReservaVisible(db, ctx, id, { include: INCLUDE_DETALLE });
  return dtoDetalle(r);
}

// Código RES-AAAA-NNNN: se bloquea la fila de la agencia (SELECT ... FOR UPDATE, se libera al terminar
// la transacción; MySQL no tiene advisory locks de transacción) y se toma MAX+1 (nunca count()).
async function generarCodigo(tx, agenciaId) {
  await tx.$queryRaw(Prisma.sql`SELECT id FROM agencias WHERE id = ${agenciaId} FOR UPDATE`);
  const anio = anioActual();
  const filas = await tx.$queryRaw(Prisma.sql`
    SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(codigo, '-', -1) AS UNSIGNED)), 0) + 1 AS siguiente
    FROM reservas
    WHERE agenciaId = ${agenciaId} AND codigo LIKE ${`RES-${anio}-%`}`);
  return `RES-${anio}-${String(Number(filas[0].siguiente)).padStart(4, '0')}`;
}

async function listar(ctx, query) {
  const db = forTenant(ctx.agenciaId);
  const { page, limit, skip, take } = paginar(query);
  const where = { ...alcanceReservas(ctx) };
  if (query.estado) where.estado = query.estado;
  if (query.clienteId) where.clienteId = query.clienteId;
  if (query.salidaId) where.salidaId = query.salidaId;
  if (query.q) where.codigo = { contains: query.q };
  if (query.desde || query.hasta) {
    where.createdAt = {};
    // createdAt es timestamp: días completos según TZ_NEGOCIO.
    if (query.desde) where.createdAt.gte = inicioDiaISO(query.desde);
    if (query.hasta) where.createdAt.lt = finDiaISO(query.hasta);
  }

  const [total, filas] = await Promise.all([
    db.reserva.count({ where }),
    db.reserva.findMany({
      where, include: INCLUDE_LISTA, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip, take,
    }),
  ]);
  const pagados = await totalesPagadosPorReserva(db, filas.map((r) => r.id));
  return { items: filas.map((r) => dtoLista(r, pagados.get(r.id))), page, limit, total };
}

async function obtener(ctx, id) {
  return leerDetalle(forTenant(ctx.agenciaId), ctx, id);
}

async function crear(ctx, body) {
  const { agenciaId, usuarioId } = ctx;
  return forTenant(agenciaId).$transaction(async (tx) => {
    const cliente = await tx.cliente.findFirst({ where: { id: body.clienteId } });
    if (!cliente) throw new NotFoundError('Cliente no encontrado');
    if (!cliente.activo) throw new ConflictError('CLIENTE_INACTIVO', 'El cliente está inactivo');

    // 1) Bloqueo de la salida; 2) recién entonces se cuentan los ocupados (RN-10).
    const salida = await bloquearSalida(tx, agenciaId, body.salidaId);
    if (!salida) throw new NotFoundError('Salida no encontrada');
    if (salida.estado !== 'ABIERTA' || !salida.paqueteActivo) {
      throw new ConflictError('SALIDA_NO_DISPONIBLE', 'La salida no está disponible para reservar');
    }
    const ocupados = (await contarOcupados(tx, [salida.id])).get(salida.id) || 0;
    const disponibles = salida.cupoTotal - ocupados;
    const solicitados = body.pasajeros.length;
    if (solicitados > disponibles) {
      throw new ConflictError('CUPO_INSUFICIENTE', 'No hay cupos suficientes en la salida', {
        disponibles, solicitados,
      });
    }

    // RN-05: la agencia se bloquea DESPUÉS de la salida (orden salida -> agencia, ver plan 4.6).
    await bloquearAgencia(tx, agenciaId);
    await verificarLimite(tx, agenciaId, 'reservasMes');
    const codigo = await generarCodigo(tx, agenciaId);
    const reserva = await tx.reserva.create({
      data: {
        codigo,
        clienteId: cliente.id,
        salidaId: salida.id,
        creadaPorId: usuarioId,
        precioPersona: salida.precioPersona,
        total: calcularTotal(salida.precioPersona, solicitados),
        observaciones: body.observaciones ?? null,
      },
    });
    await tx.pasajero.createMany({ data: body.pasajeros.map((p) => filaPasajero(agenciaId, reserva.id, p)) });
    return leerDetalle(tx, ctx, reserva.id);
  });
}

async function actualizar(ctx, id, body) {
  const { agenciaId } = ctx;
  return forTenant(agenciaId).$transaction(async (tx) => {
    const reserva = await bloquearReserva(tx, ctx, id);
    if (reserva.estado !== 'PENDIENTE') {
      throw new ConflictError('RESERVA_NO_EDITABLE', 'Solo se pueden editar reservas pendientes', {
        estado: reserva.estado,
      });
    }

    const data = {};
    if (body.observaciones !== undefined) data.observaciones = body.observaciones;

    if (body.pasajeros) {
      const salida = await bloquearSalida(tx, agenciaId, reserva.salidaId);
      const ocupados = (await contarOcupados(tx, [salida.id])).get(salida.id) || 0;
      const actuales = await tx.pasajero.count({ where: { reservaId: id } });
      const disponibles = salida.cupoTotal - ocupados + actuales;
      const solicitados = body.pasajeros.length;
      if (solicitados > disponibles) {
        throw new ConflictError('CUPO_INSUFICIENTE', 'No hay cupos suficientes en la salida', {
          disponibles, solicitados,
        });
      }
      const total = calcularTotal(reserva.precioPersona, solicitados); // precio guardado (RN-11)
      const pagado = await totalPagado(tx, id);
      if (total.lt(pagado)) {
        throw new ConflictError('TOTAL_MENOR_PAGADO', 'El nuevo total es menor que lo ya pagado', {
          total, pagado,
        });
      }
      data.total = total;
      await tx.pasajero.deleteMany({ where: { reservaId: id } });
      await tx.pasajero.createMany({ data: body.pasajeros.map((p) => filaPasajero(agenciaId, id, p)) });
    }

    await tx.reserva.update({ where: { id }, data });
    return leerDetalle(tx, ctx, id);
  });
}

async function eliminar(ctx, id) {
  await forTenant(ctx.agenciaId).$transaction(async (tx) => {
    const reserva = await bloquearReserva(tx, ctx, id);
    const pagos = await tx.pago.count({ where: { reservaId: id } });
    if (reserva.estado !== 'PENDIENTE' || pagos > 0) {
      throw new ConflictError(
        'RESERVA_NO_EDITABLE',
        'Solo se puede eliminar una reserva pendiente sin pagos (cancélela en su lugar)',
        { estado: reserva.estado, pagos },
      );
    }
    await tx.reserva.delete({ where: { id } }); // los pasajeros caen en cascada
  });
}

async function cambiarEstado(ctx, id, { estado }) {
  return forTenant(ctx.agenciaId).$transaction(async (tx) => {
    const reserva = await bloquearReserva(tx, ctx, id); // 404 primero
    if (estado === 'COMPLETADA' && ctx.rol !== 'ADMIN_AGENCIA') { // luego 403 (RN-18)
      throw new ForbiddenError('Solo el administrador de la agencia puede completar reservas');
    }
    validarTransicion(reserva.estado, estado); // 409 transición (RN-12)
    if (estado === 'CONFIRMADA') validarAdelanto(reserva.total, await totalPagado(tx, id)); // RN-13
    if (estado === 'COMPLETADA') validarSaldoCero(reserva.total, await totalPagado(tx, id)); // RN-15
    // CANCELADA: libera cupos al dejar de contar y conserva los pagos (RN-16).
    await tx.reserva.update({ where: { id }, data: { estado } });
    return leerDetalle(tx, ctx, id);
  });
}

module.exports = { listar, obtener, crear, actualizar, eliminar, cambiarEstado };
