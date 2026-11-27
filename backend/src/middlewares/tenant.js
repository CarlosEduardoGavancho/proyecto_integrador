// tenant: fija req.context = { agenciaId, usuarioId, rol } para las rutas de agencia (aislamiento, RN-01).
// La agencia sale SIEMPRE del token validado contra la BD (req.auth), nunca del body, la URL ni cabeceras.
// El SUPER_ADMIN (agenciaId null) no opera sobre datos de agencias: 403. No rechaza agencias inactivas
// (RN-04: las lecturas se permiten; las escrituras las frena subscription).
const { ForbiddenError } = require('../utils/errores');

function tenant(req, res, next) {
  if (!req.auth) return next(new Error('tenant sin authenticate'));
  const { agenciaId, usuarioId, rol } = req.auth;
  if (agenciaId === null || agenciaId === undefined) {
    return next(new ForbiddenError('El SUPER_ADMIN no opera sobre datos de agencias'));
  }
  req.context = { agenciaId, usuarioId, rol };
  return next();
}

module.exports = tenant;
