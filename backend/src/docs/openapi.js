// Ensamblador de la especificación OpenAPI 3.0.3 de ViajaGest (D12): objetos JS estáticos, sin swagger-jsdoc.
// Combina src/docs/componentes.js y src/docs/paths/*.js y falla si dos archivos definen la misma ruta.
const { components } = require('./componentes');

const ARCHIVOS_PATHS = ['sistema', 'auth', 'usuarios', 'plataforma', 'clientes', 'catalogo', 'reservas', 'pagos', 'panel'];

const paths = {};
for (const nombre of ARCHIVOS_PATHS) {
  const parcial = require(`./paths/${nombre}`); // eslint-disable-line global-require, import/no-dynamic-require
  for (const ruta of Object.keys(parcial)) {
    if (Object.prototype.hasOwnProperty.call(paths, ruta)) {
      throw new Error(`OpenAPI: la ruta ${ruta} está definida en más de un archivo (${nombre})`);
    }
    paths[ruta] = parcial[ruta];
  }
}

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'ViajaGest API',
    version: '0.3.0',
    description:
      'API REST de ViajaGest: gestión SaaS multi-tenant para agencias de viajes. '
      + 'Autenticación con JWT (`Authorization: Bearer <token>`); obtenga el token en `POST /auth/login`.',
  },
  servers: [{ url: '/api/v1' }],
  tags: [
    { name: 'Sistema', description: 'Estado del servicio (públicos)' },
    { name: 'Auth', description: 'Login, registro de agencia, perfil y cambio de contraseña' },
    { name: 'Usuarios', description: 'Usuarios de la agencia (ADMIN_AGENCIA)' },
    { name: 'Planes', description: 'Planes de suscripción (SUPER_ADMIN)' },
    { name: 'Agencias', description: 'Agencias de la plataforma (SUPER_ADMIN)' },
    { name: 'Suscripciones', description: 'Suscripciones de las agencias (SUPER_ADMIN)' },
    { name: 'Mi agencia', description: 'Datos, plan y consumo de la propia agencia' },
    { name: 'Clientes', description: 'Clientes de la agencia' },
    { name: 'Catálogo', description: 'Paquetes turísticos y sus salidas programadas' },
    { name: 'Reservas', description: 'Reservas y sus pasajeros' },
    { name: 'Pagos', description: 'Pagos de las reservas' },
    { name: 'Panel', description: 'Paneles de resumen' },
  ],
  components,
  paths,
  security: [{ bearerAuth: [] }],
};

module.exports = spec;
