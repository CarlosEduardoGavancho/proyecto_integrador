// Lógica de pagos de una reserva: listado y registro (RN-14; RN-18 por alcance de agente).
// Los pagos no se editan ni se eliminan. El registro corre bajo bloqueo de la reserva.
const { forTenant } = require('../../config/prisma');
const { dec, sumar } = require('../../utils/dinero');
const { inicioDiaISO } = require('../../utils/fechas');
const { bloquearReserva, buscarReservaVisible, totalPagado } = require('./reservas.acceso');
const { validarPago, calcularSaldo } = require('./reservas.reglas');

async function listar(ctx, reservaId) {
  const db = forTenant(ctx.agenciaId);
  const reserva = await buscarReservaVisible(db, ctx, reservaId);
  const pagos = await db.pago.findMany({ where: { reservaId }, orderBy: [{ fechaPago: 'asc' }, { id: 'asc' }] });
  const pagado = sumar(...pagos.map((p) => p.monto));
  const total = dec(reserva.total);
  return { pagos, total, pagado, saldo: calcularSaldo(total, pagado) };
}

async function registrar(ctx, reservaId, datos) {
  return forTenant(ctx.agenciaId).$transaction(async (tx) => {
    // 404 (ajena u otro agente) antes que cualquier regla de negocio.
    const reserva = await bloquearReserva(tx, ctx, reservaId);
    const pagadoAntes = await totalPagado(tx, reservaId);
    const monto = dec(datos.monto);
    validarPago(reserva.estado, reserva.total, pagadoAntes, monto);

    const pago = await tx.pago.create({
      data: {
        reservaId,
        registradoPorId: ctx.usuarioId,
        monto,
        metodo: datos.metodo,
        referencia: datos.referencia ?? null,
        // fechaPago es timestamp: el día se ancla al inicio del día en TZ_NEGOCIO (no a 00:00 UTC, que en
        // Lima cae el día anterior y movería el pago de mes en el panel).
        ...(datos.fechaPago ? { fechaPago: inicioDiaISO(datos.fechaPago) } : {}),
      },
    });

    const pagado = sumar(pagadoAntes, monto);
    return {
      pago,
      total: reserva.total,
      pagado,
      saldo: calcularSaldo(reserva.total, pagado),
      estadoReserva: reserva.estado,
    };
  });
}

module.exports = { listar, registrar };
