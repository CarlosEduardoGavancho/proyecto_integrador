// Jerarquía de errores de aplicación (Fase 3: code opcional en 401/403 y TooManyRequestsError); el errorHandler los convierte en { error: { code, message, details? } }.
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
  constructor(message = 'No autenticado', code = 'UNAUTHENTICATED') {
    super(401, code, message);
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'No tiene permisos para esta acción', code = 'FORBIDDEN') {
    super(403, code, message);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Recurso no encontrado') {
    super(404, 'NOT_FOUND', message);
  }
}

// 429: límite de intentos en login y registro público (D7).
class TooManyRequestsError extends AppError {
  constructor(message = 'Demasiadas solicitudes; intente más tarde') {
    super(429, 'DEMASIADAS_SOLICITUDES', message);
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
  NotFoundError, ConflictError, ValidationError, TooManyRequestsError,
};
