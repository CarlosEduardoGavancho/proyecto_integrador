// Carga y valida las variables de entorno una sola vez.
// dotenv no pisa variables ya definidas (los tests cargan .env.test antes).
require('dotenv').config();

const entero = (valor, defecto) => {
  const n = Number.parseInt(valor, 10);
  return Number.isInteger(n) ? n : defecto;
};

const env = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: entero(process.env.PORT, 3000),
  DATABASE_URL: process.env.DATABASE_URL,
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',
  ADELANTO_MINIMO_PCT: process.env.ADELANTO_MINIMO_PCT || '30',
  TZ_NEGOCIO: process.env.TZ_NEGOCIO || 'America/Lima',
  DEV_CONTEXT_ENABLED: process.env.DEV_CONTEXT_ENABLED === 'true',
  SEED_PASSWORD: process.env.SEED_PASSWORD,
};

if (!env.DATABASE_URL) {
  throw new Error('Falta la variable de entorno DATABASE_URL');
}
if (!/^\d+(\.\d+)?$/.test(env.ADELANTO_MINIMO_PCT)) {
  throw new Error('ADELANTO_MINIMO_PCT debe ser numérico');
}

module.exports = env;
