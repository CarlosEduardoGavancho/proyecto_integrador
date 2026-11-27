// Documentación OpenAPI del módulo Clientes (/api/v1/clientes). Contratos según clientes.schemas.js,
// clientes.service.js y la matriz de autorización de la sección 3 del plan de la Fase 3.
const { ref, dataDe, listaDe, errores } = require('../componentes');

const ID = { $ref: '#/components/parameters/Id' };
const PAGE = { $ref: '#/components/parameters/Page' };
const LIMIT = { $ref: '#/components/parameters/Limit' };

const NOTA_ESCRITURA =
  ' Si la agencia está desactivada o la suscripción no está vigente, responde 403 (AGENCIA_INACTIVA o SUSCRIPCION_NO_VIGENTE).';

const cuerpo = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const query = (name, schema, description) => ({ name, in: 'query', required: false, description, schema });

const TIPOS_DOCUMENTO = { type: 'string', enum: ['DNI', 'CE', 'PASAPORTE'] };

const ejemploCliente = {
  id: 12,
  agenciaId: 3,
  tipoDocumento: 'DNI',
  documento: '70123456',
  nombres: 'María',
  apellidos: 'Quispe Rojas',
  email: 'maria.quispe@example.com',
  telefono: '987654321',
  activo: true,
  createdAt: '2026-03-14T15:22:08.000Z',
  updatedAt: '2026-03-14T15:22:08.000Z',
};

const cuerpoCrear = {
  type: 'object',
  additionalProperties: false,
  required: ['documento', 'nombres', 'apellidos'],
  properties: {
    tipoDocumento: { ...TIPOS_DOCUMENTO, default: 'DNI' },
    documento: { type: 'string', minLength: 1, maxLength: 20, description: 'Con tipo DNI, exactamente 8 dígitos (422 si no cumple).' },
    nombres: { type: 'string', minLength: 1, maxLength: 80 },
    apellidos: { type: 'string', minLength: 1, maxLength: 80 },
    email: { type: 'string', format: 'email', maxLength: 120, nullable: true },
    telefono: { type: 'string', maxLength: 20, nullable: true },
  },
};

const cuerpoActualizar = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  description: 'Parcial: al menos un campo. La regla del DNI se revisa contra los valores guardados.',
  properties: {
    tipoDocumento: TIPOS_DOCUMENTO,
    documento: { type: 'string', minLength: 1, maxLength: 20 },
    nombres: { type: 'string', minLength: 1, maxLength: 80 },
    apellidos: { type: 'string', minLength: 1, maxLength: 80 },
    email: { type: 'string', format: 'email', maxLength: 120, nullable: true },
    telefono: { type: 'string', maxLength: 20, nullable: true },
    activo: { type: 'boolean' },
  },
};

module.exports = {
  '/clientes': {
    get: {
      tags: ['Clientes'],
      summary: 'Listar clientes',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Paginado; orden apellidos y nombres ascendente. ' +
        'Filtro `q` busca por texto contenido en nombres, apellidos, documento o email. ' +
        'Filtro `activo` acepta solo `true` o `false`. Requiere tenant y suscripción (T+S).',
      parameters: [
        PAGE,
        LIMIT,
        query('q', { type: 'string', minLength: 1, maxLength: 100 }, 'Texto a buscar en nombres, apellidos, documento o email.'),
        query('activo', { type: 'string', enum: ['true', 'false'] }, 'Filtra por clientes activos o inactivos.'),
      ],
      responses: {
        200: {
          description: 'Lista paginada de clientes.',
          content: {
            'application/json': {
              schema: listaDe(ref('Cliente')),
              example: { data: [ejemploCliente], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } },
            },
          },
        },
        ...errores(401, 403, 422),
      },
    },
    post: {
      tags: ['Clientes'],
      summary: 'Registrar cliente',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Documento único por agencia (RN-03): si ya existe, 409 `DUPLICADO`. ' +
        'Body estricto: campos extra responden 422. Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      requestBody: cuerpo(cuerpoCrear),
      responses: {
        201: {
          description: 'Cliente creado.',
          content: { 'application/json': { schema: dataDe(ref('Cliente')), example: { data: ejemploCliente } } },
        },
        ...errores(401, 403, 409, 422),
      },
    },
  },

  '/clientes/{id}': {
    get: {
      tags: ['Clientes'],
      summary: 'Obtener cliente',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Devuelve 404 si el cliente no existe o es de otra agencia. ' +
        'Requiere tenant y suscripción (T+S).',
      parameters: [ID],
      responses: {
        200: {
          description: 'Cliente encontrado.',
          content: { 'application/json': { schema: dataDe(ref('Cliente')), example: { data: ejemploCliente } } },
        },
        ...errores(400, 401, 403, 404),
      },
    },
    put: {
      tags: ['Clientes'],
      summary: 'Actualizar cliente',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Actualización parcial con al menos un campo. Si cambian el documento o su tipo, ' +
        'se valida el resultado combinado con los valores guardados (422 si un DNI no tiene 8 dígitos). ' +
        'Documento repetido en la agencia: 409 `DUPLICADO`. Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      requestBody: cuerpo(cuerpoActualizar),
      responses: {
        200: {
          description: 'Cliente actualizado.',
          content: { 'application/json': { schema: dataDe(ref('Cliente')), example: { data: { ...ejemploCliente, telefono: '999111222' } } } },
        },
        ...errores(400, 401, 403, 404, 409, 422),
      },
    },
    delete: {
      tags: ['Clientes'],
      summary: 'Eliminar cliente',
      description:
        '**Roles:** ADMIN_AGENCIA. RN-17: un cliente con reservas no se elimina; responde 409 `TIENE_RESERVAS` ' +
        'y se sugiere desactivarlo con `PUT` (`activo: false`). Sin reservas, responde 204. ' +
        'Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      responses: {
        204: { description: 'Cliente eliminado; sin cuerpo de respuesta.' },
        ...errores(400, 401, 403, 404, 409),
      },
    },
  },
};
