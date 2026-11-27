// Rutas de sistema (públicas). /api-docs y /api-docs.json los sirve app.js y no forman parte del contrato documentado.
const {
  dataDe, respuesta, errores, publico,
} = require('../componentes');

module.exports = {
  '/health': {
    get: {
      tags: ['Sistema'],
      summary: 'Estado del servicio',
      description:
        'Público (sin autenticación). Informa si la API responde y si la base de datos es alcanzable (`db: "ok"` o `"error"`). '
        + 'Se publica en la raíz del servidor (`/health`; también existe el alias `/api/v1/health`).',
      operationId: 'health',
      servers: [{ url: '/' }],
      ...publico,
      responses: {
        200: respuesta('Servicio en línea', dataDe({
          type: 'object',
          properties: {
            status: { type: 'string', example: 'ok' },
            db: { type: 'string', enum: ['ok', 'error'], example: 'ok' },
            timestamp: { type: 'string', format: 'date-time' },
          },
          required: ['status', 'db', 'timestamp'],
        }), { data: { status: 'ok', db: 'ok', timestamp: '2026-11-26T15:00:00.000Z' } }),
        ...errores(),
      },
    },
  },
};
