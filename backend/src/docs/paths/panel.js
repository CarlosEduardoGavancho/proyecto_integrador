// Documentación OpenAPI del panel de la agencia (solo GET /panel/resumen). El panel de la plataforma
// (/panel/plataforma) está en plataforma.js. Contrato según panel.service.js y panel.controller.js, y la matriz
// de autorización de la sección 3 del plan de la Fase 3.
const { ref, dataDe, errores } = require('../componentes');

module.exports = {
  '/panel/resumen': {
    get: {
      tags: ['Panel'],
      summary: 'Resumen del panel de la agencia',
      description:
        '**Roles:** ADMIN_AGENCIA, AGENTE. Devuelve tres bloques: `reservasPorEstado` (conteo por estado, con 0 para los vacíos); ' +
        '`ingresosMes` (suma de pagos registrados en el mes en curso, zona horaria del negocio, con 2 decimales); y ' +
        '`salidasProximas` (salidas ABIERTAS entre hoy y los próximos 30 días con 5 cupos disponibles o menos, por fecha, máximo 10). ' +
        'RN-18: el AGENTE solo cuenta sus reservas e ingresos. Requiere tenant y suscripción (T+S).',
      responses: {
        200: {
          description: 'Resumen de la agencia.',
          content: {
            'application/json': {
              schema: dataDe(ref('PanelResumen')),
              example: {
                data: {
                  reservasPorEstado: { PENDIENTE: 3, CONFIRMADA: 5, COMPLETADA: 12, CANCELADA: 1 },
                  ingresosMes: '4350.00',
                  salidasProximas: [
                    {
                      id: 21,
                      fechaSalida: '2027-02-10',
                      fechaRegreso: '2027-02-14',
                      cupoTotal: 20,
                      cupoOcupado: 17,
                      cupoDisponible: 3,
                      paquete: { id: 7, nombre: 'Cusco y Machu Picchu', destino: 'Cusco', precioPersona: '1500.00' },
                    },
                  ],
                },
              },
            },
          },
        },
        ...errores(401, 403),
      },
    },
  },
};
