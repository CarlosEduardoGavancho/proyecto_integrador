// Contraseñas con bcryptjs (D5, D6; RNF-02). Política para contraseñas NUEVAS: 8 a 72 caracteres y
// como máximo 72 bytes UTF-8 (límite real de bcrypt), con al menos una letra y un dígito.
// compararPassword ejecuta SIEMPRE bcrypt.compare (contra un hash ficticio si no hay hash) para que el
// tiempo de respuesta no revele si el email existe.
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const env = require('../../config/env');

// Hash calculado al cargar el módulo con el mismo costo que los hashes reales.
const HASH_FICTICIO = bcrypt.hashSync('viajagest-hash-ficticio-no-valido', env.BCRYPT_ROUNDS);

const passwordSchema = z
  .string({ required_error: 'La contraseña es obligatoria', invalid_type_error: 'La contraseña debe ser texto' })
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .max(72, 'La contraseña no puede superar 72 caracteres')
  .refine((s) => Buffer.byteLength(s, 'utf8') <= 72, 'La contraseña no puede superar 72 bytes')
  .refine((s) => /[A-Za-z]/.test(s), 'La contraseña debe incluir al menos una letra')
  .refine((s) => /\d/.test(s), 'La contraseña debe incluir al menos un dígito');

async function hashPassword(plano) {
  return bcrypt.hash(plano, env.BCRYPT_ROUNDS);
}

// Devuelve boolean. Con hash null/undefined compara contra HASH_FICTICIO y devuelve false.
async function compararPassword(plano, hash) {
  const texto = typeof plano === 'string' ? plano : '';
  if (typeof hash !== 'string' || hash.length === 0) {
    await bcrypt.compare(texto, HASH_FICTICIO);
    return false;
  }
  return bcrypt.compare(texto, hash);
}

module.exports = { HASH_FICTICIO, passwordSchema, hashPassword, compararPassword };
