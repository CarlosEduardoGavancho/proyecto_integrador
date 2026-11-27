// Documentación de /usuarios: usuarios de la agencia (ADMIN_AGENCIA). RF-04, RN-02, RN-05, RN-19 (segunda parte).
const {
  ref, dataDe, listaDe, errores, cuerpo, respuesta, respuestaError, query, refParametro,
} = require('../componentes');

const ROL_USUARIO = { type: 'string', enum: ['ADMIN_AGENCIA', 'AGENTE'], description: 'No se pueden crear usuarios SUPER_ADMIN por API.' };
const EMAIL = { type: 'string', format: 'email', maxLength: 120, description: 'Único en toda la plataforma (RN-02); se normaliza a minúsculas.' };
const PASSWORD = {
  type: 'string', minLength: 8, maxLength: 72, description: 'De 8 a 72 caracteres (máximo 72 bytes), con al menos una letra y un dígito. Se guarda como hash.',
};

const USUARIO_EJEMPLO = {
  id: 5, agenciaId: 1, nombre: 'Lucía Torres', email: 'lucia@andestravel.pe', rol: 'AGENTE', activo: true, createdAt: '2026-11-20T09:00:00.000Z', updatedAt: '2026-11-20T09:00:00.000Z',
};

const AVISO_PASSWORD_AJENA = 'Se cambió la contraseña de otro usuario; sus sesiones activas se cerraron.';

const SOLO_ADMIN = 'Rol: ADMIN_AGENCIA (SUPER_ADMIN y AGENTE reciben 403 `FORBIDDEN`). Pasa por tenant: solo ve usuarios de su agencia (otra agencia = 404).';
const ESCRITURA = 'Escritura: requiere agencia activa (403 `AGENCIA_INACTIVA`) y suscripción vigente (403 `SUSCRIPCION_NO_VIGENTE`) (RN-04).';

module.exports = {
  '/usuarios': {
    get: {
      tags: ['Usuarios'],
      summary: 'Listar usuarios de la agencia',
      operationId: 'usuariosListar',
      description: `${SOLO_ADMIN}\n\nOrden: nombre ascendente, luego id. Errores: 401, 403, 422 (query inválida).`,
      parameters: [
        refParametro('Page'),
        refParametro('Limit'),
        query('q', { type: 'string', maxLength: 100 }, 'Busca en nombre o email'),
        query('rol', ROL_USUARIO, 'Filtra por rol'),
        query('activo', { type: 'boolean' }, 'Filtra por estado activo'),
      ],
      responses: {
        200: respuesta('Lista paginada de usuarios', listaDe(ref('UsuarioPublico')), {
          data: [USUARIO_EJEMPLO], meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
        }),
        ...errores(401, 403, 422),
      },
    },
    post: {
      tags: ['Usuarios'],
      summary: 'Crear un usuario de la agencia',
      operationId: 'usuariosCrear',
      description:
        `${SOLO_ADMIN}\n${ESCRITURA}\n\n`
        + 'El usuario queda asociado a la agencia del administrador y activo; `agenciaId`, `activo` o el rol `SUPER_ADMIN` en el cuerpo dan 422.\n\n'
        + 'Errores:\n'
        + '- 401, 403, 422.\n'
        + '- 409 `LIMITE_PLAN` (RN-05): se alcanzó el máximo de usuarios activos del plan (`details: { recurso: "usuarios", limite, usados }`).\n'
        + '- 409 `EMAIL_DUPLICADO` (RN-02): el email ya existe en la plataforma.',
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['nombre', 'email', 'password', 'rol'],
        properties: {
          nombre: { type: 'string', minLength: 1, maxLength: 120, example: 'Lucía Torres' },
          email: { ...EMAIL, example: 'lucia@andestravel.pe' },
          password: { ...PASSWORD, example: 'ClaveSegura2026' },
          rol: { ...ROL_USUARIO, example: 'AGENTE' },
        },
      }, {
        nombre: 'Lucía Torres', email: 'lucia@andestravel.pe', password: 'ClaveSegura2026', rol: 'AGENTE',
      }),
      responses: {
        201: respuesta('Usuario creado', dataDe(ref('UsuarioPublico')), { data: USUARIO_EJEMPLO }),
        409: respuestaError('Conflicto: `LIMITE_PLAN` o `EMAIL_DUPLICADO`.', 'LIMITE_PLAN', 'Se alcanzó el límite del plan', { recurso: 'usuarios', limite: 3, usados: 3 }),
        ...errores(401, 403, 422),
      },
    },
  },

  '/usuarios/{id}': {
    parameters: [refParametro('Id')],
    get: {
      tags: ['Usuarios'],
      summary: 'Obtener un usuario de la agencia',
      operationId: 'usuariosObtener',
      description: `${SOLO_ADMIN}\n\nErrores: 400 \`INVALID_ID\`, 401, 403, 404 (no existe, es de otra agencia o es el SUPER_ADMIN).`,
      responses: {
        200: respuesta('Usuario', dataDe(ref('UsuarioPublico')), { data: USUARIO_EJEMPLO }),
        ...errores(400, 401, 403, 404),
      },
    },
    put: {
      tags: ['Usuarios'],
      summary: 'Actualizar o desactivar un usuario',
      operationId: 'usuariosActualizar',
      description:
        `${SOLO_ADMIN}\n${ESCRITURA}\n\n`
        + 'Actualización parcial: al menos un campo. No existe DELETE; para dar de baja se envía `activo: false` (RF-04). '
        + 'Se incrementa `tokenVersion` (invalida los tokens vigentes del usuario) si cambia `password`, cambia `rol` o `activo` pasa a `false`. '
        + '`password` se guarda siempre como hash.\n\n'
        + 'Cambio de contraseña (revisión Fase 3, A1):\n'
        + '- **La propia** (`id` igual al del administrador autenticado): `passwordActual` es obligatoria y se verifica contra el hash guardado; si falta o no coincide, 422 con `campo: passwordActual`. '
        + 'Este PUT cierra la sesión actual (sube `tokenVersion`) y no devuelve un token nuevo: para cambiarla y conservar la sesión use `PATCH /auth/password`.\n'
        + '- **La de otro usuario de la agencia**: se permite sin `passwordActual` (enviarla da 422 `campo: passwordActual`), sus sesiones activas se cierran y la respuesta incluye `meta.aviso`. Queda un registro de auditoría sin datos sensibles.\n'
        + '- `passwordActual` sin `password` da 422.\n\n'
        + 'Errores:\n'
        + '- 400 `INVALID_ID`, 401, 403, 404, 422 (también `passwordActual` ausente o incorrecta al cambiar la propia contraseña).\n'
        + '- 409 `AUTOGESTION_NO_PERMITIDA`: el administrador intenta desactivarse o cambiarse el rol a sí mismo.\n'
        + '- 409 `ULTIMO_ADMIN` (RN-19): la agencia quedaría sin un ADMIN_AGENCIA activo.\n'
        + '- 409 `LIMITE_PLAN` (RN-05): reactivar (`activo: true`) un usuario inactivo cuando se alcanzó el límite.\n'
        + '- 409 `EMAIL_DUPLICADO` (RN-02).',
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        minProperties: 1,
        properties: {
          nombre: { type: 'string', minLength: 1, maxLength: 120 },
          email: EMAIL,
          rol: ROL_USUARIO,
          activo: { type: 'boolean' },
          password: PASSWORD,
          passwordActual: {
            type: 'string', minLength: 1, maxLength: 72, description: 'Contraseña actual del propio administrador. Obligatoria al cambiar la propia `password`; prohibida al cambiar la de otro usuario; solo válida junto con `password`.',
          },
        },
      }, { nombre: 'Lucía Torres Vega', activo: true }),
      responses: {
        200: respuesta('Usuario actualizado. Si se cambió la contraseña de otro usuario, `meta.aviso` lo indica.', {
          type: 'object',
          properties: {
            data: ref('UsuarioPublico'),
            meta: {
              type: 'object',
              description: 'Solo al cambiar la contraseña de otro usuario.',
              properties: { aviso: { type: 'string', example: AVISO_PASSWORD_AJENA } },
            },
          },
          required: ['data'],
        }, { data: { ...USUARIO_EJEMPLO, nombre: 'Lucía Torres Vega' } }),
        409: respuestaError(
          'Conflicto: `AUTOGESTION_NO_PERMITIDA`, `ULTIMO_ADMIN`, `LIMITE_PLAN` o `EMAIL_DUPLICADO`.',
          'AUTOGESTION_NO_PERMITIDA',
          'No puede desactivarse ni cambiar su propio rol',
        ),
        ...errores(400, 401, 403, 404, 422),
      },
    },
  },
};
