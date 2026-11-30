// Almacenamiento del token en sessionStorage (muere al cerrar la pestaña) con copia en memoria.
const CLAVE_TOKEN = 'vg.token';
const CLAVE_EXPIRA = 'vg.expiraEn';

let memoria = { token: null, expiraEn: null };

function almacen() {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function aMilisegundos(expiraEn) {
  if (expiraEn === null || expiraEn === undefined || expiraEn === '') return NaN;
  if (typeof expiraEn === 'number') return expiraEn < 1e12 ? expiraEn * 1000 : expiraEn;
  const n = Date.parse(expiraEn);
  return n;
}

export function guardarSesion({ token, expiraEn }) {
  memoria = { token, expiraEn: expiraEn ?? null };
  const s = almacen();
  if (!s) return;
  s.setItem(CLAVE_TOKEN, token);
  if (expiraEn) s.setItem(CLAVE_EXPIRA, String(expiraEn));
  else s.removeItem(CLAVE_EXPIRA);
}

export function borrarSesion() {
  memoria = { token: null, expiraEn: null };
  const s = almacen();
  if (!s) return;
  s.removeItem(CLAVE_TOKEN);
  s.removeItem(CLAVE_EXPIRA);
}

export function leerExpiracion() {
  const s = almacen();
  return memoria.expiraEn ?? (s ? s.getItem(CLAVE_EXPIRA) : null);
}

// Devuelve el token o null; si la expiración ya pasó, limpia la sesión.
export function leerToken() {
  const s = almacen();
  const token = memoria.token ?? (s ? s.getItem(CLAVE_TOKEN) : null);
  if (!token) return null;
  const expiraEn = leerExpiracion();
  const ms = aMilisegundos(expiraEn);
  if (expiraEn && !Number.isNaN(ms) && ms <= Date.now()) {
    borrarSesion();
    return null;
  }
  return token;
}
