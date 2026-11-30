// Validadores de formato y ayuda. Devuelven un mensaje (string) o null si el valor es aceptable.
// El backend decide: estas reglas solo evitan viajes inútiles y orientan a la persona.
import { esMontoValido } from './dinero.js';

const texto = (v) => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v));

export function requerido(v, mensaje = 'Este campo es obligatorio') {
  return texto(v).trim() === '' ? mensaje : null;
}

export function largoMax(v, n) {
  return texto(v).trim().length > n ? `Máximo ${n} caracteres` : null;
}

// Opcional: vacío es válido. Para exigirlo, combínalo con `requerido`.
export function email(v) {
  const t = texto(v).trim();
  if (t === '') return null;
  if (t.length > 120) return 'Máximo 120 caracteres';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t) ? null : 'Escribe un correo válido, por ejemplo nombre@agencia.pe';
}

export function dni(tipo, doc) {
  if (tipo !== 'DNI') return null;
  return /^\d{8}$/.test(texto(doc).trim()) ? null : 'El DNI debe tener 8 dígitos';
}

export function ruc(v) {
  return /^\d{11}$/.test(texto(v).trim()) ? null : 'El RUC debe tener 11 dígitos';
}

export function passwordNueva(v) {
  const t = texto(v);
  if (t.length < 8) return 'Usa al menos 8 caracteres';
  if (t.length > 72 || new TextEncoder().encode(t).length > 72) return 'Máximo 72 caracteres';
  if (!/[A-Za-z]/.test(t)) return 'Incluye al menos una letra';
  if (!/\d/.test(t)) return 'Incluye al menos un número';
  return null;
}

export function monto(v) {
  return esMontoValido(texto(v).trim())
    ? null
    : 'Escribe un monto mayor que 0, con hasta 2 decimales (máximo 99,999,999.99)';
}

export function entero(v, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const t = texto(v).trim();
  if (!/^\d+$/.test(t)) return 'Escribe un número entero';
  const n = Number(t);
  if (n < min || n > max) {
    if (max === Number.MAX_SAFE_INTEGER) return `Debe ser ${min} o más`;
    return `Debe estar entre ${min} y ${max}`;
  }
  return null;
}

export function fecha(v) {
  const t = texto(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return 'Elige una fecha válida';
  const [y, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const f = new Date(Date.UTC(y, mes - 1, d));
  const real = f.getUTCFullYear() === y && f.getUTCMonth() === mes - 1 && f.getUTCDate() === d;
  return real ? null : 'Elige una fecha válida';
}
