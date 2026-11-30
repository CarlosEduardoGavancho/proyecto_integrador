// Formateo para mostrar en pantalla. Los montos llegan como string decimal desde el backend.
import { aCentimos } from './dinero.js';

const GUION = '—';

const FORMATO_SOLES = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const FORMATO_NUMERO = new Intl.NumberFormat('es-PE');

function vacio(v) {
  return v === null || v === undefined || v === '';
}

// "1500" | "1500.5" | 1500 → "S/ 1,500.00"; vacío o inválido → "—".
export function formatearSoles(v) {
  if (vacio(v)) return GUION;
  const c = aCentimos(v);
  if (Number.isNaN(c)) return GUION;
  return FORMATO_SOLES.format(c / 100);
}

// Número entero o decimal con separadores es-PE; vacío → "—".
export function formatearNumero(n) {
  if (vacio(n) || !Number.isFinite(Number(n))) return GUION;
  return FORMATO_NUMERO.format(Number(n));
}

// { nombres, apellidos } → "Ana Pérez". Ignora partes vacías.
export function nombreCompleto({ nombres, apellidos } = {}) {
  return [nombres, apellidos]
    .map((p) => (typeof p === 'string' ? p.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

// Límite de un plan o consumo: null significa ilimitado.
export function formatearLimite(n) {
  if (n === null) return 'Ilimitado';
  return formatearNumero(n);
}
