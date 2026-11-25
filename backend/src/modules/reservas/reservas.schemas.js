// Esquemas Zod de reservas y pasajeros (RN-09 a RN-19): todos los body son estrictos.
const { z } = require('zod');
const { paginacionQuery, fechaSchema, idEntero } = require('../../utils/zodComun');

const ESTADOS = ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA'];
const idPositivo = idEntero;

const pasajeroSchema = z
  .object({
    tipoDocumento: z.enum(['DNI', 'CE', 'PASAPORTE']).default('DNI'),
    documento: z.string().trim().min(1).max(20),
    nombres: z.string().trim().min(1).max(80),
    apellidos: z.string().trim().min(1).max(80),
    fechaNacimiento: fechaSchema.optional(),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (p.tipoDocumento === 'DNI' && !/^\d{8}$/.test(p.documento)) {
      ctx.addIssue({ code: 'custom', path: ['documento'], message: 'El DNI debe tener 8 dígitos' });
    }
  });

// Documento repetido dentro de la misma reserva -> 422.
const pasajerosSchema = z
  .array(pasajeroSchema)
  .min(1)
  .max(20)
  .superRefine((lista, ctx) => {
    const vistos = new Set();
    lista.forEach((p, i) => {
      const clave = `${p.tipoDocumento}:${p.documento.toUpperCase()}`;
      if (vistos.has(clave)) {
        ctx.addIssue({ code: 'custom', path: [i, 'documento'], message: 'Documento repetido en la reserva' });
      }
      vistos.add(clave);
    });
  });

const crearBody = z
  .object({
    clienteId: idPositivo,
    salidaId: idPositivo,
    observaciones: z.string().trim().max(1000).optional(),
    pasajeros: pasajerosSchema,
  })
  .strict();

const actualizarBody = z
  .object({
    observaciones: z.string().trim().max(1000).nullable().optional(),
    pasajeros: pasajerosSchema.optional(),
  })
  .strict()
  .refine((b) => b.observaciones !== undefined || b.pasajeros !== undefined, {
    message: 'Debe enviar al menos un campo',
  });

const estadoBody = z.object({ estado: z.enum(ESTADOS) }).strict();

const listarQuery = paginacionQuery
  .extend({
    estado: z.enum(ESTADOS).optional(),
    clienteId: idPositivo.optional(),
    salidaId: idPositivo.optional(),
    q: z.string().trim().min(1).max(20).optional(),
    desde: fechaSchema.optional(),
    hasta: fechaSchema.optional(),
  })
  .strict()
  .refine((q) => !q.desde || !q.hasta || q.desde <= q.hasta, {
    message: 'desde no puede ser posterior a hasta',
    path: ['desde'],
  });

module.exports = { crearBody, actualizarBody, estadoBody, listarQuery };
