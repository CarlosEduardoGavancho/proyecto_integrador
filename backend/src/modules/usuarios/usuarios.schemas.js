// Validación Zod del módulo Usuarios de la agencia (RN-01, RN-02, RF-03). Todos los body y query son .strict():
// un campo extra (agenciaId, passwordHash, tokenVersion, activo en el alta...) responde 422, así no hay mass assignment.
// Un ADMIN_AGENCIA solo puede asignar los roles ADMIN_AGENCIA y AGENTE; SUPER_ADMIN no es asignable por API.
const { z } = require('zod');
const { paginacionQuery, queryBoolean, idParam, emailSchema } = require('../../utils/zodComun');
const { passwordSchema } = require('../auth/passwords');

// Roles que un administrador de agencia puede asignar (nunca SUPER_ADMIN).
const ROLES_ASIGNABLES = ['ADMIN_AGENCIA', 'AGENTE'];

const nombreSchema = z.string().trim().min(1, 'El nombre es obligatorio').max(120);

const listarQuery = paginacionQuery
  .extend({
    q: z.string().trim().max(100).optional(), // busca en nombre o email
    rol: z.enum(ROLES_ASIGNABLES).optional(),
    activo: queryBoolean.optional(),
  })
  .strict();

// RN-02: el email se normaliza (trim + minúsculas) por emailSchema. La contraseña sigue la política de D5.
const crearBody = z
  .object({
    nombre: nombreSchema,
    email: emailSchema,
    password: passwordSchema,
    rol: z.enum(ROLES_ASIGNABLES),
  })
  .strict();

// PUT parcial: todos opcionales, al menos uno obligatorio. `passwordActual` solo acompaña a `password`: el servicio
// la exige al cambiar la propia contraseña y la rechaza al cambiar la de otro usuario (revisión Fase 3, A1).
const actualizarBody = z
  .object({
    nombre: nombreSchema.optional(),
    email: emailSchema.optional(),
    rol: z.enum(ROLES_ASIGNABLES).optional(),
    activo: z.boolean().optional(),
    password: passwordSchema.optional(),
    passwordActual: z.string().min(1, 'La contraseña actual no puede estar vacía').max(72).optional(),
  })
  .strict()
  .refine((datos) => Object.keys(datos).length >= 1, 'Debe enviar al menos un campo')
  .refine((datos) => datos.passwordActual === undefined || datos.password !== undefined, {
    message: 'passwordActual solo se envía junto con password',
    path: ['passwordActual'],
  });

module.exports = { ROLES_ASIGNABLES, listarQuery, crearBody, actualizarBody, idParam };
