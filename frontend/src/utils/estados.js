// Fuente única de etiquetas, tonos y opciones de selects por estado (tabla 1.4 del plan).
// Un tono 'neutro' se usa como valor por defecto cuando el dominio no define tono.

export const ESTADOS_RESERVA = [
  { valor: 'PENDIENTE', texto: 'Pendiente' },
  { valor: 'CONFIRMADA', texto: 'Confirmada' },
  { valor: 'COMPLETADA', texto: 'Completada' },
  { valor: 'CANCELADA', texto: 'Cancelada' },
];

export const ESTADOS_SALIDA = [
  { valor: 'ABIERTA', texto: 'Abierta' },
  { valor: 'CERRADA', texto: 'Cerrada' },
];

export const TIPOS_PAQUETE = [
  { valor: 'NACIONAL', texto: 'Nacional' },
  { valor: 'INTERNACIONAL', texto: 'Internacional' },
];

export const METODOS_PAGO = [
  { valor: 'EFECTIVO', texto: 'Efectivo' },
  { valor: 'TRANSFERENCIA', texto: 'Transferencia' },
  { valor: 'TARJETA', texto: 'Tarjeta' },
  { valor: 'BILLETERA_DIGITAL', texto: 'Billetera digital' },
];

export const TIPOS_DOCUMENTO = [
  { valor: 'DNI', texto: 'DNI' },
  { valor: 'CE', texto: 'Carné de extranjería' },
  { valor: 'PASAPORTE', texto: 'Pasaporte' },
];

export const ROLES = [
  { valor: 'SUPER_ADMIN', texto: 'Superadministrador' },
  { valor: 'ADMIN_AGENCIA', texto: 'Administrador' },
  { valor: 'AGENTE', texto: 'Agente' },
];

const ETIQUETAS = {
  reserva: Object.fromEntries(ESTADOS_RESERVA.map((e) => [e.valor, e.texto])),
  salida: Object.fromEntries(ESTADOS_SALIDA.map((e) => [e.valor, e.texto])),
  activo: { true: 'Activo', false: 'Inactivo' },
  agencia: { true: 'Activa', false: 'Desactivada' },
  rol: Object.fromEntries(ROLES.map((e) => [e.valor, e.texto])),
  tipoPaquete: Object.fromEntries(TIPOS_PAQUETE.map((e) => [e.valor, e.texto])),
  metodoPago: Object.fromEntries(METODOS_PAGO.map((e) => [e.valor, e.texto])),
  tipoDocumento: Object.fromEntries(TIPOS_DOCUMENTO.map((e) => [e.valor, e.texto])),
};

const TONOS = {
  reserva: { PENDIENTE: 'aviso', CONFIRMADA: 'info', COMPLETADA: 'exito', CANCELADA: 'neutro' },
  salida: { ABIERTA: 'exito', CERRADA: 'neutro' },
  activo: { true: 'exito', false: 'neutro' },
  agencia: { true: 'exito', false: 'neutro' },
};

// Clave de un valor para buscar en los mapas (booleanos incluidos).
function clave(valor) {
  return String(valor);
}

// Texto visible de un valor de un dominio. Vacío → '—'; valor desconocido → el propio valor.
export function etiqueta(dominio, valor) {
  if (valor === null || valor === undefined || valor === '') return '—';
  const mapa = ETIQUETAS[dominio];
  if (!mapa) return clave(valor);
  return mapa[clave(valor)] ?? clave(valor);
}

// Tono de la variante de Badge de un valor de un dominio. Sin tono definido → 'neutro'.
export function tono(dominio, valor) {
  const mapa = TONOS[dominio];
  if (!mapa) return 'neutro';
  return mapa[clave(valor)] ?? 'neutro';
}

// Suscripción { estado, vigente } → { texto, tono }. Distingue «Vencida por fecha» de «Vencida».
export function estadoSuscripcion(s) {
  if (!s) return { texto: '—', tono: 'neutro' };
  if (s.estado === 'ACTIVA') {
    return s.vigente
      ? { texto: 'Vigente', tono: 'exito' }
      : { texto: 'Vencida por fecha', tono: 'aviso' };
  }
  if (s.estado === 'VENCIDA') return { texto: 'Vencida', tono: 'peligro' };
  if (s.estado === 'SUSPENDIDA') return { texto: 'Suspendida', tono: 'neutro' };
  return { texto: clave(s.estado), tono: 'neutro' };
}
