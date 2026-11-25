// Valida params/query/body con Zod y deja los resultados en req.valid.
// Params inválido -> 400 INVALID_ID; query/body inválido -> 422 VALIDATION_ERROR.
const { BadRequestError, ValidationError } = require('../utils/errores');

const detalles = (zodError) =>
  zodError.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message }));

const validate = ({ params, query, body } = {}) => (req, res, next) => {
  const valid = { params: {}, query: {}, body: {} };

  if (params) {
    const r = params.safeParse(req.params);
    if (!r.success) return next(new BadRequestError('Identificador inválido', 'INVALID_ID'));
    valid.params = r.data;
  }
  if (query) {
    const r = query.safeParse(req.query);
    if (!r.success) return next(new ValidationError(detalles(r.error)));
    valid.query = r.data;
  }
  if (body) {
    const r = body.safeParse(req.body === undefined ? {} : req.body);
    if (!r.success) return next(new ValidationError(detalles(r.error)));
    valid.body = r.data;
  }
  req.valid = valid;
  return next();
};

validate.detalles = detalles;

module.exports = validate;
