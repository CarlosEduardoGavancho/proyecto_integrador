// Jerarquía de errores de aplicación; el errorHandler los convierte en { error: { code, message, details? } }.
class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

class BadRequestError extends AppError {
  constructor(message = 'Solicitud inválida', code = 'BAD_REQUEST') {
    super(400, code, message);
  }
}

class UnauthorizedError extends AppError {
  constructor(message = 'No autenticado') {
    super(401, 'UNAUTHENTICATED', message);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'No tiene permisos para esta acción') {
    super(403, 'FORBIDDEN', message);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Recurso no encontrado') {
    super(404, 'NOT_FOUND', message);
  }
}

class ConflictError extends AppError {
  constructor(code, message, details) {
    super(409, code, message, details);
  }
}

// details: [{ campo, mensaje }]
class ValidationError extends AppError {
  constructor(details = [], message = 'Datos inválidos') {
    super(422, 'VALIDATION_ERROR', message, details);
  }
}

module.exports = {
  AppError, BadRequestError, UnauthorizedError, ForbiddenError,
  NotFoundError, ConflictError, ValidationError,
};
