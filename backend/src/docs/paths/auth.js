// Documentación de /auth (módulo Usuarios del Hito 1): login, registro público de agencia, perfil y cambio de contraseña.
const {
  ref, dataDe, errores, publico, cuerpo, respuesta, respuestaError,
} = require('../componentes');

const EMAIL = { type: 'string', format: 'email', maxLength: 120, description: 'Se normaliza a minúsculas y sin espacios.', example: 'admin@andestravel.pe' };
const PASSWORD_NUEVA = {
  type: 'string',
  minLength: 8,
  maxLength: 72,
  description: 'De 8 a 72 caracteres (máximo 72 bytes UTF-8), con al menos una letra y un dígito.',
  example: 'ClaveSegura2026',
};

const USUARIO_EJEMPLO = {
  id: 2, agenciaId: 1, nombre: 'Ana Rojas', email: 'admin@andestravel.pe', rol: 'ADMIN_AGENCIA', activo: true, createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z',
};
const SESION_EJEMPLO = { token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...', tipo: 'Bearer', expiraEn: '2026-11-26T23:00:00.000Z' };
const SUSCRIPCION_EJEMPLO = {
  id: 1,
  agenciaId: 1,
  estado: 'ACTIVA',
  fechaInicio: '2026-11-26',
  fechaFin: '2026-12-26',
  vigente: true,
  plan: { id: 1, nombre: 'Básico', precioMensual: '49.00', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 },
  createdAt: '2026-11-26T15:00:00.000Z',
};
const AGENCIA_EJEMPLO = {
  id: 1, nombre: 'Andes Travel', ruc: '20123456789', email: 'contacto@andestravel.pe', telefono: '+51 1 555 0100', activa: true, createdAt: '2026-11-26T15:00:00.000Z', updatedAt: '2026-11-26T15:00:00.000Z', suscripcionActual: SUSCRIPCION_EJEMPLO,
};

const agenciaRegistro = {
  type: 'object',
  additionalProperties: false,
  required: ['nombre', 'ruc', 'email'],
  properties: {
    nombre: { type: 'string', minLength: 1, maxLength: 120, example: 'Andes Travel' },
    ruc: { type: 'string', pattern: '^\\d{11}$', description: 'Debe tener 11 dígitos.', example: '20123456789' },
    email: EMAIL,
    telefono: { type: 'string', maxLength: 20, nullable: true, example: '+51 1 555 0100' },
  },
};
const adminRegistro = {
  type: 'object',
  additionalProperties: false,
  required: ['nombre', 'email', 'password'],
  properties: {
    nombre: { type: 'string', minLength: 1, maxLength: 120, example: 'Ana Rojas' },
    email: EMAIL,
    password: PASSWORD_NUEVA,
  },
};

module.exports = {
  '/auth/login': {
    post: {
      tags: ['Auth'],
      summary: 'Iniciar sesión',
      operationId: 'authLogin',
      description:
        'Público, con límite de intentos por IP (429 `DEMASIADAS_SOLICITUDES`). Devuelve un JWT (HS256) para enviar como `Authorization: Bearer <token>`.\n\n'
        + 'Errores propios:\n'
        + '- 401 `CREDENCIALES_INVALIDAS`: mismo mensaje si el email no existe o la contraseña no coincide.\n'
        + '- 403 `USUARIO_INACTIVO`: solo si la contraseña es correcta y el usuario está desactivado.\n'
        + '- 422 `VALIDATION_ERROR`: cuerpo inválido.\n'
        + '- 429 `DEMASIADAS_SOLICITUDES`.\n\n'
        + 'Una agencia desactivada o sin suscripción vigente **no** impide el login: queda en solo lectura (RN-04).',
      ...publico,
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['email', 'password'],
        properties: {
          email: EMAIL,
          password: { type: 'string', minLength: 1, maxLength: 72, example: 'ClaveSegura2026' },
        },
      }, { email: 'admin@andestravel.pe', password: 'ClaveSegura2026' }),
      responses: {
        200: respuesta('Sesión iniciada', dataDe({
          allOf: [
            ref('Sesion'),
            {
              type: 'object',
              properties: {
                usuario: {
                  allOf: [ref('UsuarioPublico'), {
                    type: 'object',
                    properties: { agencia: { allOf: [ref('AgenciaBasica')], nullable: true, description: 'null para SUPER_ADMIN' } },
                  }],
                },
              },
              required: ['usuario'],
            },
          ],
        }), { data: { ...SESION_EJEMPLO, usuario: { ...USUARIO_EJEMPLO, agencia: { id: 1, nombre: 'Andes Travel', activa: true } } } }),
        401: respuestaError('`CREDENCIALES_INVALIDAS`: correo o contraseña incorrectos.', 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos'),
        403: respuestaError('`USUARIO_INACTIVO`: el usuario está desactivado (solo si la contraseña es correcta).', 'USUARIO_INACTIVO', 'El usuario está desactivado'),
        ...errores(422, 429),
      },
    },
  },

  '/auth/register-agencia': {
    post: {
      tags: ['Auth'],
      summary: 'Registrar una agencia (RF-02)',
      operationId: 'authRegisterAgencia',
      description:
        'Público, con límite de intentos por IP. En una sola transacción crea la agencia, su suscripción inicial '
        + '(plan `PLAN_REGISTRO`, por defecto "Básico", durante `DIAS_SUSCRIPCION_INICIAL` días) y su primer ADMIN_AGENCIA, y devuelve la sesión. '
        + 'Si algo falla no queda nada creado.\n\n'
        + 'Errores propios:\n'
        + '- 409 `RUC_DUPLICADO`: ya existe una agencia con ese RUC.\n'
        + '- 409 `EMAIL_DUPLICADO` (RN-02): el email del administrador ya existe en la plataforma.\n'
        + '- 409 `PLAN_NO_DISPONIBLE`: el plan de registro no existe o está inactivo.\n'
        + '- 422 `VALIDATION_ERROR`; 429 `DEMASIADAS_SOLICITUDES`.',
      ...publico,
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['agencia', 'admin'],
        properties: { agencia: agenciaRegistro, admin: adminRegistro },
      }, {
        agencia: { nombre: 'Andes Travel', ruc: '20123456789', email: 'contacto@andestravel.pe', telefono: '+51 1 555 0100' },
        admin: { nombre: 'Ana Rojas', email: 'admin@andestravel.pe', password: 'ClaveSegura2026' },
      }),
      responses: {
        201: respuesta('Agencia registrada', dataDe({
          allOf: [
            ref('Sesion'),
            {
              type: 'object',
              properties: { usuario: ref('UsuarioPublico'), agencia: ref('Agencia'), suscripcion: ref('Suscripcion') },
              required: ['usuario', 'agencia', 'suscripcion'],
            },
          ],
        }), { data: { ...SESION_EJEMPLO, usuario: USUARIO_EJEMPLO, agencia: AGENCIA_EJEMPLO, suscripcion: SUSCRIPCION_EJEMPLO } }),
        409: respuestaError('Conflicto: `RUC_DUPLICADO`, `EMAIL_DUPLICADO` o `PLAN_NO_DISPONIBLE`.', 'RUC_DUPLICADO', 'Ya existe una agencia con ese RUC'),
        ...errores(422, 429),
      },
    },
  },

  '/auth/me': {
    get: {
      tags: ['Auth'],
      summary: 'Perfil del usuario autenticado',
      operationId: 'authMe',
      description:
        'Roles: SUPER_ADMIN, ADMIN_AGENCIA y AGENTE. `soloLectura` es `true` para un usuario de agencia con la agencia inactiva o sin suscripción vigente '
        + '(RN-04) y siempre `false` para el SUPER_ADMIN.\n\nErrores: 401 `UNAUTHENTICATED`. No hay 403 propio porque no exige rol específico.',
      responses: {
        200: respuesta('Perfil', dataDe({
          allOf: [
            ref('UsuarioPublico'),
            {
              type: 'object',
              properties: {
                agencia: { allOf: [ref('AgenciaBasica')], nullable: true },
                soloLectura: { type: 'boolean', example: false },
              },
              required: ['agencia', 'soloLectura'],
            },
          ],
        }), { data: { ...USUARIO_EJEMPLO, agencia: { id: 1, nombre: 'Andes Travel', activa: true }, soloLectura: false } }),
        ...errores(401),
      },
    },
  },

  '/auth/password': {
    patch: {
      tags: ['Auth'],
      summary: 'Cambiar la propia contraseña',
      operationId: 'authPassword',
      description:
        'Roles: SUPER_ADMIN, ADMIN_AGENCIA y AGENTE. No se bloquea por agencia inactiva ni suscripción vencida. '
        + 'Incrementa `tokenVersion`: el token anterior deja de valer y se devuelve uno nuevo.\n\n'
        + 'Errores:\n'
        + '- 401 `UNAUTHENTICATED`.\n'
        + '- 422 `VALIDATION_ERROR`: incluye `passwordActual` incorrecta (details `[{ campo: "passwordActual", mensaje: "La contraseña actual no es correcta" }]`; '
        + 'no es 401 para no confundirla con una sesión caducada) y `passwordNueva` igual a la actual.',
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['passwordActual', 'passwordNueva'],
        properties: {
          passwordActual: { type: 'string', minLength: 1, maxLength: 72, example: 'ClaveSegura2026' },
          passwordNueva: PASSWORD_NUEVA,
        },
      }, { passwordActual: 'ClaveSegura2026', passwordNueva: 'OtraClave2027' }),
      responses: {
        200: respuesta('Contraseña cambiada; token nuevo', dataDe(ref('Sesion')), { data: SESION_EJEMPLO }),
        ...errores(401, 422),
      },
    },
  },
};
