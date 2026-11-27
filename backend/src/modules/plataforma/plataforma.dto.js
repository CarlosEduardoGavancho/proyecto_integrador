// DTOs de la plataforma (2.2 del plan): Suscripcion y Agencia. Los comparten planes, agencias, suscripciones,
// mi-agencia y el registro público (RN-04: "vigente" se calcula con la misma regla que el middleware subscription).
// Nunca incluyen datos de usuarios; el admin de una agencia se expone solo con USUARIO_PUBLICO.
const { aISOFecha } = require('../../utils/fechas');
const { esVigente } = require('../../utils/vigencia');

// Suscripcion: s es una fila de Prisma con `plan` incluido. Las fechas @db.Date salen como 'YYYY-MM-DD'.
function suscripcionDTO(s) {
  return {
    id: s.id,
    agenciaId: s.agenciaId,
    estado: s.estado,
    fechaInicio: aISOFecha(s.fechaInicio),
    fechaFin: aISOFecha(s.fechaFin),
    vigente: esVigente(s),
    plan: {
      id: s.plan.id,
      nombre: s.plan.nombre,
      precioMensual: s.plan.precioMensual,
      maxUsuarios: s.plan.maxUsuarios,
      maxReservasMes: s.plan.maxReservasMes,
      maxPaquetes: s.plan.maxPaquetes,
    },
    createdAt: s.createdAt,
  };
}

// "Suscripción actual" de una agencia: la ACTIVA (aunque esté vencida por fecha, `vigente: false`);
// si no hay ninguna ACTIVA, la más reciente por createdAt; sin suscripciones, null. Recibe filas de Prisma.
function elegirSuscripcionActual(suscripciones) {
  if (!suscripciones || suscripciones.length === 0) return null;
  const masReciente = (a, b) => {
    const dt = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    return dt !== 0 ? dt : b.id - a.id;
  };
  const activas = suscripciones.filter((s) => s.estado === 'ACTIVA').sort(masReciente);
  if (activas.length > 0) return activas[0];
  return [...suscripciones].sort(masReciente)[0];
}

// Agencia: a es una fila de Prisma; suscripcionActual es una fila de Prisma con `plan` (o null), no un DTO.
function agenciaDTO(a, suscripcionActual = null) {
  return {
    id: a.id,
    nombre: a.nombre,
    ruc: a.ruc,
    email: a.email,
    telefono: a.telefono ?? null,
    activa: a.activa,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt,
    suscripcionActual: suscripcionActual ? suscripcionDTO(suscripcionActual) : null,
  };
}

module.exports = { suscripcionDTO, agenciaDTO, elegirSuscripcionActual };
