// Ruta inexistente -> 404.
const { NotFoundError } = require('../utils/errores');

module.exports = (req, res, next) => next(new NotFoundError('Ruta no encontrada'));
