// authorize(...roles): control de acceso por rol (RN-01, RF-03). Va como PRIMER middleware de cada ruta
// (antes de validate). Falla al construirse (arranque) si la lista de roles está vacía o tiene un rol desconocido.
const { ForbiddenError } = require('../utils/errores');
const { LISTA_ROLES } = require('../utils/roles');

const authorize = (...roles) => {
  if (roles.length === 0) {
    throw new Error('authorize requiere al menos un rol');
  }
  // findIndex (no find): un rol `undefined` (constante mal escrita) también debe detectarse.
  const i = roles.findIndex((r) => !LISTA_ROLES.includes(r));
  if (i !== -1) {
    throw new Error(`authorize recibió un rol desconocido: ${String(roles[i])}`);
  }
  const permitidos = new Set(roles);

  return (req, res, next) => {
    // Sin authenticate previo es un error de programación (500), no un 401/403 del cliente.
    if (!req.auth) return next(new Error('authorize sin authenticate'));
    if (!permitidos.has(req.auth.rol)) return next(new ForbiddenError('No tiene permisos para esta acción'));
    return next();
  };
};

module.exports = authorize;
