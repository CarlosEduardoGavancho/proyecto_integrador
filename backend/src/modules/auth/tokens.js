// Emisión y verificación de JWT (D1, D2; RNF-02). Un solo token de acceso, HS256.
// Claims: sub (id como string), rol, agenciaId (null solo para SUPER_ADMIN), tv (tokenVersion), iat, exp, iss, aud.
// Al verificar se fijan algoritmo, emisor y audiencia: evita alg:none y la confusión de algoritmos.
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const { UnauthorizedError } = require('../../utils/errores');
const { INT4_MAX } = require('../../utils/zodComun');
const { ROLES, LISTA_ROLES } = require('../../utils/roles');

const ALGORITMO = 'HS256';
const EMISOR = 'viajagest-api';
const AUDIENCIA = 'viajagest';

const enteroPositivo = (n) => Number.isInteger(n) && n > 0 && n <= INT4_MAX;

// Devuelve { token, expiraEn: ISO del exp }. tokenVersion es obligatorio (error de programación si falta).
function firmarToken({ id, rol, agenciaId, tokenVersion }) {
  if (!Number.isInteger(tokenVersion) || tokenVersion < 0) {
    throw new Error('firmarToken requiere tokenVersion entero >= 0');
  }
  if (!enteroPositivo(id)) throw new Error('firmarToken requiere un id de usuario entero positivo');
  if (!LISTA_ROLES.includes(rol)) throw new Error('firmarToken requiere un rol válido');
  const token = jwt.sign(
    { rol, agenciaId: agenciaId ?? null, tv: tokenVersion },
    env.JWT_SECRET,
    { algorithm: ALGORITMO, expiresIn: env.JWT_EXPIRES_IN, issuer: EMISOR, audience: AUDIENCIA, subject: String(id) },
  );
  const { exp } = jwt.decode(token);
  return { token, expiraEn: new Date(exp * 1000).toISOString() };
}

// Devuelve { usuarioId, rol, agenciaId, tv } o lanza UnauthorizedError (401).
function verificarToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: [ALGORITMO], issuer: EMISOR, audience: AUDIENCIA });
  } catch (err) {
    if (err && err.name === 'TokenExpiredError') throw new UnauthorizedError('El token ha expirado');
    throw new UnauthorizedError('Token inválido');
  }

  const invalido = () => new UnauthorizedError('Token inválido');
  if (!payload || typeof payload !== 'object') throw invalido();
  // Se exige vencimiento: un token sin exp no caduca nunca.
  if (!Number.isInteger(payload.exp) || !Number.isInteger(payload.iat)) throw invalido();
  if (typeof payload.sub !== 'string' || !/^\d{1,10}$/.test(payload.sub)) throw invalido();
  const usuarioId = Number(payload.sub);
  if (!enteroPositivo(usuarioId)) throw invalido();
  if (typeof payload.rol !== 'string' || !LISTA_ROLES.includes(payload.rol)) throw invalido();
  const { agenciaId } = payload;
  if (agenciaId === null) {
    if (payload.rol !== ROLES.SUPER_ADMIN) throw invalido(); // null solo para SUPER_ADMIN
  } else if (!enteroPositivo(agenciaId)) {
    throw invalido();
  } else if (payload.rol === ROLES.SUPER_ADMIN) {
    throw invalido(); // el SUPER_ADMIN no pertenece a una agencia
  }
  if (!Number.isInteger(payload.tv) || payload.tv < 0) throw invalido();

  return { usuarioId, rol: payload.rol, agenciaId, tv: payload.tv };
}

module.exports = { ALGORITMO, EMISOR, AUDIENCIA, firmarToken, verificarToken };
