// Validación Zod del módulo Auth (login, registro público de agencia y cambio de contraseña).
// Cubre RF-02 (registro), RN-02 (email normalizado: trim + minúsculas) y la política de contraseñas de D5:
// contraseñas NUEVAS con passwordSchema; en el login solo min(1).max(72) para no revelar la política.
// Todos los body son .strict(): un campo extra responde 422 (agenciaId, rol, etc. no se aceptan nunca).
const { z } = require('zod');
const { emailSchema, rucSchema, telefonoSchema } = require('../../utils/zodComun');
const { passwordSchema } = require('./passwords');

const nombreSchema = z.string().trim().min(1, 'El nombre es obligatorio').max(120);

// Login: el email solo se normaliza (sin exigir formato) y la contraseña no pasa por la política de D5.
const loginBody = z
  .object({
    email: z.string().trim().toLowerCase().min(1, 'El email es obligatorio').max(120),
    password: z.string({ required_error: 'La contraseña es obligatoria' }).min(1, 'La contraseña es obligatoria').max(72),
  })
  .strict();

// Agencia y primer administrador (los reutiliza también el alta desde plataforma).
const agenciaBody = z
  .object({
    nombre: nombreSchema,
    ruc: rucSchema,
    email: emailSchema,
    telefono: telefonoSchema,
  })
  .strict();

const adminBody = z
  .object({
    nombre: nombreSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

const registrarAgenciaBody = z.object({ agencia: agenciaBody, admin: adminBody }).strict();

// La contraseña nueva debe diferir de la actual (si no, 422 sobre passwordNueva).
const cambiarPasswordBody = z
  .object({
    passwordActual: z.string({ required_error: 'La contraseña actual es obligatoria' }).min(1, 'La contraseña actual es obligatoria').max(72),
    passwordNueva: passwordSchema,
  })
  .strict()
  .superRefine((datos, ctx) => {
    if (datos.passwordNueva === datos.passwordActual) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['passwordNueva'],
        message: 'La contraseña nueva debe ser distinta de la actual',
      });
    }
  });

module.exports = { loginBody, registrarAgenciaBody, cambiarPasswordBody, agenciaBody, adminBody };
