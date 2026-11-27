// Documentación OpenAPI de los pagos de una reserva (/api/v1/reservas/{id}/pagos). Contratos según
// pagos.schemas.js, pagos.controller.js, pagos.service.js y reservas.reglas.js, y la matriz de autorización de la
// sección 3 del plan de la Fase 3. Los pagos son inmutables (RN-14): no hay PUT ni DELETE.
const { ref, dataDe, errores } = require('../componentes');

const ID = { $ref: '#/components/parameters/Id' };

const NOTA_ALCANCE =
  ' RN-18: el AGENTE solo ve y registra pagos de sus propias reservas; una reserva ajena responde 404.';
const NOTA_ESCRITURA =
  ' Si la agencia está desactivada o la suscripción no está vigente, responde 403 (AGENCIA_INACTIVA o SUSCRIPCION_NO_VIGENTE).';

const MONTO = {
  oneOf: [
    { type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$', example: '900.00' },
    { type: 'number', example: 900 },
  ],
  description: 'Mayor que 0, máximo 2 decimales (422 si no cumple).',
};

const ejemploPago = {
  id: 9,
  reservaId: 55,
  registradoPorId: 4,
  monto: '900.00',
  metodo: 'TRANSFERENCIA',
  referencia: 'OP-88412',
  fechaPago: '2026-11-02T00:00:00.000Z',
  createdAt: '2026-11-02T14:45:00.000Z',
};

const resumenPagos = {
  type: 'object',
  required: ['pagos', 'total', 'pagado', 'saldo'],
  properties: {
    pagos: { type: 'array', items: ref('Pago') },
    total: ref('Decimal'),
    pagado: ref('Decimal'),
    saldo: ref('Decimal'),
  },
};

module.exports = {
  '/reservas/{id}/pagos': {
    get: {
      tags: ['Pagos'],
      summary: 'Listar pagos de una reserva',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Devuelve los pagos en orden de fecha y el resumen financiero de la reserva ' +
        '(`total`, `pagado` y `saldo`). No es paginado.' + NOTA_ALCANCE + ' Requiere tenant y suscripción (T+S).',
      parameters: [ID],
      responses: {
        200: {
          description: 'Pagos y resumen financiero de la reserva.',
          content: {
            'application/json': {
              schema: dataDe(resumenPagos),
              example: {
                data: { pagos: [ejemploPago], total: '3000.00', pagado: '900.00', saldo: '2100.00' },
              },
            },
          },
        },
        ...errores(400, 401, 403, 404),
      },
    },
    post: {
      tags: ['Pagos'],
      summary: 'Registrar pago de una reserva',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. RN-14: el monto debe ser mayor que 0 y la fecha de pago no puede ser futura (422). ' +
        'Conflictos (409): `RESERVA_CANCELADA` (no se registran pagos en reservas canceladas) y `PAGO_EXCEDE_TOTAL` ' +
        '(el pago supera el saldo; `details.saldo`). La reserva se bloquea durante el registro. Los pagos no se editan ni se eliminan.' +
        NOTA_ALCANCE + ' Requiere tenant y suscripción (T+S).' + NOTA_ESCRITURA,
      parameters: [ID],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['monto', 'metodo'],
              properties: {
                monto: MONTO,
                metodo: { type: 'string', enum: ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'BILLETERA_DIGITAL'] },
                referencia: { type: 'string', minLength: 1, maxLength: 80 },
                fechaPago: {
                  type: 'string',
                  format: 'date',
                  description: 'Opcional, YYYY-MM-DD. No puede ser posterior a hoy (zona horaria del negocio).',
                },
              },
            },
          },
        },
      },
      responses: {
        201: {
          description: 'Pago registrado con el estado financiero actualizado.',
          content: {
            'application/json': {
              schema: dataDe({
                type: 'object',
                properties: {
                  pago: ref('Pago'),
                  total: ref('Decimal'),
                  pagado: ref('Decimal'),
                  saldo: ref('Decimal'),
                  estadoReserva: { type: 'string', enum: ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA'] },
                },
              }),
              example: {
                data: {
                  pago: ejemploPago,
                  total: '3000.00',
                  pagado: '900.00',
                  saldo: '2100.00',
                  estadoReserva: 'PENDIENTE',
                },
              },
            },
          },
        },
        ...errores(400, 401, 403, 404, 409, 422),
      },
    },
  },
};
