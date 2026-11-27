// Esquemas Zod de suscripciones (RF-07, RN-04). Body estrictos.
const { z } = require('zod');
const { idEntero } = require('../../utils/zodComun');

const DIAS_DEFECTO = 30;

// Asignar o renovar: dias 1..366 (por defecto 30). Cambiar de plan = renovar con otro planId.
const asignarBody = z
  .object({
    planId: idEntero,
    dias: z.number().int().min(1).max(366).optional(),
  })
  .strict();

// Suspender o reactivar. VENCIDA no se fija a mano.
const estadoBody = z.object({ estado: z.enum(['SUSPENDIDA', 'ACTIVA']) }).strict();

module.exports = { DIAS_DEFECTO, asignarBody, estadoBody };
