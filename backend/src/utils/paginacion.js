// Paginación: convierte page/limit en skip/take y construye el meta de la respuesta.
const paginar = ({ page = 1, limit = 10 } = {}) => ({ page, limit, skip: (page - 1) * limit, take: limit });

const construirMeta = ({ page, limit, total }) => ({
  page,
  limit,
  total,
  totalPages: total === 0 ? 0 : Math.ceil(total / limit),
});

module.exports = { paginar, construirMeta };
