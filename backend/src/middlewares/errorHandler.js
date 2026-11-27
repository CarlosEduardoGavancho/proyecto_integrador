// Manejador global de errores: formato { error: { code, message, details? } }.
// Nunca registra req.body (puede contener contraseñas): solo se imprime el error en consola.
const { Prisma } = require('@prisma/client');
const { ZodError } = require('zod');
const { AppError } = require('../utils/errores');
const validate = require('./validate');

const respuesta = (res, status, code, message, details) => {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(status).json({ error });
};

// P2002 (único violado): en MySQL meta.target suele ser el nombre del índice (p. ej. usuarios_email_key),
// aunque puede ser un array de campos. Se busca por token para no confundir nombres parecidos.
const objetivoUnico = (err) => {
  const t = err.meta && err.meta.target;
  return (Array.isArray(t) ? t.join('_') : String(t || '')).toLowerCase();
};
const tiene = (texto, token) => new RegExp(`(^|[^a-z0-9])${token}([^a-z0-9]|$)`).test(texto);

const duplicado = (err) => {
  const t = objetivoUnico(err);
  if (tiene(t, 'email')) return ['EMAIL_DUPLICADO', 'Ya existe un usuario con ese email'];
  if (tiene(t, 'ruc')) return ['RUC_DUPLICADO', 'Ya existe una agencia con ese RUC'];
  if (/planes_nombre/.test(t)) return ['PLAN_DUPLICADO', 'Ya existe un plan con ese nombre'];
  return ['DUPLICADO', 'Ya existe un registro con esos datos'];
};

// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  if (err instanceof AppError) return respuesta(res, err.status, err.code, err.message, err.details);

  if (err.type === 'entity.parse.failed') {
    return respuesta(res, 400, 'INVALID_JSON', 'El cuerpo de la solicitud no es un JSON válido');
  }
  if (err.type === 'entity.too.large') {
    return respuesta(res, 413, 'PAYLOAD_TOO_LARGE', 'El cuerpo de la solicitud es demasiado grande');
  }
  if (err instanceof ZodError) {
    return respuesta(res, 422, 'VALIDATION_ERROR', 'Datos inválidos', validate.detalles(err));
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const [code, message] = duplicado(err);
      return respuesta(res, 409, code, message);
    }
    // P2034: interbloqueo o conflicto de escritura (D15). Si el interbloqueo (MySQL 1213) o la espera de bloqueo
    // agotada (1205) ocurren en una consulta cruda ($queryRaw ... FOR UPDATE), Prisma lo informa como P2010 con
    // meta.code: se trata igual.
    if (err.code === 'P2034' || (err.code === 'P2010' && ['1213', '1205'].includes(String(err.meta && err.meta.code)))) {
      return respuesta(res, 409, 'CONFLICTO_CONCURRENCIA', 'Conflicto de concurrencia; reintente la operación');
    }
    if (err.code === 'P2025') return respuesta(res, 404, 'NOT_FOUND', 'Recurso no encontrado');
    if (err.code === 'P2003') {
      return respuesta(res, 409, 'TIENE_RELACIONES', 'El registro tiene datos relacionados');
    }
  }

  if (process.env.NODE_ENV !== 'test') console.error(err);
  return respuesta(res, 500, 'INTERNAL_ERROR', 'Error interno del servidor');
};
