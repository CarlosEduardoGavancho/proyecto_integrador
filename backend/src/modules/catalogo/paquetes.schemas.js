// Esquemas Zod de paquetes turísticos. Cubre RN-06 (precio > 0, duración >= 1 día).
const { z } = require('zod');
const { paginacionQuery, dineroSchema, queryBoolean, INT4_MAX } = require('../../utils/zodComun');
const { dec } = require('../../utils/dinero');

const TIPOS = ['NACIONAL', 'INTERNACIONAL'];
const PRECIO_MAX = '99999999.99'; // límite de Decimal(10,2)

// Zod ejecuta este refine aunque el formato ya haya fallado: sin la guarda, dec('barato') lanzaba y daba 500.
const FORMATO_MONTO = /^\d+(\.\d{1,2})?$/;
const precio = dineroSchema.refine((s) => !FORMATO_MONTO.test(s) || dec(s).lte(PRECIO_MAX), 'Monto excede el máximo permitido');
// Filtro de precio: acepta 0 (a diferencia de dineroSchema).
const precioFiltro = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, 'Monto inválido (máximo 2 decimales)');

const crearBody = z
  .object({
    nombre: z.string().trim().min(1).max(120),
    destino: z.string().trim().min(1).max(80),
    descripcion: z.string().trim().max(5000).nullish(),
    tipo: z.enum(TIPOS),
    duracionDias: z.number().int().min(1).max(INT4_MAX),
    precioPersona: precio,
    activo: z.boolean().optional(),
  })
  .strict();

const actualizarBody = z
  .object({
    nombre: z.string().trim().min(1).max(120),
    destino: z.string().trim().min(1).max(80),
    descripcion: z.string().trim().max(5000).nullable(),
    tipo: z.enum(TIPOS),
    duracionDias: z.number().int().min(1).max(INT4_MAX),
    precioPersona: precio,
    activo: z.boolean(),
  })
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'Debe enviar al menos un campo');

const listarQuery = paginacionQuery
  .extend({
    destino: z.string().trim().min(1).optional(),
    tipo: z.enum(TIPOS).optional(),
    activo: queryBoolean.optional(),
    precioMin: precioFiltro.optional(),
    precioMax: precioFiltro.optional(),
    q: z.string().trim().min(1).optional(),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.precioMin !== undefined && q.precioMax !== undefined && dec(q.precioMin).gt(q.precioMax)) {
      ctx.addIssue({ code: 'custom', path: ['precioMin'], message: 'precioMin no puede ser mayor que precioMax' });
    }
  });

module.exports = { crearBody, actualizarBody, listarQuery };
