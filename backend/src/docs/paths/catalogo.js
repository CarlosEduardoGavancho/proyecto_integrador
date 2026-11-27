// Documentación OpenAPI del módulo Catálogo: paquetes turísticos y salidas (/api/v1, montados en '/').
// Contratos según paquetes.schemas.js, salidas.schemas.js, paquetes.service.js, salidas.service.js y la matriz
// de autorización de la sección 3 del plan de la Fase 3.
const { ref, dataDe, listaDe, errores } = require('../componentes');

const ID = { $ref: '#/components/parameters/Id' };
const PAGE = { $ref: '#/components/parameters/Page' };
const LIMIT = { $ref: '#/components/parameters/Limit' };

const NOTA_ESCRITURA =
  ' Si la agencia está desactivada o la suscripción no está vigente, responde 403 (AGENCIA_INACTIVA o SUSCRIPCION_NO_VIGENTE).';

const cuerpo = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const query = (name, schema, description) => ({ name, in: 'query', required: false, description, schema });

// dineroSchema: string con hasta 2 decimales o número; en paquetes el precio debe ser mayor que 0 (RN-06).
const MONTO_ENTRADA = {
  oneOf: [
    { type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$', example: '1500.00' },
    { type: 'number', example: 1500 },
  ],
  description: 'Mayor que 0, máximo 2 decimales y no mayor que 99999999.99 (422 si no cumple).',
};

const TIPOS_PAQUETE = { type: 'string', enum: ['NACIONAL', 'INTERNACIONAL'] };
const ESTADOS_SALIDA = { type: 'string', enum: ['ABIERTA', 'CERRADA'] };
const FECHA = { type: 'string', format: 'date', example: '2027-02-10', description: 'Formato YYYY-MM-DD.' };

const ejemploPaquete = {
  id: 7,
  agenciaId: 3,
  nombre: 'Cusco y Machu Picchu',
  destino: 'Cusco',
  descripcion: 'Cuatro días con visita guiada a Machu Picchu.',
  tipo: 'NACIONAL',
  duracionDias: 4,
  precioPersona: '1500.00',
  activo: true,
  createdAt: '2026-05-02T10:00:00.000Z',
  updatedAt: '2026-05-02T10:00:00.000Z',
};

const ejemploSalida = {
  id: 21,
  paqueteId: 7,
  fechaSalida: '2027-02-10',
  fechaRegreso: '2027-02-14',
  cupoTotal: 20,
  estado: 'ABIERTA',
  cupoOcupado: 4,
  cupoDisponible: 16,
  paquete: { id: 7, nombre: 'Cusco y Machu Picchu', destino: 'Cusco', precioPersona: '1500.00' },
  createdAt: '2026-05-02T10:05:00.000Z',
  updatedAt: '2026-05-02T10:05:00.000Z',
};

const cuerpoCrearPaquete = {
  type: 'object',
  additionalProperties: false,
  required: ['nombre', 'destino', 'tipo', 'duracionDias', 'precioPersona'],
  properties: {
    nombre: { type: 'string', minLength: 1, maxLength: 120 },
    destino: { type: 'string', minLength: 1, maxLength: 80 },
    descripcion: { type: 'string', maxLength: 5000, nullable: true },
    tipo: TIPOS_PAQUETE,
    duracionDias: { type: 'integer', minimum: 1, description: 'Días de duración (RN-06, mínimo 1).' },
    precioPersona: MONTO_ENTRADA,
    activo: { type: 'boolean', default: true },
  },
};

const cuerpoActualizarPaquete = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  description: 'Parcial: al menos un campo. Reactivar un paquete inactivo cuenta contra el límite del plan.',
  properties: {
    nombre: { type: 'string', minLength: 1, maxLength: 120 },
    destino: { type: 'string', minLength: 1, maxLength: 80 },
    descripcion: { type: 'string', maxLength: 5000, nullable: true },
    tipo: TIPOS_PAQUETE,
    duracionDias: { type: 'integer', minimum: 1 },
    precioPersona: MONTO_ENTRADA,
    activo: { type: 'boolean' },
  },
};

const cuerpoCrearSalida = {
  type: 'object',
  additionalProperties: false,
  required: ['fechaSalida', 'fechaRegreso', 'cupoTotal'],
  properties: {
    fechaSalida: { ...FECHA, description: 'Debe ser futura (RN-07).' },
    fechaRegreso: { ...FECHA, description: 'No puede ser anterior a fechaSalida (RN-07).' },
    cupoTotal: { type: 'integer', minimum: 1, maximum: 100000 },
    estado: { ...ESTADOS_SALIDA, default: 'ABIERTA' },
  },
};

const cuerpoActualizarSalida = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  description:
    'Parcial: al menos un campo. Las fechas se validan combinadas con los valores guardados; ' +
    'la fecha de salida solo debe ser futura si cambia (RN-07).',
  properties: {
    fechaSalida: FECHA,
    fechaRegreso: FECHA,
    cupoTotal: { type: 'integer', minimum: 1, maximum: 100000 },
    estado: ESTADOS_SALIDA,
  },
};

const FILTROS_SALIDA = [
  query('estado', { type: 'string', enum: ['ABIERTA', 'CERRADA'] }, 'Estado de la salida.'),
  query('desde', FECHA, 'Fecha de salida mínima (inclusive).'),
  query('hasta', FECHA, 'Fecha de salida máxima (inclusive). No puede ser anterior a `desde` (422).'),
  query('conCupo', { type: 'string', enum: ['true', 'false'] }, '`true`: solo con cupo disponible; `false`: sin cupo.'),
];

const respuestaLista = (schema, ejemplo) => ({
  description: 'Lista paginada.',
  content: {
    'application/json': {
      schema: listaDe(schema),
      example: { data: [ejemplo], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } },
    },
  },
});

const respuestaDato = (schema, descripcion, ejemplo) => ({
  description: descripcion,
  content: { 'application/json': { schema: dataDe(schema), example: { data: ejemplo } } },
});

module.exports = {
  '/paquetes': {
    get: {
      tags: ['Catálogo'],
      summary: 'Listar paquetes turísticos',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Paginado; orden nombre y id ascendente. Filtros `destino` (contiene), ' +
        '`tipo`, `activo`, `precioMin` y `precioMax` (aceptan 0; si precioMin > precioMax responde 422) y `q` ' +
        '(busca en nombre, destino y descripción). Requiere tenant y suscripción (T+S).',
      parameters: [
        PAGE,
        LIMIT,
        query('destino', { type: 'string', minLength: 1 }, 'Texto contenido en el destino.'),
        query('tipo', TIPOS_PAQUETE, 'Tipo de paquete.'),
        query('activo', { type: 'string', enum: ['true', 'false'] }, 'Paquetes activos o inactivos.'),
        query('precioMin', { type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$' }, 'Precio por persona mínimo.'),
        query('precioMax', { type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$' }, 'Precio por persona máximo.'),
        query('q', { type: 'string', minLength: 1 }, 'Texto a buscar en nombre, destino o descripción.'),
      ],
      responses: {
        200: respuestaLista(ref('Paquete'), ejemploPaquete),
        ...errores(401, 403, 422),
      },
    },
    post: {
      tags: ['Catálogo'],
      summary: 'Crear paquete turístico',
      description:
        '**Roles:** ADMIN_AGENCIA. RN-06: precio mayor que 0 y duración de al menos 1 día (422). ' +
        'RN-05: si el paquete se crea activo, cuenta contra `maxPaquetes` del plan; si se alcanza, 409 `LIMITE_PLAN` ' +
        '(`details`: recurso, limite, usados). Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      requestBody: cuerpo(cuerpoCrearPaquete),
      responses: {
        201: respuestaDato(ref('Paquete'), 'Paquete creado.', ejemploPaquete),
        ...errores(401, 403, 409, 422),
      },
    },
  },

  '/paquetes/{id}': {
    get: {
      tags: ['Catálogo'],
      summary: 'Obtener paquete turístico',
      description: '**Roles:** ADMIN_AGENCIA, AGENTE. 404 si no existe o es de otra agencia. Requiere tenant y suscripción (T+S).',
      parameters: [ID],
      responses: {
        200: respuestaDato(ref('Paquete'), 'Paquete encontrado.', ejemploPaquete),
        ...errores(400, 401, 403, 404),
      },
    },
    put: {
      tags: ['Catálogo'],
      summary: 'Actualizar paquete turístico',
      description:
        '**Roles:** ADMIN_AGENCIA. Actualización parcial. RN-06 en el esquema (422). RN-05: si el paquete pasa de ' +
        'inactivo a activo, 409 `LIMITE_PLAN` cuando se alcanza `maxPaquetes`. Requiere tenant y suscripción (T+S).' +
        NOTA_ESCRITURA,
      parameters: [ID],
      requestBody: cuerpo(cuerpoActualizarPaquete),
      responses: {
        200: respuestaDato(ref('Paquete'), 'Paquete actualizado.', { ...ejemploPaquete, precioPersona: '1650.00' }),
        ...errores(400, 401, 403, 404, 409, 422),
      },
    },
    delete: {
      tags: ['Catálogo'],
      summary: 'Eliminar paquete turístico',
      description:
        '**Roles:** ADMIN_AGENCIA. RN-17: si alguna salida del paquete tiene reservas, 409 `TIENE_RESERVAS` ' +
        '(`details.reservas`); en ese caso conviene desactivarlo. Si no, borra sus salidas y el paquete en una transacción y ' +
        'responde 204. Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      responses: {
        204: { description: 'Paquete y sus salidas eliminados; sin cuerpo de respuesta.' },
        ...errores(400, 401, 403, 404, 409),
      },
    },
  },

  '/paquetes/{id}/salidas': {
    get: {
      tags: ['Catálogo'],
      summary: 'Listar salidas de un paquete',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Paginado. Cada salida incluye `cupoOcupado` y `cupoDisponible` ' +
        '(reservas PENDIENTE o CONFIRMADA, RN-10). 404 si el paquete no existe en la agencia. Requiere tenant y suscripción (T+S).',
      parameters: [ID, PAGE, LIMIT, ...FILTROS_SALIDA],
      responses: {
        200: respuestaLista(ref('Salida'), ejemploSalida),
        ...errores(400, 401, 403, 404, 422),
      },
    },
    post: {
      tags: ['Catálogo'],
      summary: 'Crear salida de un paquete',
      description:
        '**Roles:** ADMIN_AGENCIA. RN-07: `fechaSalida` futura y `fechaRegreso` no anterior a la salida (422 en `details`). ' +
        'Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      requestBody: cuerpo(cuerpoCrearSalida),
      responses: {
        201: respuestaDato(ref('Salida'), 'Salida creada.', ejemploSalida),
        ...errores(400, 401, 403, 404, 422),
      },
    },
  },

  '/salidas': {
    get: {
      tags: ['Catálogo'],
      summary: 'Listar salidas',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Paginado, orden fecha de salida e id ascendente. Filtro `paqueteId` opcional. ' +
        'Cada salida incluye `cupoOcupado` y `cupoDisponible`. Con `conCupo` el filtro se aplica tras calcular la disponibilidad. ' +
        'Requiere tenant y suscripción (T+S).',
      parameters: [
        PAGE,
        LIMIT,
        ...FILTROS_SALIDA,
        query('paqueteId', { type: 'integer', minimum: 1 }, 'Solo salidas de este paquete.'),
      ],
      responses: {
        200: respuestaLista(ref('Salida'), ejemploSalida),
        ...errores(401, 403, 422),
      },
    },
  },

  '/salidas/{id}': {
    get: {
      tags: ['Catálogo'],
      summary: 'Obtener salida',
      description: '**Roles:** ADMIN_AGENCIA, AGENTE. Incluye disponibilidad y paquete. 404 si no es de la agencia. Requiere tenant y suscripción (T+S).',
      parameters: [ID],
      responses: {
        200: respuestaDato(ref('Salida'), 'Salida encontrada.', ejemploSalida),
        ...errores(400, 401, 403, 404),
      },
    },
    put: {
      tags: ['Catálogo'],
      summary: 'Actualizar salida',
      description:
        '**Roles:** ADMIN_AGENCIA. RN-07 en `details` (422). RN-08: bajar `cupoTotal` por debajo de los cupos ocupados ' +
        'responde 409 `CUPO_MENOR_OCUPADOS` con `details.ocupados`. Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      requestBody: cuerpo(cuerpoActualizarSalida),
      responses: {
        200: respuestaDato(ref('Salida'), 'Salida actualizada.', { ...ejemploSalida, cupoTotal: 10, cupoDisponible: 6 }),
        ...errores(400, 401, 403, 404, 409, 422),
      },
    },
    delete: {
      tags: ['Catálogo'],
      summary: 'Eliminar salida',
      description:
        '**Roles:** ADMIN_AGENCIA. RN-17: con reservas responde 409 `TIENE_RESERVAS` (`details.reservas`). ' +
        'Si no, responde 204. Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      responses: {
        204: { description: 'Salida eliminada; sin cuerpo de respuesta.' },
        ...errores(400, 401, 403, 404, 409),
      },
    },
  },
};
