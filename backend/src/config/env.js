// Carga y valida las variables de entorno una sola vez (RNF-02: sin secretos en el repositorio).
// dotenv no pisa variables ya definidas (los tests cargan .env.test antes).
// Los mensajes de error nombran la variable pero NUNCA incluyen su valor.
require('dotenv').config();

const entero = (valor, defecto) => {
  const n = Number.parseInt(valor, 10);
  return Number.isInteger(n) ? n : defecto;
};

// Vacío o ausente = no definida (una plantilla copiada sin rellenar cuenta como ausente).
const definida = (valor) => valor !== undefined && valor !== null && String(valor).trim() !== '';

// Entero estricto (solo dígitos) dentro de [min, max]; si no está definida devuelve el valor por defecto.
const enteroEstricto = (nombre, valor, defecto, min, max = Number.MAX_SAFE_INTEGER) => {
  if (!definida(valor)) return defecto;
  const texto = String(valor).trim();
  const n = Number(texto);
  if (!/^\d+$/.test(texto) || !Number.isSafeInteger(n) || n < min || n > max) {
    throw new Error(`${nombre} debe ser un entero entre ${min} y ${max}`);
  }
  return n;
};

// Textos de ejemplo que nunca deben usarse como secreto (el valor de .env.example va vacío a propósito).
const SECRETO_DE_EJEMPLO = /^(cambiar|cambia|change|changeme|your[-_ ]?secret|tu[-_ ]?secreto|ejemplo|example|replace|reemplaz|secret|password|xxx)/i;

const validarJwtSecret = (valor) => {
  if (!definida(valor)) {
    throw new Error('Falta la variable de entorno JWT_SECRET (genera una con crypto.randomBytes(48))');
  }
  if (valor.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
  }
  if (SECRETO_DE_EJEMPLO.test(valor) || /^(.)\1+$/.test(valor)) {
    throw new Error('JWT_SECRET parece un texto de ejemplo; genera un secreto aleatorio');
  }
  return valor;
};

const NODE_ENV = process.env.NODE_ENV || 'development';

const jwtExpiresIn = definida(process.env.JWT_EXPIRES_IN) ? String(process.env.JWT_EXPIRES_IN).trim() : '8h';
// Con unidad obligatoria: jsonwebtoken trata un string sin unidad como milisegundos.
if (!/^\d+[smhd]$/.test(jwtExpiresIn) || Number.parseInt(jwtExpiresIn, 10) < 1) {
  throw new Error('JWT_EXPIRES_IN debe tener la forma <número><s|m|h|d>, por ejemplo 8h');
}

const bcryptRounds = enteroEstricto('BCRYPT_ROUNDS', process.env.BCRYPT_ROUNDS, 10, 4, 15);
if (NODE_ENV === 'production' && bcryptRounds < 10) {
  throw new Error('BCRYPT_ROUNDS debe ser al menos 10 en producción');
}

const planRegistro = definida(process.env.PLAN_REGISTRO) ? String(process.env.PLAN_REGISTRO).trim() : 'Básico';

const env = {
  NODE_ENV,
  PORT: entero(process.env.PORT, 3000),
  DATABASE_URL: process.env.DATABASE_URL,
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:5173',
  ADELANTO_MINIMO_PCT: process.env.ADELANTO_MINIMO_PCT || '30',
  TZ_NEGOCIO: process.env.TZ_NEGOCIO || 'America/Lima',
  SEED_PASSWORD: process.env.SEED_PASSWORD,
  // Seguridad (Fase 3)
  JWT_SECRET: validarJwtSecret(process.env.JWT_SECRET),
  JWT_EXPIRES_IN: jwtExpiresIn,
  BCRYPT_ROUNDS: bcryptRounds,
  AUTH_RATE_LIMIT_MAX: enteroEstricto('AUTH_RATE_LIMIT_MAX', process.env.AUTH_RATE_LIMIT_MAX, 10, 1),
  AUTH_RATE_LIMIT_WINDOW_MIN: enteroEstricto('AUTH_RATE_LIMIT_WINDOW_MIN', process.env.AUTH_RATE_LIMIT_WINDOW_MIN, 15, 1),
  PLAN_REGISTRO: planRegistro,
  DIAS_SUSCRIPCION_INICIAL: enteroEstricto('DIAS_SUSCRIPCION_INICIAL', process.env.DIAS_SUSCRIPCION_INICIAL, 30, 1, 366),
};

if (!env.DATABASE_URL) {
  throw new Error('Falta la variable de entorno DATABASE_URL');
}
if (!/^\d+(\.\d+)?$/.test(env.ADELANTO_MINIMO_PCT)) {
  throw new Error('ADELANTO_MINIMO_PCT debe ser numérico');
}

module.exports = env;
