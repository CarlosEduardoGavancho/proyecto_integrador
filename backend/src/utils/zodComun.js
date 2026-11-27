// Esquemas Zod reutilizables (paginación, id, booleanos de query, fechas, dinero, email, RUC y teléfono).
const { z } = require('zod');

const paginacionQuery = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

// Las columnas id son INT4: un valor mayor haría fallar a Prisma con 500; se rechaza en la validación.
const INT4_MAX = 2147483647;
const idEntero = z.coerce.number().int().positive().max(INT4_MAX);
const idParam = z.object({ id: idEntero });

// PROHIBIDO z.coerce.boolean (convierte "false" en true).
const queryBoolean = z.enum(['true', 'false']).transform((v) => v === 'true');

const fechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Debe tener formato YYYY-MM-DD')
  .refine((s) => {
    const [a, m, d] = s.split('-').map(Number);
    const f = new Date(Date.UTC(a, m - 1, d));
    return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
  }, 'Fecha inválida');

const dineroSchema = z
  .union([z.string(), z.number()])
  .transform((v) => (typeof v === 'number' ? String(v) : v.trim()))
  .pipe(
    z
      .string()
      .regex(/^\d+(\.\d{1,2})?$/, 'Monto inválido (máximo 2 decimales)')
      // > 0 sin pasar por number: basta con que no sean solo ceros (el regex ya excluye negativos).
      .refine((s) => !/^0+(\.0+)?$/.test(s), 'El monto debe ser mayor que 0'),
  );

// RN-02: el email se normaliza (trim + minúsculas) antes de validar y de guardar.
const emailSchema = z.string().trim().toLowerCase().email('Email inválido').max(120);

const rucSchema = z.string().trim().regex(/^\d{11}$/, 'El RUC debe tener 11 dígitos');

const telefonoSchema = z.string().trim().max(20).nullable().optional();

module.exports = {
  INT4_MAX, idEntero, paginacionQuery, idParam, queryBoolean, fechaSchema, dineroSchema,
  emailSchema, rucSchema, telefonoSchema,
};
