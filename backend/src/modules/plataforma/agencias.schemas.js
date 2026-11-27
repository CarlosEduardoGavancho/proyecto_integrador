// Esquemas Zod de agencias (RF-06). Todos estrictos: el RUC no se edita y agenciaId/rol/activo no se aceptan.
// agenciaNuevaSchema y adminNuevoSchema se exportan para reutilizarlos en el registro público (auth).
const { z } = require('zod');
const { paginacionQuery, queryBoolean, idEntero, emailSchema, rucSchema, telefonoSchema } = require('../../utils/zodComun');
const { passwordSchema } = require('../auth/passwords');

const nombre = z.string().trim().min(1).max(120);

const agenciaNuevaSchema = z
  .object({ nombre, ruc: rucSchema, email: emailSchema, telefono: telefonoSchema })
  .strict();

// RN-02: el email del admin es único en toda la plataforma (se normaliza en emailSchema).
const adminNuevoSchema = z.object({ nombre, email: emailSchema, password: passwordSchema }).strict();

const suscripcionInicialSchema = z
  .object({ planId: idEntero, dias: z.number().int().min(1).max(366).optional() })
  .strict();

const crearBody = z
  .object({ agencia: agenciaNuevaSchema, admin: adminNuevoSchema, suscripcion: suscripcionInicialSchema })
  .strict();

const actualizarBody = z
  .object({ nombre, email: emailSchema, telefono: telefonoSchema, activa: z.boolean() })
  .partial()
  .strict()
  .refine((b) => Object.values(b).some((v) => v !== undefined), 'Debe enviar al menos un campo');

const listarQuery = paginacionQuery
  .extend({
    q: z.string().trim().min(1).max(100).optional(),
    activa: queryBoolean.optional(),
  })
  .strict();

module.exports = { agenciaNuevaSchema, adminNuevoSchema, crearBody, actualizarBody, listarQuery };
