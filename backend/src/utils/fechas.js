// Fechas en la zona del negocio (America/Lima). Las columnas @db.Date se manejan como 'YYYY-MM-DD'.
const env = require('../config/env');

const TZ_NEGOCIO = env.TZ_NEGOCIO;

const partesEnZona = (fecha) => {
  const p = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_NEGOCIO, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(fecha);
  const g = (t) => p.find((x) => x.type === t).value;
  return { anio: Number(g('year')), mes: Number(g('month')), dia: Number(g('day')) };
};

const hoyISO = () => {
  const { anio, mes, dia } = partesEnZona(new Date());
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
};

const aFechaDB = (iso) => new Date(`${iso}T00:00:00.000Z`);
const aISOFecha = (fecha) => fecha.toISOString().slice(0, 10);
const anioActual = () => partesEnZona(new Date()).anio;

// Instante UTC en que empieza el día local (anio, mes 1-12, dia) en TZ_NEGOCIO.
const inicioDiaLocal = (anio, mes, dia) => {
  const base = Date.UTC(anio, mes - 1, dia);
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ_NEGOCIO, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(new Date(base));
  const g = (t) => Number(f.find((x) => x.type === t).value);
  const local = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
  return new Date(base - (local - base));
};

// Instante UTC en que empieza el día 'YYYY-MM-DD' en TZ_NEGOCIO (para columnas timestamp como
// fechaPago o createdAt; las columnas @db.Date usan aFechaDB). Ej. Lima: '2026-11-01' -> 05:00Z.
const inicioDiaISO = (iso) => {
  const [anio, mes, dia] = iso.split('-').map(Number);
  return inicioDiaLocal(anio, mes, dia);
};

// Primer instante del día siguiente a 'YYYY-MM-DD' en TZ_NEGOCIO (límite exclusivo de rangos).
const finDiaISO = (iso) => {
  const d = aFechaDB(iso);
  d.setUTCDate(d.getUTCDate() + 1);
  return inicioDiaISO(aISOFecha(d));
};

// Rango [desde, hasta) del mes en curso según TZ_NEGOCIO, como instantes (para columnas timestamp).
const rangoMesActual = () => {
  const { anio, mes } = partesEnZona(new Date());
  const siguiente = mes === 12 ? [anio + 1, 1] : [anio, mes + 1];
  return { desde: inicioDiaLocal(anio, mes, 1), hasta: inicioDiaLocal(siguiente[0], siguiente[1], 1) };
};

module.exports = {
  TZ_NEGOCIO, hoyISO, aFechaDB, aISOFecha, inicioDiaISO, finDiaISO, rangoMesActual, anioActual,
};
