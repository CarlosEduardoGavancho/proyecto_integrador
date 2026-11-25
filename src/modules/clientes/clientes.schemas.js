// Validación Zod del módulo Clientes (listado, alta y edición). Cubre RN-03 (documento único por agencia).
// Los body son .strict(): cualquier campo extra responde 422.
const { z } = require('zod');
const { paginacionQuery, queryBoolean, idParam } = require('../../utils/zodComun');

const TIPOS_DOCUMENTO = ['DNI', 'CE', 'PASAPORTE'];

// Devuelve el mensaje de error si el documento no cumple el formato de su tipo (DNI = 8 dígitos), o null.
const mensajeDocumento = (tipoDocumento, documento) => {
  if (tipoDocumento === 'DNI' && !/^\d{8}$/.test(documento)) return 'El DNI debe tener 8 dígitos';
  return null;
};

const reglaDocumento = (datos, ctx) => {
  const mensaje = mensajeDocumento(datos.tipoDocumento, datos.documento);
  if (mensaje) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['documento'], message: mensaje });
};

const listarQuery = paginacionQuery
  .extend({
    q: z.string().trim().max(100).optional(),
    activo: queryBoolean.optional(),
  })
  .strict();

const crearBody = z
  .object({
    tipoDocumento: z.enum(TIPOS_DOCUMENTO).default('DNI'),
    documento: z.string().trim().min(1).max(20),
    nombres: z.string().trim().min(1).max(80),
    apellidos: z.string().trim().min(1).max(80),
    email: z.string().trim().email().max(120).nullable().optional(),
    telefono: z.string().trim().max(20).nullable().optional(),
  })
  .strict()
  .superRefine(reglaDocumento);

// PUT parcial: todos los campos opcionales, al menos uno obligatorio. La regla del DNI
// se revisa en el servicio contra los valores guardados (tipoDocumento puede venir sin documento).
const actualizarBody = z
  .object({
    tipoDocumento: z.enum(TIPOS_DOCUMENTO).optional(),
    documento: z.string().trim().min(1).max(20).optional(),
    nombres: z.string().trim().min(1).max(80).optional(),
    apellidos: z.string().trim().min(1).max(80).optional(),
    email: z.string().trim().email().max(120).nullable().optional(),
    telefono: z.string().trim().max(20).nullable().optional(),
    activo: z.boolean().optional(),
  })
  .strict()
  .refine((datos) => Object.keys(datos).length >= 1, 'Debe enviar al menos un campo');

module.exports = {
  listarQuery,
  crearBody,
  actualizarBody,
  idParam,
  mensajeDocumento,
};
