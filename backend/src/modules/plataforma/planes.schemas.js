// Esquemas Zod de planes (RN-05: límites por plan; null = ilimitado). Todos los body son estrictos.
const { z } = require('zod');
const { paginacionQuery, dineroSchema, queryBoolean, INT4_MAX } = require('../../utils/zodComun');
const { dec } = require('../../utils/dinero');

const PRECIO_MAX = '99999999.99'; // límite de Decimal(10,2)
const FORMATO_MONTO = /^\d+(\.\d{1,2})?$/;
// Zod ejecuta el refine aunque el formato ya haya fallado: la guarda evita que dec('x') lance (500).
const precio = dineroSchema.refine(
  (s) => !FORMATO_MONTO.test(s) || dec(s).lte(PRECIO_MAX),
  'Monto excede el máximo permitido',
);

// Límite de plan: entero >= 1 o null (ilimitado). Debe enviarse de forma explícita al crear.
const limite = z.number().int().min(1).max(INT4_MAX).nullable();

const campos = {
  nombre: z.string().trim().min(1).max(50),
  precioMensual: precio,
  maxUsuarios: limite,
  maxReservasMes: limite,
  maxPaquetes: limite,
  activo: z.boolean(),
};

const crearBody = z
  .object({ ...campos, activo: campos.activo.optional() })
  .strict();

const actualizarBody = z
  .object(campos)
  .partial()
  .strict()
  .refine((b) => Object.values(b).some((v) => v !== undefined), 'Debe enviar al menos un campo');

const listarQuery = paginacionQuery.extend({ activo: queryBoolean.optional() }).strict();

module.exports = { crearBody, actualizarBody, listarQuery };
