// Resumen del panel de la agencia: reservas por estado, ingresos del mes y salidas próximas con cupo bajo.
// Cubre RN-10 (cupos vía conDisponibilidad, que usa ESTADOS_QUE_OCUPAN) y RN-18 (el AGENTE solo ve sus reservas e ingresos).
const { forTenant } = require('../../config/prisma');
const { alcanceReservas } = require('../reservas/reservas.acceso');
const { conDisponibilidad } = require('../catalogo/cupos');
const { dec } = require('../../utils/dinero');
const { hoyISO, aFechaDB, aISOFecha, rangoMesActual } = require('../../utils/fechas');

const ESTADOS_RESERVA = ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA'];
const DIAS_VENTANA_SALIDAS = 30;
const CUPO_DISPONIBLE_BAJO = 5;
const MAX_SALIDAS_PROXIMAS = 10;

const sumarDias = (iso, dias) =>
  aISOFecha(new Date(aFechaDB(iso).getTime() + dias * 24 * 60 * 60 * 1000));

// Conteo por estado; los estados sin reservas aparecen con 0.
async function reservasPorEstado(db, ctx) {
  const filas = await db.reserva.groupBy({
    by: ['estado'],
    where: alcanceReservas(ctx),
    _count: { _all: true },
  });
  const resultado = Object.fromEntries(ESTADOS_RESERVA.map((estado) => [estado, 0]));
  for (const fila of filas) resultado[fila.estado] = fila._count._all;
  return resultado;
}

// Suma de pagos registrados en el mes en curso (TZ_NEGOCIO). Devuelve string con 2 decimales.
async function ingresosMes(db, ctx) {
  const { desde, hasta } = rangoMesActual();
  const r = await db.pago.aggregate({
    where: { fechaPago: { gte: desde, lt: hasta }, reserva: alcanceReservas(ctx) },
    _sum: { monto: true },
  });
  return dec(r._sum.monto).toFixed(2);
}

// Salidas ABIERTAS entre hoy y hoy+30 con cupoDisponible <= 5, ordenadas por fecha, máximo 10.
async function salidasProximas(db) {
  const hoy = hoyISO();
  const limite = sumarDias(hoy, DIAS_VENTANA_SALIDAS);
  const salidas = await db.salida.findMany({
    where: { estado: 'ABIERTA', fechaSalida: { gte: aFechaDB(hoy), lte: aFechaDB(limite) } },
    include: { paquete: { select: { id: true, nombre: true, destino: true, precioPersona: true } } },
    orderBy: { fechaSalida: 'asc' },
  });
  const conDisponibles = await conDisponibilidad(db, salidas);
  return conDisponibles
    .filter((s) => s.cupoDisponible <= CUPO_DISPONIBLE_BAJO)
    .slice(0, MAX_SALIDAS_PROXIMAS)
    .map((s) => ({
      id: s.id,
      fechaSalida: aISOFecha(s.fechaSalida),
      fechaRegreso: aISOFecha(s.fechaRegreso),
      cupoTotal: s.cupoTotal,
      cupoOcupado: s.cupoOcupado,
      cupoDisponible: s.cupoDisponible,
      paquete: s.paquete,
    }));
}

async function obtenerResumen(ctx) {
  const db = forTenant(ctx.agenciaId);
  const [reservas, ingresos, salidas] = await Promise.all([
    reservasPorEstado(db, ctx),
    ingresosMes(db, ctx),
    salidasProximas(db),
  ]);
  return { reservasPorEstado: reservas, ingresosMes: ingresos, salidasProximas: salidas };
}

module.exports = { obtenerResumen };
