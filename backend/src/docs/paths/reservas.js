// Documentación OpenAPI del módulo Reservas (/api/v1/reservas). Contratos según reservas.schemas.js,
// reservas.controller.js, reservas.service.js y reservas.reglas.js, y la matriz de autorización de la sección 3
// del plan de la Fase 3. Los pagos de una reserva están en pagos.js.
const { ref, dataDe, listaDe, errores } = require('../componentes');

const ID = { $ref: '#/components/parameters/Id' };
const PAGE = { $ref: '#/components/parameters/Page' };
const LIMIT = { $ref: '#/components/parameters/Limit' };

const NOTA_ESCRITURA =
  ' Si la agencia está desactivada o la suscripción no está vigente, responde 403 (AGENCIA_INACTIVA o SUSCRIPCION_NO_VIGENTE).';
const NOTA_ALCANCE =
  ' RN-18: el AGENTE solo ve y modifica sus propias reservas; una reserva ajena responde 404.';

const cuerpo = (schema) => ({ required: true, content: { 'application/json': { schema } } });
const query = (name, schema, description) => ({ name, in: 'query', required: false, description, schema });

const FECHA = { type: 'string', format: 'date', example: '2027-02-10' };

const ejemploReservaLista = {
  id: 55,
  codigo: 'RES-2026-0007',
  estado: 'CONFIRMADA',
  total: '3000.00',
  pagado: '900.00',
  saldo: '2100.00',
  cantidadPasajeros: 2,
  cliente: { id: 12, nombres: 'María', apellidos: 'Quispe Rojas', documento: '70123456' },
  salida: { id: 21, fechaSalida: '2027-02-10', paquete: { id: 7, nombre: 'Cusco y Machu Picchu', destino: 'Cusco' } },
  creadaPor: { id: 4, nombre: 'Ana Torres' },
  createdAt: '2026-11-02T14:30:00.000Z',
};

const ejemploReservaDetalle = {
  ...ejemploReservaLista,
  precioPersona: '1500.00',
  observaciones: 'Habitación doble.',
  adelantoMinimo: '900.00',
  pasajeros: [
    { id: 101, tipoDocumento: 'DNI', documento: '70123456', nombres: 'María', apellidos: 'Quispe Rojas', fechaNacimiento: '1990-05-18' },
    { id: 102, tipoDocumento: 'DNI', documento: '70123457', nombres: 'Luis', apellidos: 'Quispe Rojas', fechaNacimiento: null },
  ],
  pagos: [
    {
      id: 9,
      reservaId: 55,
      monto: '900.00',
      metodo: 'TRANSFERENCIA',
      referencia: 'OP-88412',
      fechaPago: '2026-11-02T00:00:00.000Z',
      createdAt: '2026-11-02T14:45:00.000Z',
    },
  ],
};

const cuerpoPasajero = {
  type: 'object',
  additionalProperties: false,
  required: ['documento', 'nombres', 'apellidos'],
  properties: {
    tipoDocumento: { type: 'string', enum: ['DNI', 'CE', 'PASAPORTE'], default: 'DNI' },
    documento: { type: 'string', minLength: 1, maxLength: 20, description: 'Con DNI, 8 dígitos. Repetido en la reserva: 422.' },
    nombres: { type: 'string', minLength: 1, maxLength: 80 },
    apellidos: { type: 'string', minLength: 1, maxLength: 80 },
    fechaNacimiento: { ...FECHA, description: 'Opcional. YYYY-MM-DD.' },
  },
};

const pasajeros = {
  type: 'array',
  minItems: 1,
  maxItems: 20,
  items: cuerpoPasajero,
  description: 'Entre 1 y 20 pasajeros. Un documento repetido dentro de la reserva responde 422.',
};

const cuerpoCrear = {
  type: 'object',
  additionalProperties: false,
  required: ['clienteId', 'salidaId', 'pasajeros'],
  properties: {
    clienteId: { type: 'integer', minimum: 1 },
    salidaId: { type: 'integer', minimum: 1 },
    observaciones: { type: 'string', maxLength: 1000 },
    pasajeros,
  },
};

const cuerpoActualizar = {
  type: 'object',
  additionalProperties: false,
  minProperties: 1,
  description: 'Al menos uno de los dos campos. Solo se edita una reserva PENDIENTE.',
  properties: {
    observaciones: { type: 'string', maxLength: 1000, nullable: true },
    pasajeros,
  },
};

const ESTADOS_RESERVA = { type: 'string', enum: ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA'] };

module.exports = {
  '/reservas': {
    get: {
      tags: ['Reservas'],
      summary: 'Listar reservas',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Paginado, más recientes primero. Incluye `total`, `pagado` y `saldo`. ' +
        '`q` busca por código de reserva. `desde` y `hasta` filtran por fecha de creación (`desde` no puede ser posterior a `hasta`, 422).' +
        NOTA_ALCANCE + ' Requiere tenant y suscripción (T+S).',
      parameters: [
        PAGE,
        LIMIT,
        query('estado', ESTADOS_RESERVA, 'Estado de la reserva.'),
        query('clienteId', { type: 'integer', minimum: 1 }, 'Reservas de este cliente.'),
        query('salidaId', { type: 'integer', minimum: 1 }, 'Reservas de esta salida.'),
        query('q', { type: 'string', minLength: 1, maxLength: 20 }, 'Texto contenido en el código (RES-AAAA-NNNN).'),
        query('desde', FECHA, 'Creadas desde esta fecha (inclusive).'),
        query('hasta', FECHA, 'Creadas hasta esta fecha (inclusive).'),
      ],
      responses: {
        200: {
          description: 'Lista paginada de reservas.',
          content: {
            'application/json': {
              schema: listaDe(ref('Reserva')),
              example: { data: [ejemploReservaLista], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } },
            },
          },
        },
        ...errores(401, 403, 422),
      },
    },
    post: {
      tags: ['Reservas'],
      summary: 'Crear reserva',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Crea la reserva con sus pasajeros en una sola transacción. El precio por persona se copia ' +
        'del paquete (RN-11) y el código sigue el formato RES-AAAA-NNNN (RN-19). Conflictos (409): `CLIENTE_INACTIVO` ' +
        '(cliente desactivado); `SALIDA_NO_DISPONIBLE` (salida cerrada o paquete inactivo, RN-09); `CUPO_INSUFICIENTE` ' +
        '(`details`: disponibles, solicitados, RN-10); `LIMITE_PLAN` (RN-05, `maxReservasMes` del plan alcanzado). ' +
        'Un 404 indica cliente o salida inexistentes en la agencia. Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      requestBody: cuerpo(cuerpoCrear),
      responses: {
        201: {
          description: 'Reserva creada con su detalle.',
          content: { 'application/json': { schema: dataDe(ref('ReservaDetalle')), example: { data: ejemploReservaDetalle } } },
        },
        ...errores(401, 403, 404, 409, 422),
      },
    },
  },

  '/reservas/{id}': {
    get: {
      tags: ['Reservas'],
      summary: 'Obtener reserva',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Detalle con pasajeros, pagos, `adelantoMinimo` y observaciones.' +
        NOTA_ALCANCE + ' Requiere tenant y suscripción (T+S).',
      parameters: [ID],
      responses: {
        200: {
          description: 'Reserva encontrada.',
          content: { 'application/json': { schema: dataDe(ref('ReservaDetalle')), example: { data: ejemploReservaDetalle } } },
        },
        ...errores(400, 401, 403, 404),
      },
    },
    put: {
      tags: ['Reservas'],
      summary: 'Actualizar reserva',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Solo reservas PENDIENTE; en otro caso 409 `RESERVA_NO_EDITABLE` (`details.estado`). ' +
        'Al cambiar pasajeros se reemplazan todos: 409 `CUPO_INSUFICIENTE` si no caben y 409 `TOTAL_MENOR_PAGADO` si el nuevo total ' +
        'queda por debajo de lo pagado. El total usa el precio guardado en la reserva (RN-11).' + NOTA_ALCANCE +
        ' Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      requestBody: cuerpo(cuerpoActualizar),
      responses: {
        200: {
          description: 'Reserva actualizada.',
          content: { 'application/json': { schema: dataDe(ref('ReservaDetalle')), example: { data: ejemploReservaDetalle } } },
        },
        ...errores(400, 401, 403, 404, 409, 422),
      },
    },
    delete: {
      tags: ['Reservas'],
      summary: 'Eliminar reserva',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Solo reservas PENDIENTE sin pagos (RN-17); en otro caso 409 `RESERVA_NO_EDITABLE` ' +
        'y debe cancelarse con `PATCH /reservas/{id}/estado`. Responde 204.' + NOTA_ALCANCE +
        ' Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      responses: {
        204: { description: 'Reserva eliminada junto con sus pasajeros; sin cuerpo de respuesta.' },
        ...errores(400, 401, 403, 404, 409),
      },
    },
  },

  '/reservas/{id}/estado': {
    patch: {
      tags: ['Reservas'],
      summary: 'Cambiar estado de la reserva',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Transiciones (RN-12): PENDIENTE a CONFIRMADA o CANCELADA; CONFIRMADA a COMPLETADA o ' +
        'CANCELADA; COMPLETADA y CANCELADA no tienen salida. Orden de comprobación: 404 (RN-18), luego 403, luego 409. ' +
        'Pasar a COMPLETADA solo lo puede hacer el ADMIN_AGENCIA (403 `FORBIDDEN` para AGENTE). Conflictos (409): ' +
        '`TRANSICION_INVALIDA` (`details`: actual, nuevo); `ADELANTO_INSUFICIENTE` al confirmar sin el adelanto mínimo (RN-13, ' +
        '`details.adelantoMinimo`); `SALDO_PENDIENTE` al completar con saldo (RN-15, `details.saldo`). Cancelar libera el cupo ' +
        'y conserva los pagos (RN-16).' + NOTA_ALCANCE + ' Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['estado'],
        properties: { estado: ESTADOS_RESERVA },
      }),
      responses: {
        200: {
          description: 'Reserva con el nuevo estado.',
          content: {
            'application/json': {
              schema: dataDe(ref('ReservaDetalle')),
              example: { data: { ...ejemploReservaDetalle, estado: 'CONFIRMADA' } },
            },
          },
        },
        ...errores(400, 401, 403, 404, 409, 422),
      },
    },
  },
};
