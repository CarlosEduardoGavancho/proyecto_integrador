// Límite de intentos por IP para /auth/login y /auth/register-agencia (D7, RNF-02).
// Una instancia por ruta (contadores separados). Al superarlo: 429 DEMASIADAS_SOLICITUDES con el formato estándar.
// Los contadores viven en memoria y se basan en la IP (detrás de un proxy habría que configurar trust proxy).
const rateLimit = require('express-rate-limit');
const env = require('../config/env');
const { TooManyRequestsError } = require('../utils/errores');

function crearLimitadorAuth({ max = env.AUTH_RATE_LIMIT_MAX, ventanaMin = env.AUTH_RATE_LIMIT_WINDOW_MIN } = {}) {
  return rateLimit({
    windowMs: ventanaMin * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res, next) => next(new TooManyRequestsError('Demasiados intentos; intente más tarde')),
  });
}

module.exports = { crearLimitadorAuth };
