// Esquemas Zod de salidas. RN-07 (fecha futura, regreso >= salida) se valida en el servicio
// porque en PUT depende de los valores actuales; aquí solo forma y tipos.
const { z } = require('zod');
const { paginacionQuery, fechaSchema, queryBoolean, idEntero } = require('../../utils/zodComun');

const ESTADOS = ['ABIERTA', 'CERRADA'];
const cupo = z.number().int().min(1).max(100000);

const crearBody = z
  .object({
    fechaSalida: fechaSchema,
    fechaRegreso: fechaSchema,
    cupoTotal: cupo,
    estado: z.enum(ESTADOS).optional(),
  })
  .strict();

const actualizarBody = z
  .object({
    fechaSalida: fechaSchema,
    fechaRegreso: fechaSchema,
    cupoTotal: cupo,
    estado: z.enum(ESTADOS),
  })
  .partial()
  .strict()
  .refine((b) => Object.keys(b).length > 0, 'Debe enviar al menos un campo');

const filtros = {
  estado: z.enum(ESTADOS).optional(),
  desde: fechaSchema.optional(),
  hasta: fechaSchema.optional(),
  conCupo: queryBoolean.optional(),
};

const validarRango = (q, ctx) => {
  if (q.desde && q.hasta && q.desde > q.hasta) {
    ctx.addIssue({ code: 'custom', path: ['desde'], message: 'desde no puede ser posterior a hasta' });
  }
};

const listarQuery = paginacionQuery
  .extend({ ...filtros, paqueteId: idEntero.optional() })
  .strict()
  .superRefine(validarRango);

// Listado anidado /paquetes/:id/salidas: el paquete sale del path.
const listarPorPaqueteQuery = paginacionQuery.extend(filtros).strict().superRefine(validarRango);

module.exports = { crearBody, actualizarBody, listarQuery, listarPorPaqueteQuery };
