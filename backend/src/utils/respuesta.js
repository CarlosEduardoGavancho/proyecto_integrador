// Helpers de respuesta con el envoltorio estándar { data } / { data, meta }.
const { construirMeta } = require('./paginacion');

const ok = (res, data, status = 200) => res.status(status).json({ data });
const created = (res, data) => ok(res, data, 201);
const list = (res, items, { page, limit, total }) =>
  res.status(200).json({ data: items, meta: construirMeta({ page, limit, total }) });
const noContent = (res) => res.status(204).end();

module.exports = { ok, created, list, noContent };
