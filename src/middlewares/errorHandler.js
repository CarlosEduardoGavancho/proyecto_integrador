// Manejador global de errores: formato { error: { code, message, details? } }.
const { Prisma } = require('@prisma/client');
const { ZodError } = require('zod');
const { AppError } = require('../utils/errores');
const validate = require('./validate');

const respuesta = (res, status, code, message, details) => {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return res.status(status).json({ error });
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
    if (err.code === 'P2002') return respuesta(res, 409, 'DUPLICADO', 'Ya existe un registro con esos datos');
    if (err.code === 'P2025') return respuesta(res, 404, 'NOT_FOUND', 'Recurso no encontrado');
    if (err.code === 'P2003') {
      return respuesta(res, 409, 'TIENE_RELACIONES', 'El registro tiene datos relacionados');
    }
  }

  if (process.env.NODE_ENV !== 'test') console.error(err);
  return respuesta(res, 500, 'INTERNAL_ERROR', 'Error interno del servidor');
};
