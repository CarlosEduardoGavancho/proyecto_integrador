// Aritmética monetaria en céntimos enteros. Nunca se usan floats para montos.
// Entrada: string decimal ("1500", "1500.5", "1500.00") o número.

const SIN_VALOR = NaN;

// Convierte a céntimos (entero). Devuelve NaN si el valor no es un monto válido (máx. 2 decimales).
export function aCentimos(v) {
  let s;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return SIN_VALOR;
    s = v.toFixed(2);
  } else if (typeof v === 'string') {
    s = v.trim();
  } else {
    return SIN_VALOR;
  }
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return SIN_VALOR;
  const entero = Number(m[2]);
  const cents = Number((m[3] ?? '').padEnd(2, '0'));
  const total = entero * 100 + cents;
  return m[1] ? -total : total;
}

// Convierte céntimos enteros a string decimal con 2 decimales: 150050 → "1500.50".
export function deCentimos(c) {
  const signo = c < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(c));
  const entero = Math.floor(abs / 100);
  const cents = String(abs % 100).padStart(2, '0');
  return `${signo}${entero}.${cents}`;
}

// Precio (string) × cantidad entera → string decimal.
export function multiplicar(precio, n) {
  return deCentimos(Math.round(aCentimos(precio) * n));
}

// a − b → string decimal.
export function restar(a, b) {
  return deCentimos(aCentimos(a) - aCentimos(b));
}

// Compara dos montos: -1 si a < b, 0 si son iguales, 1 si a > b.
export function compararMontos(a, b) {
  return Math.sign(aCentimos(a) - aCentimos(b));
}

// Monto válido para formularios: texto con hasta 2 decimales, mayor que 0 y ≤ 99999999.99.
export function esMontoValido(v) {
  if (typeof v !== 'string') return false;
  if (!/^\d+(\.\d{1,2})?$/.test(v)) return false;
  const c = aCentimos(v);
  return c > 0 && c <= 9999999999;
}
