// Documentación de la plataforma: planes, agencias y suscripciones (SUPER_ADMIN), /mi-agencia (ADMIN_AGENCIA)
// y /panel/plataforma (SUPER_ADMIN). RF-05 a RF-08, RN-01, RN-04, RN-05.
const {
  ref, dataDe, listaDe, errores, cuerpo, respuesta, respuestaError, sinContenido, query, refParametro,
} = require('../componentes');

const SOLO_SUPER = 'Rol: SUPER_ADMIN (ADMIN_AGENCIA y AGENTE reciben 403 `FORBIDDEN`). No pasa por tenant ni por la verificación de suscripción.';

// ---- Ejemplos ----
const PLAN_EJEMPLO = {
  id: 1, nombre: 'Básico', precioMensual: '49.00', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10, activo: true, createdAt: '2026-11-01T10:00:00.000Z', updatedAt: '2026-11-01T10:00:00.000Z',
};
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
const CONSUMO_EJEMPLO = {
  usuarios: { usados: 2, limite: 3 }, reservasMes: { usados: 12, limite: 50 }, paquetes: { usados: 4, limite: 10 },
};
const META = { page: 1, limit: 10, total: 1, totalPages: 1 };

// ---- Cuerpos ----
const limite = (descripcion) => ({
  type: 'integer', minimum: 1, maximum: 2147483647, nullable: true, description: `${descripcion}. null = ilimitado (debe enviarse de forma explícita).`,
});
const PROPS_PLAN = {
  nombre: { type: 'string', minLength: 1, maxLength: 50, example: 'Básico' },
  precioMensual: {
    oneOf: [{ type: 'string', pattern: '^\\d+(\\.\\d{1,2})?$' }, { type: 'number', exclusiveMinimum: true, minimum: 0 }],
    description: 'Mayor que 0, hasta 2 decimales y como máximo 99999999.99.',
    example: '49.00',
  },
  maxUsuarios: limite('Máximo de usuarios activos'),
  maxReservasMes: limite('Máximo de reservas creadas por mes calendario (incluye canceladas)'),
  maxPaquetes: limite('Máximo de paquetes activos'),
  activo: { type: 'boolean', default: true },
};
const EMAIL = { type: 'string', format: 'email', maxLength: 120 };
const PASSWORD = {
  type: 'string', minLength: 8, maxLength: 72, description: 'De 8 a 72 caracteres (máximo 72 bytes), con al menos una letra y un dígito.',
};
const BODY_SUSCRIPCION = {
  type: 'object',
  additionalProperties: false,
  required: ['planId'],
  properties: {
    planId: { type: 'integer', minimum: 1, example: 1 },
    dias: { type: 'integer', minimum: 1, maximum: 366, default: 30, description: 'Duración en días (por defecto 30).' },
  },
};
const AGENCIA_ALTA = {
  type: 'object',
  additionalProperties: false,
  required: ['nombre', 'ruc', 'email'],
  properties: {
    nombre: { type: 'string', minLength: 1, maxLength: 120 },
    ruc: { type: 'string', pattern: '^\\d{11}$', description: 'Debe tener 11 dígitos.' },
    email: EMAIL,
    telefono: { type: 'string', maxLength: 20, nullable: true },
  },
};

const FILTRO_ID_404 = 'Errores: 400 `INVALID_ID`, 401, 403, 404';

module.exports = {
  // ------------------------------------------------------------------ Planes
  '/planes': {
    get: {
      tags: ['Planes'],
      summary: 'Listar planes de suscripción',
      operationId: 'planesListar',
      description: `${SOLO_SUPER}\n\nOrden: precio mensual ascendente, luego id. Errores: 401, 403, 422.`,
      parameters: [refParametro('Page'), refParametro('Limit'), query('activo', { type: 'boolean' }, 'Filtra por planes activos o inactivos')],
      responses: {
        200: respuesta('Lista paginada de planes', listaDe(ref('Plan')), { data: [PLAN_EJEMPLO], meta: META }),
        ...errores(401, 403, 422),
      },
    },
    post: {
      tags: ['Planes'],
      summary: 'Crear un plan',
      operationId: 'planesCrear',
      description:
        `${SOLO_SUPER}\n\nLos tres límites son obligatorios; \`null\` significa ilimitado.\n\n`
        + 'Errores: 401, 403, 422, 409 `PLAN_DUPLICADO` (ya existe un plan con ese nombre).',
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['nombre', 'precioMensual', 'maxUsuarios', 'maxReservasMes', 'maxPaquetes'],
        properties: PROPS_PLAN,
      }, {
        nombre: 'Básico', precioMensual: '49.00', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10,
      }),
      responses: {
        201: respuesta('Plan creado', dataDe(ref('Plan')), { data: PLAN_EJEMPLO }),
        409: respuestaError('`PLAN_DUPLICADO`: ya existe un plan con ese nombre.', 'PLAN_DUPLICADO', 'Ya existe un plan con ese nombre'),
        ...errores(401, 403, 422),
      },
    },
  },

  '/planes/{id}': {
    parameters: [refParametro('Id')],
    get: {
      tags: ['Planes'],
      summary: 'Obtener un plan',
      operationId: 'planesObtener',
      description: `${SOLO_SUPER}\n\nIncluye cuántas agencias tienen una suscripción activa con este plan. ${FILTRO_ID_404}.`,
      responses: {
        200: respuesta('Plan', dataDe({
          allOf: [ref('Plan'), { type: 'object', properties: { agenciasConSuscripcionActiva: { type: 'integer', minimum: 0, example: 3 } }, required: ['agenciasConSuscripcionActiva'] }],
        }), { data: { ...PLAN_EJEMPLO, agenciasConSuscripcionActiva: 3 } }),
        ...errores(400, 401, 403, 404),
      },
    },
    put: {
      tags: ['Planes'],
      summary: 'Actualizar un plan',
      operationId: 'planesActualizar',
      description:
        `${SOLO_SUPER}\n\nActualización parcial (al menos un campo). Bajar un límite por debajo del uso actual está permitido: solo impide nuevas altas (RN-05).\n\n`
        + 'Errores: 400 `INVALID_ID`, 401, 403, 404, 422, 409 `PLAN_DUPLICADO`.',
      requestBody: cuerpo({
        type: 'object', additionalProperties: false, minProperties: 1, properties: PROPS_PLAN,
      }, { precioMensual: '59.00', maxPaquetes: null }),
      responses: {
        200: respuesta('Plan actualizado', dataDe(ref('Plan')), { data: { ...PLAN_EJEMPLO, precioMensual: '59.00', maxPaquetes: null } }),
        409: respuestaError('`PLAN_DUPLICADO`: ya existe otro plan con ese nombre.', 'PLAN_DUPLICADO', 'Ya existe un plan con ese nombre'),
        ...errores(400, 401, 403, 404, 422),
      },
    },
    delete: {
      tags: ['Planes'],
      summary: 'Eliminar un plan',
      operationId: 'planesEliminar',
      description:
        `${SOLO_SUPER}\n\nSolo se puede eliminar un plan sin suscripciones; si tiene alguna se sugiere desactivarlo (\`activo: false\`).\n\n`
        + 'Errores: 400 `INVALID_ID`, 401, 403, 404, 409 `PLAN_EN_USO`.',
      responses: {
        204: sinContenido('Plan eliminado'),
        409: respuestaError('`PLAN_EN_USO`: el plan tiene suscripciones; desactívelo en su lugar.', 'PLAN_EN_USO', 'El plan tiene suscripciones; desactívelo en lugar de eliminarlo'),
        ...errores(400, 401, 403, 404),
      },
    },
  },

  // ---------------------------------------------------------------- Agencias
  '/agencias': {
    get: {
      tags: ['Agencias'],
      summary: 'Listar agencias',
      operationId: 'agenciasListar',
      description: `${SOLO_SUPER}\n\nCada agencia incluye su \`suscripcionActual\` y \`usuariosActivos\`. Orden: nombre ascendente, luego id. Errores: 401, 403, 422.`,
      parameters: [
        refParametro('Page'),
        refParametro('Limit'),
        query('q', { type: 'string', maxLength: 100 }, 'Busca en nombre, RUC o email'),
        query('activa', { type: 'boolean' }, 'Filtra por agencias activas o inactivas'),
      ],
      responses: {
        200: respuesta('Lista paginada de agencias', listaDe({
          allOf: [ref('Agencia'), { type: 'object', properties: { usuariosActivos: { type: 'integer', minimum: 0, example: 2 } }, required: ['usuariosActivos'] }],
        }), { data: [{ ...AGENCIA_EJEMPLO, usuariosActivos: 2 }], meta: META }),
        ...errores(401, 403, 422),
      },
    },
    post: {
      tags: ['Agencias'],
      summary: 'Dar de alta una agencia (RF-06)',
      operationId: 'agenciasCrear',
      description:
        `${SOLO_SUPER}\n\nCrea en una transacción la agencia, su primer ADMIN_AGENCIA y su suscripción con el plan y la duración elegidos. No devuelve token.\n\n`
        + 'Errores:\n'
        + '- 401, 403, 422.\n'
        + '- 404 `NOT_FOUND`: el plan no existe.\n'
        + '- 409 `PLAN_INACTIVO`: el plan está desactivado.\n'
        + '- 409 `RUC_DUPLICADO`.\n'
        + '- 409 `EMAIL_DUPLICADO` (RN-02).',
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['agencia', 'admin', 'suscripcion'],
        properties: {
          agencia: AGENCIA_ALTA,
          admin: {
            type: 'object',
            additionalProperties: false,
            required: ['nombre', 'email', 'password'],
            properties: { nombre: { type: 'string', minLength: 1, maxLength: 120 }, email: EMAIL, password: PASSWORD },
          },
          suscripcion: BODY_SUSCRIPCION,
        },
      }, {
        agencia: { nombre: 'Andes Travel', ruc: '20123456789', email: 'contacto@andestravel.pe' },
        admin: { nombre: 'Ana Rojas', email: 'admin@andestravel.pe', password: 'ClaveSegura2026' },
        suscripcion: { planId: 1, dias: 30 },
      }),
      responses: {
        201: respuesta('Agencia creada', dataDe({
          type: 'object',
          properties: { agencia: ref('Agencia'), admin: ref('UsuarioPublico'), suscripcion: ref('Suscripcion') },
          required: ['agencia', 'admin', 'suscripcion'],
        }), {
          data: {
            agencia: AGENCIA_EJEMPLO,
            admin: {
              id: 2, agenciaId: 1, nombre: 'Ana Rojas', email: 'admin@andestravel.pe', rol: 'ADMIN_AGENCIA', activo: true, createdAt: '2026-11-26T15:00:00.000Z', updatedAt: '2026-11-26T15:00:00.000Z',
            },
            suscripcion: SUSCRIPCION_EJEMPLO,
          },
        }),
        409: respuestaError('Conflicto: `PLAN_INACTIVO`, `RUC_DUPLICADO` o `EMAIL_DUPLICADO`.', 'RUC_DUPLICADO', 'Ya existe una agencia con ese RUC'),
        ...errores(401, 403, 404, 422),
      },
    },
  },

  '/agencias/{id}': {
    parameters: [refParametro('Id')],
    get: {
      tags: ['Agencias'],
      summary: 'Obtener una agencia',
      operationId: 'agenciasObtener',
      description: `${SOLO_SUPER}\n\nIncluye el historial de suscripciones (más reciente primero) y el consumo frente a los límites del plan. ${FILTRO_ID_404}.`,
      responses: {
        200: respuesta('Agencia', dataDe({
          allOf: [ref('Agencia'), {
            type: 'object',
            properties: { suscripciones: { type: 'array', items: ref('Suscripcion') }, consumo: ref('Consumo') },
            required: ['suscripciones', 'consumo'],
          }],
        }), { data: { ...AGENCIA_EJEMPLO, suscripciones: [SUSCRIPCION_EJEMPLO], consumo: CONSUMO_EJEMPLO } }),
        ...errores(400, 401, 403, 404),
      },
    },
    put: {
      tags: ['Agencias'],
      summary: 'Actualizar o desactivar una agencia',
      operationId: 'agenciasActualizar',
      description:
        `${SOLO_SUPER}\n\nActualización parcial (al menos un campo). El RUC no se edita (enviarlo da 422). `
        + 'Una agencia con `activa: false` queda en solo lectura (403 `AGENCIA_INACTIVA` en sus escrituras, RN-04).\n\n'
        + 'Errores: 400 `INVALID_ID`, 401, 403, 404, 422.',
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        minProperties: 1,
        properties: {
          nombre: { type: 'string', minLength: 1, maxLength: 120 },
          email: EMAIL,
          telefono: { type: 'string', maxLength: 20, nullable: true },
          activa: { type: 'boolean' },
        },
      }, { activa: false }),
      responses: {
        200: respuesta('Agencia actualizada', dataDe(ref('Agencia')), { data: { ...AGENCIA_EJEMPLO, activa: false } }),
        ...errores(400, 401, 403, 404, 422),
      },
    },
  },

  // ---------------------------------------------------------- Suscripciones
  '/agencias/{id}/suscripciones': {
    parameters: [refParametro('Id')],
    post: {
      tags: ['Suscripciones'],
      summary: 'Asignar o renovar la suscripción de una agencia (RF-07)',
      operationId: 'suscripcionesAsignar',
      description:
        `${SOLO_SUPER}\n\nEn una transacción bajo bloqueo de la agencia: si tiene una suscripción ACTIVA, esta pasa a VENCIDA y la nueva comienza hoy; `
        + 'si la anterior seguía vigente, se conservan los días restantes (`fechaFin` = fin anterior + `dias`). Cambiar de plan es renovar con otro `planId`. '
        + 'Las suscripciones SUSPENDIDA se conservan como historial.\n\n'
        + 'Errores: 400 `INVALID_ID`, 401, 403, 422, 404 (la agencia o el plan no existen), 409 `PLAN_INACTIVO`.',
      requestBody: cuerpo(BODY_SUSCRIPCION, { planId: 2, dias: 30 }),
      responses: {
        201: respuesta('Suscripción creada', dataDe(ref('Suscripcion')), { data: SUSCRIPCION_EJEMPLO }),
        409: respuestaError('`PLAN_INACTIVO`: el plan está desactivado.', 'PLAN_INACTIVO', 'El plan está inactivo'),
        ...errores(400, 401, 403, 404, 422),
      },
    },
  },

  '/suscripciones/{id}': {
    parameters: [refParametro('Id')],
    patch: {
      tags: ['Suscripciones'],
      summary: 'Suspender o reactivar una suscripción',
      operationId: 'suscripcionesCambiarEstado',
      description:
        `${SOLO_SUPER}\n\nTransiciones permitidas: \`ACTIVA → SUSPENDIDA\` y \`SUSPENDIDA → ACTIVA\`. Cualquier otra, incluido el mismo estado o partir de VENCIDA, es 409.\n\n`
        + 'Errores:\n'
        + '- 400 `INVALID_ID`, 401, 403, 404, 422.\n'
        + '- 409 `TRANSICION_INVALIDA` (`details: { actual, nuevo }`).\n'
        + '- 409 `SUSCRIPCION_ACTIVA_EXISTENTE`: al reactivar, la agencia ya tiene otra ACTIVA.\n'
        + '- 409 `SUSCRIPCION_EXPIRADA`: al reactivar, `fechaFin` ya pasó; se renueva con `POST /agencias/{id}/suscripciones`.',
      requestBody: cuerpo({
        type: 'object',
        additionalProperties: false,
        required: ['estado'],
        properties: { estado: { type: 'string', enum: ['SUSPENDIDA', 'ACTIVA'] } },
      }, { estado: 'SUSPENDIDA' }),
      responses: {
        200: respuesta('Suscripción actualizada', dataDe(ref('Suscripcion')), { data: { ...SUSCRIPCION_EJEMPLO, estado: 'SUSPENDIDA', vigente: false } }),
        409: respuestaError(
          'Conflicto: `TRANSICION_INVALIDA`, `SUSCRIPCION_ACTIVA_EXISTENTE` o `SUSCRIPCION_EXPIRADA`.',
          'TRANSICION_INVALIDA',
          'Transición de estado no permitida',
          { actual: 'VENCIDA', nuevo: 'ACTIVA' },
        ),
        ...errores(400, 401, 403, 404, 422),
      },
    },
  },

  // -------------------------------------------------------------- Mi agencia
  '/mi-agencia': {
    get: {
      tags: ['Mi agencia'],
      summary: 'Datos, plan y consumo de la propia agencia (RF-08)',
      operationId: 'miAgencia',
      description:
        'Rol: ADMIN_AGENCIA (AGENTE y SUPER_ADMIN reciben 403 `FORBIDDEN`). Pasa por tenant; al ser una lectura no se bloquea por agencia inactiva ni suscripción vencida (RN-04). '
        + '`consumo.*.limite` es `null` si es ilimitado o si no hay suscripción vigente; `soloLectura` indica agencia inactiva o sin suscripción vigente.\n\n'
        + 'Errores: 401, 403.',
      responses: {
        200: respuesta('Agencia, suscripción y consumo', dataDe({
          type: 'object',
          properties: {
            agencia: {
              type: 'object',
              properties: {
                id: { type: 'integer' },
                nombre: { type: 'string' },
                ruc: { type: 'string' },
                email: { type: 'string', format: 'email' },
                telefono: { type: 'string', nullable: true },
                activa: { type: 'boolean' },
              },
              required: ['id', 'nombre', 'ruc', 'email', 'telefono', 'activa'],
            },
            suscripcion: { allOf: [ref('Suscripcion')], nullable: true },
            consumo: ref('Consumo'),
            soloLectura: { type: 'boolean' },
          },
          required: ['agencia', 'suscripcion', 'consumo', 'soloLectura'],
        }), {
          data: {
            agencia: {
              id: 1, nombre: 'Andes Travel', ruc: '20123456789', email: 'contacto@andestravel.pe', telefono: '+51 1 555 0100', activa: true,
            },
            suscripcion: SUSCRIPCION_EJEMPLO,
            consumo: CONSUMO_EJEMPLO,
            soloLectura: false,
          },
        }),
        ...errores(401, 403),
      },
    },
  },

  // ------------------------------------------------------ Panel de plataforma
  '/panel/plataforma': {
    get: {
      tags: ['Panel'],
      summary: 'Resumen de la plataforma',
      operationId: 'panelPlataforma',
      description:
        `${SOLO_SUPER}\n\nSolo cifras de plataforma (agencias, suscripciones, planes y usuarios); no incluye clientes, reservas ni pagos (RN-01). `
        + '`ingresoMensualEstimado` suma el precio mensual de las suscripciones vigentes.\n\nErrores: 401, 403.',
      responses: {
        200: respuesta('Resumen de plataforma', dataDe(ref('PanelPlataforma')), {
          data: {
            agencias: { total: 10, activas: 9, inactivas: 1 },
            suscripciones: {
              vigentes: 8, activasVencidasPorFecha: 1, suspendidas: 1, vencidas: 4,
            },
            planes: [{ id: 1, nombre: 'Básico', precioMensual: '49.00', agenciasVigentes: 8 }],
            usuariosActivos: 27,
            ingresoMensualEstimado: '392.00',
          },
        }),
        ...errores(401, 403),
      },
    },
  },
};
