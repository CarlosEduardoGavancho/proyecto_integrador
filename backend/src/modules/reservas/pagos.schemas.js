// Esquemas Zod de pagos: params de reserva y cuerpo del registro (RN-14: monto > 0, fecha no futura).
const { z } = require('zod');
const { idParam, fechaSchema, dineroSchema } = require('../../utils/zodComun');
const { hoyISO } = require('../../utils/fechas');

const reservaIdParams = idParam;

const crearPagoBody = z
  .object({
    monto: dineroSchema,
    metodo: z.enum(['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'BILLETERA_DIGITAL']),
    referencia: z.string().trim().min(1).max(80).optional(),
    // "Futura" = posterior a hoy en America/Lima, comparada por string.
    fechaPago: fechaSchema.refine((s) => s <= hoyISO(), 'La fecha de pago no puede ser futura').optional(),
  })
  .strict();

module.exports = { reservaIdParams, crearPagoBody };
