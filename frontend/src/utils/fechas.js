// Fechas. Las fechas 'YYYY-MM-DD' se procesan como calendario, sin new Date(str) (evita desfase UTC).
// «Hoy» siempre en America/Lima.

const ZONA = 'America/Lima';
const GUION = '—';
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIA_MS = 24 * 60 * 60 * 1000;

const PARTES_LIMA = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONA,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

// Partes de calendario 'YYYY-MM-DD' → { y, m, d } o null si no es una fecha real.
function partirFecha(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof s === 'string' ? s : '');
  if (!m) return null;
  const y = Number(m[1]);
  const mes = Number(m[2]);
  const d = Number(m[3]);
  const ms = Date.UTC(y, mes - 1, d);
  const f = new Date(ms);
  if (f.getUTCFullYear() !== y || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return { y, m: mes, d };
}

// Días desde epoch de una fecha de calendario (sin zona horaria).
function diaNumero({ y, m, d }) {
  return Math.round(Date.UTC(y, m - 1, d) / DIA_MS);
}

function aIso({ y, m, d }) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Fecha de hoy en Lima, 'YYYY-MM-DD'.
export function hoyLima() {
  const partes = Object.fromEntries(
    PARTES_LIMA.formatToParts(new Date()).map((p) => [p.type, p.value]),
  );
  return `${partes.year}-${partes.month}-${partes.day}`;
}

// Fecha de mañana en Lima, 'YYYY-MM-DD'.
export function mananaLima() {
  const hoy = partirFecha(hoyLima());
  return aIso(aPartes(diaNumero(hoy) + 1));
}

function aPartes(numero) {
  const f = new Date(numero * DIA_MS);
  return { y: f.getUTCFullYear(), m: f.getUTCMonth() + 1, d: f.getUTCDate() };
}

// 'YYYY-MM-DD' → '1 dic 2026'; inválido o vacío → '—'.
export function formatearFecha(s) {
  const p = partirFecha(s);
  if (!p) return GUION;
  return `${p.d} ${MESES[p.m - 1]} ${p.y}`;
}

// Timestamp ISO → '1 dic 2026, 10:30' en hora de Lima; inválido o vacío → '—'.
export function formatearFechaHora(iso) {
  if (!iso) return GUION;
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return GUION;
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONA,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(fecha)
      .map((p) => [p.type, p.value]),
  );
  const hora = `${partes.hour}:${partes.minute}`;
  return `${Number(partes.day)} ${MESES[Number(partes.month) - 1]} ${partes.year}, ${hora}`;
}

// Días desde hoy (Lima) hasta la fecha 'YYYY-MM-DD': positivo si es futura, negativo si ya pasó; inválido → null.
export function diasHasta(s) {
  const destino = partirFecha(s);
  if (!destino) return null;
  return diaNumero(destino) - diaNumero(partirFecha(hoyLima()));
}
