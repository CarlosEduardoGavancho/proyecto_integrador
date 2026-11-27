// Matriz de autorización de la sección 3 del plan de la Fase 3 (sin las rutas públicas: login,
// register-agencia, health, api-docs). Fuente única de las pruebas unitarias, de OpenAPI y de integración.
//   metodo: 'get'|'post'|'put'|'patch'|'delete'   ruta: formato Express (':id')
//   roles: roles permitidos   agencia: true si la ruta pasa por tenant + subscription
const A = 'ADMIN_AGENCIA';
const G = 'AGENTE';
const S = 'SUPER_ADMIN';

const fila = (metodo, ruta, roles, agencia) => Object.freeze({ metodo, ruta, roles: Object.freeze(roles), agencia });

const matriz = [
  // Auth (authenticate dentro del router de auth; sin authorize)
  fila('get', '/auth/me', [A, G, S], false),
  fila('patch', '/auth/password', [A, G, S], false),

  // Plataforma (SUPER_ADMIN)
  fila('get', '/planes', [S], false),
  fila('post', '/planes', [S], false),
  fila('get', '/planes/:id', [S], false),
  fila('put', '/planes/:id', [S], false),
  fila('delete', '/planes/:id', [S], false),
  fila('get', '/agencias', [S], false),
  fila('post', '/agencias', [S], false),
  fila('get', '/agencias/:id', [S], false),
  fila('put', '/agencias/:id', [S], false),
  fila('post', '/agencias/:id/suscripciones', [S], false),
  fila('patch', '/suscripciones/:id', [S], false),
  fila('get', '/panel/plataforma', [S], false),

  // Zona de agencia
  fila('get', '/mi-agencia', [A], true),
  fila('get', '/usuarios', [A], true),
  fila('post', '/usuarios', [A], true),
  fila('get', '/usuarios/:id', [A], true),
  fila('put', '/usuarios/:id', [A], true),

  fila('get', '/clientes', [A, G], true),
  fila('post', '/clientes', [A, G], true),
  fila('get', '/clientes/:id', [A, G], true),
  fila('put', '/clientes/:id', [A, G], true),
  fila('delete', '/clientes/:id', [A], true),

  fila('get', '/paquetes', [A, G], true),
  fila('get', '/paquetes/:id', [A, G], true),
  fila('post', '/paquetes', [A], true),
  fila('put', '/paquetes/:id', [A], true),
  fila('delete', '/paquetes/:id', [A], true),

  fila('get', '/paquetes/:id/salidas', [A, G], true),
  fila('get', '/salidas', [A, G], true),
  fila('get', '/salidas/:id', [A, G], true),
  fila('post', '/paquetes/:id/salidas', [A], true),
  fila('put', '/salidas/:id', [A], true),
  fila('delete', '/salidas/:id', [A], true),

  fila('get', '/reservas', [A, G], true),
  fila('post', '/reservas', [A, G], true),
  fila('get', '/reservas/:id', [A, G], true),
  fila('put', '/reservas/:id', [A, G], true),
  fila('delete', '/reservas/:id', [A, G], true),
  fila('patch', '/reservas/:id/estado', [A, G], true),

  fila('get', '/reservas/:id/pagos', [A, G], true),
  fila('post', '/reservas/:id/pagos', [A, G], true),

  fila('get', '/panel/resumen', [A, G], true),
];

module.exports = matriz;
module.exports.matriz = matriz; // permite también `const { matriz } = require(...)`
