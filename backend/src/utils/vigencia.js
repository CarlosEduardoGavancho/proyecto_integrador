// Vigencia de una suscripción (RN-04, D9). Puro, sin BD.
// Vigente = estado ACTIVA y fechaInicio <= hoy <= fechaFin (ambos extremos inclusive), con "hoy" en TZ_NEGOCIO.
const { hoyISO, aFechaDB, aISOFecha } = require('./fechas');

// Filtro de Prisma para suscripciones vigentes (columnas @db.Date).
const whereVigente = (hoy = hoyISO()) => ({
  estado: 'ACTIVA',
  fechaInicio: { lte: aFechaDB(hoy) },
  fechaFin: { gte: aFechaDB(hoy) },
});

// Misma regla sobre una fila ya leída. Fechas inválidas o ausentes => no vigente (falla cerrado).
const esVigente = (suscripcion, hoy = hoyISO()) => {
  if (!suscripcion || suscripcion.estado !== 'ACTIVA') return false;
  const { fechaInicio, fechaFin } = suscripcion;
  if (!(fechaInicio instanceof Date) || !(fechaFin instanceof Date)) return false;
  if (Number.isNaN(fechaInicio.getTime()) || Number.isNaN(fechaFin.getTime())) return false;
  return aISOFecha(fechaInicio) <= hoy && hoy <= aISOFecha(fechaFin);
};

module.exports = { whereVigente, esVigente };
