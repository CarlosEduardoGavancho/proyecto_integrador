// Componentes reutilizables de la especificación OpenAPI 3.0.3 de ViajaGest (D12, sección 6 del plan de la Fase 3).
// Contrato compartido por todos los archivos de src/docs/paths/*.js: components, ref, dataDe, listaDe, errores, publico
// (más algunos helpers opcionales: cuerpo, respuesta, respuestaError, refParametro, query, sinContenido).
// Objetos planos y funciones puras: nada de estado ni dependencias.

const ref = (nombre) => ({ $ref: `#/components/schemas/${nombre}` });
const refParametro = (nombre) => ({ $ref: `#/components/parameters/${nombre}` });

// Envoltorios estándar de la API: { data } y { data: [...], meta }.
const dataDe = (schema) => ({ type: 'object', properties: { data: schema }, required: ['data'] });
const listaDe = (schema) => ({
  type: 'object',
  properties: { data: { type: 'array', items: schema }, meta: ref('Meta') },
  required: ['data', 'meta'],
});

// errores(401, 403, 404) -> { 401: {$ref E401}, 403: {...}, 404: {...} }
const errores = (...codigos) => Object.fromEntries(codigos.map((c) => [String(c), { $ref: `#/components/responses/E${c}` }]));

// Operación pública: sin esquema de seguridad (anula el security global).
const publico = { security: [] };

// ---- Helpers opcionales (no forman parte del contrato mínimo) ----

// requestBody JSON. ejemplo es opcional.
const cuerpo = (schema, ejemplo, descripcion) => ({
  required: true,
  ...(descripcion ? { description: descripcion } : {}),
  content: { 'application/json': { schema, ...(ejemplo !== undefined ? { example: ejemplo } : {}) } },
});

// Respuesta de éxito con contenido JSON y ejemplo.
const respuesta = (descripcion, schema, ejemplo) => ({
  description: descripcion,
  content: { 'application/json': { schema, ...(ejemplo !== undefined ? { example: ejemplo } : {}) } },
});

// Respuesta de error con descripción y ejemplo propios (p. ej. para un 409 con un code concreto).
const respuestaError = (descripcion, code, message, details) => ({
  description: descripcion,
  content: {
    'application/json': {
      schema: ref('Error'),
      example: { error: { code, message, ...(details !== undefined ? { details } : {}) } },
    },
  },
});

const sinContenido = (descripcion = 'Sin contenido') => ({ description: descripcion });

// Parámetro de query inline.
const query = (name, schema, description, required = false) => ({
  name, in: 'query', required, description, schema,
});

// ---- Esquemas ----

const ejemploError = (code, message, details) => ({ error: { code, message, ...(details ? { details } : {}) } });

const respuestaComun = (descripcion, code, message, details) => ({
  description: descripcion,
  content: { 'application/json': { schema: ref('Error'), example: ejemploError(code, message, details) } },
});

const nullableRef = (nombre) => ({ allOf: [ref(nombre)], nullable: true });
const str = (extra = {}) => ({ type: 'string', ...extra });
const int = (extra = {}) => ({ type: 'integer', ...extra });
const limitePlan = (descripcion) => ({ type: 'integer', nullable: true, minimum: 1, description: `${descripcion} (null = ilimitado)` });

const ROLES = ['SUPER_ADMIN', 'ADMIN_AGENCIA', 'AGENTE'];
const TIPOS_DOCUMENTO = ['DNI', 'CE', 'PASAPORTE'];
const ESTADOS_RESERVA = ['PENDIENTE', 'CONFIRMADA', 'COMPLETADA', 'CANCELADA'];

const schemas = {
  ErrorDetalle: {
    type: 'object',
    properties: {
      campo: str({ description: 'Campo que falló la validación', example: 'email' }),
      mensaje: str({ description: 'Mensaje en español', example: 'Email inválido' }),
    },
    required: ['campo', 'mensaje'],
  },
  Error: {
    type: 'object',
    description: 'Formato estándar de error de la API.',
    properties: {
      error: {
        type: 'object',
        properties: {
          code: str({ description: 'Código estable para el cliente (p. ej. VALIDATION_ERROR, LIMITE_PLAN)', example: 'VALIDATION_ERROR' }),
          message: str({ example: 'Datos inválidos' }),
          details: {
            description: 'En 422 es un arreglo de ErrorDetalle; en 409 puede ser un objeto con datos del conflicto (p. ej. { recurso, limite, usados }).',
            oneOf: [{ type: 'array', items: ref('ErrorDetalle') }, { type: 'object', additionalProperties: true }],
          },
        },
        required: ['code', 'message'],
      },
    },
    required: ['error'],
  },
  Meta: {
    type: 'object',
    description: 'Metadatos de paginación.',
    properties: {
      page: int({ minimum: 1, example: 1 }),
      limit: int({ minimum: 1, maximum: 100, example: 10 }),
      total: int({ minimum: 0, example: 42 }),
      totalPages: int({ minimum: 0, example: 5 }),
    },
    required: ['page', 'limit', 'total', 'totalPages'],
  },
  Decimal: { type: 'string', pattern: '^\\d+\\.\\d{2}$', description: 'Monto con 2 decimales, como texto para no perder precisión.', example: '120.00' },
  Fecha: { type: 'string', format: 'date', description: 'Fecha YYYY-MM-DD (zona horaria del negocio).', example: '2026-12-15' },
  Sesion: {
    type: 'object',
    properties: {
      token: str({ description: 'JWT firmado (HS256). Se envía como `Authorization: Bearer <token>`.' }),
      tipo: str({ enum: ['Bearer'], example: 'Bearer' }),
      expiraEn: str({ format: 'date-time', description: 'Instante de vencimiento del token (claim exp).', example: '2026-11-26T20:00:00.000Z' }),
    },
    required: ['token', 'tipo', 'expiraEn'],
  },
  AgenciaBasica: {
    type: 'object',
    description: 'Datos mínimos de la agencia de un usuario.',
    properties: { id: int({ example: 1 }), nombre: str({ example: 'Andes Travel' }), activa: { type: 'boolean', example: true } },
    required: ['id', 'nombre', 'activa'],
  },
  UsuarioPublico: {
    type: 'object',
    description: 'Usuario sin datos sensibles (nunca incluye passwordHash ni tokenVersion).',
    properties: {
      id: int({ example: 3 }),
      agenciaId: { type: 'integer', nullable: true, description: 'null solo para SUPER_ADMIN', example: 1 },
      nombre: str({ example: 'Lucía Torres' }),
      email: str({ format: 'email', example: 'lucia@andestravel.pe' }),
      rol: str({ enum: ROLES, example: 'AGENTE' }),
      activo: { type: 'boolean', example: true },
      createdAt: str({ format: 'date-time' }),
      updatedAt: str({ format: 'date-time' }),
    },
    required: ['id', 'agenciaId', 'nombre', 'email', 'rol', 'activo', 'createdAt', 'updatedAt'],
  },
  Plan: {
    type: 'object',
    properties: {
      id: int({ example: 1 }),
      nombre: str({ example: 'Básico' }),
      precioMensual: ref('Decimal'),
      maxUsuarios: limitePlan('Máximo de usuarios activos'),
      maxReservasMes: limitePlan('Máximo de reservas creadas por mes calendario'),
      maxPaquetes: limitePlan('Máximo de paquetes activos'),
      activo: { type: 'boolean', example: true },
      createdAt: str({ format: 'date-time' }),
      updatedAt: str({ format: 'date-time' }),
    },
    required: ['id', 'nombre', 'precioMensual', 'maxUsuarios', 'maxReservasMes', 'maxPaquetes', 'activo', 'createdAt', 'updatedAt'],
  },
  Suscripcion: {
    type: 'object',
    properties: {
      id: int({ example: 7 }),
      agenciaId: int({ example: 1 }),
      estado: str({ enum: ['ACTIVA', 'VENCIDA', 'SUSPENDIDA'], example: 'ACTIVA' }),
      fechaInicio: ref('Fecha'),
      fechaFin: ref('Fecha'),
      vigente: { type: 'boolean', description: 'ACTIVA y fechaInicio <= hoy <= fechaFin (ambos extremos inclusive).', example: true },
      plan: {
        type: 'object',
        properties: {
          id: int({ example: 1 }),
          nombre: str({ example: 'Básico' }),
          precioMensual: ref('Decimal'),
          maxUsuarios: { type: 'integer', nullable: true },
          maxReservasMes: { type: 'integer', nullable: true },
          maxPaquetes: { type: 'integer', nullable: true },
        },
        required: ['id', 'nombre', 'precioMensual', 'maxUsuarios', 'maxReservasMes', 'maxPaquetes'],
      },
      createdAt: str({ format: 'date-time' }),
    },
    required: ['id', 'agenciaId', 'estado', 'fechaInicio', 'fechaFin', 'vigente', 'plan', 'createdAt'],
  },
  Agencia: {
    type: 'object',
    properties: {
      id: int({ example: 1 }),
      nombre: str({ example: 'Andes Travel' }),
      ruc: str({ pattern: '^\\d{11}$', example: '20123456789' }),
      email: str({ format: 'email', example: 'contacto@andestravel.pe' }),
      telefono: { type: 'string', nullable: true, maxLength: 20, example: '+51 1 555 0100' },
      activa: { type: 'boolean', example: true },
      createdAt: str({ format: 'date-time' }),
      updatedAt: str({ format: 'date-time' }),
      suscripcionActual: {
        allOf: [ref('Suscripcion')],
        nullable: true,
        description: 'La suscripción ACTIVA (aunque esté vencida por fecha: vigente=false); si no hay ninguna, la más reciente; null si no tiene.',
      },
    },
    required: ['id', 'nombre', 'ruc', 'email', 'telefono', 'activa', 'createdAt', 'updatedAt', 'suscripcionActual'],
  },
  Consumo: {
    type: 'object',
    description: 'Uso de la agencia frente a los límites de su plan (RN-05). limite=null: ilimitado o sin suscripción vigente.',
    properties: {
      usuarios: { $ref: '#/components/schemas/ConsumoItem' },
      reservasMes: { $ref: '#/components/schemas/ConsumoItem' },
      paquetes: { $ref: '#/components/schemas/ConsumoItem' },
    },
    required: ['usuarios', 'reservasMes', 'paquetes'],
  },
  ConsumoItem: {
    type: 'object',
    properties: { usados: int({ minimum: 0, example: 3 }), limite: { type: 'integer', nullable: true, example: 5 } },
    required: ['usados', 'limite'],
  },
  Cliente: {
    type: 'object',
    properties: {
      id: int({ example: 10 }),
      agenciaId: int({ example: 1 }),
      tipoDocumento: str({ enum: TIPOS_DOCUMENTO, example: 'DNI' }),
      documento: str({ maxLength: 20, example: '45678912' }),
      nombres: str({ maxLength: 80, example: 'María' }),
      apellidos: str({ maxLength: 80, example: 'Quispe Rojas' }),
      email: { type: 'string', nullable: true, format: 'email', example: 'maria@correo.pe' },
      telefono: { type: 'string', nullable: true, maxLength: 20, example: '987654321' },
      activo: { type: 'boolean', example: true },
      createdAt: str({ format: 'date-time' }),
      updatedAt: str({ format: 'date-time' }),
    },
    required: ['id', 'agenciaId', 'tipoDocumento', 'documento', 'nombres', 'apellidos', 'email', 'telefono', 'activo', 'createdAt', 'updatedAt'],
  },
  Paquete: {
    type: 'object',
    properties: {
      id: int({ example: 4 }),
      agenciaId: int({ example: 1 }),
      nombre: str({ maxLength: 120, example: 'Machu Picchu Clásico' }),
      destino: str({ maxLength: 80, example: 'Cusco' }),
      descripcion: { type: 'string', nullable: true },
      tipo: str({ enum: ['NACIONAL', 'INTERNACIONAL'], example: 'NACIONAL' }),
      duracionDias: int({ minimum: 1, example: 4 }),
      precioPersona: ref('Decimal'),
      activo: { type: 'boolean', example: true },
      createdAt: str({ format: 'date-time' }),
      updatedAt: str({ format: 'date-time' }),
    },
    required: ['id', 'agenciaId', 'nombre', 'destino', 'descripcion', 'tipo', 'duracionDias', 'precioPersona', 'activo', 'createdAt', 'updatedAt'],
  },
  Salida: {
    type: 'object',
    properties: {
      id: int({ example: 12 }),
      agenciaId: int({ example: 1 }),
      paqueteId: int({ example: 4 }),
      fechaSalida: ref('Fecha'),
      fechaRegreso: ref('Fecha'),
      cupoTotal: int({ minimum: 1, example: 20 }),
      estado: str({ enum: ['ABIERTA', 'CERRADA'], example: 'ABIERTA' }),
      cupoOcupado: int({ minimum: 0, description: 'Pasajeros de reservas PENDIENTE y CONFIRMADA (RN-10).', example: 8 }),
      cupoDisponible: int({ example: 12 }),
      paquete: {
        type: 'object',
        description: 'Presente en las lecturas.',
        properties: {
          id: int({ example: 4 }),
          nombre: str({ example: 'Machu Picchu Clásico' }),
          destino: str({ example: 'Cusco' }),
          precioPersona: ref('Decimal'),
        },
      },
      createdAt: str({ format: 'date-time' }),
      updatedAt: str({ format: 'date-time' }),
    },
    required: ['id', 'agenciaId', 'paqueteId', 'fechaSalida', 'fechaRegreso', 'cupoTotal', 'estado', 'createdAt', 'updatedAt'],
  },
  Reserva: {
    type: 'object',
    description: 'Reserva en formato de lista.',
    properties: {
      id: int({ example: 30 }),
      codigo: str({ pattern: '^RES-\\d{4}-\\d{4}$', example: 'RES-2026-0001' }),
      estado: str({ enum: ESTADOS_RESERVA, example: 'PENDIENTE' }),
      total: ref('Decimal'),
      pagado: ref('Decimal'),
      saldo: ref('Decimal'),
      cantidadPasajeros: int({ minimum: 0, example: 2 }),
      cliente: {
        type: 'object',
        properties: { id: int(), nombres: str(), apellidos: str(), documento: str() },
        required: ['id', 'nombres', 'apellidos', 'documento'],
      },
      salida: {
        type: 'object',
        properties: {
          id: int(),
          fechaSalida: ref('Fecha'),
          paquete: { type: 'object', properties: { id: int(), nombre: str(), destino: str() }, required: ['id', 'nombre', 'destino'] },
        },
        required: ['id', 'fechaSalida', 'paquete'],
      },
      creadaPor: { type: 'object', properties: { id: int(), nombre: str() }, required: ['id', 'nombre'] },
      createdAt: str({ format: 'date-time' }),
    },
    required: ['id', 'codigo', 'estado', 'total', 'pagado', 'saldo', 'cantidadPasajeros', 'cliente', 'salida', 'creadaPor', 'createdAt'],
  },
  ReservaDetalle: {
    description: 'Reserva con precio, observaciones, adelanto mínimo, pasajeros y pagos.',
    allOf: [
      ref('Reserva'),
      {
        type: 'object',
        properties: {
          precioPersona: { ...ref('Decimal'), description: 'Precio por persona congelado al reservar (RN-11).' },
          observaciones: { type: 'string', nullable: true },
          adelantoMinimo: { ...ref('Decimal'), description: 'Adelanto mínimo para confirmar (RN-13).' },
          pasajeros: { type: 'array', items: ref('Pasajero') },
          pagos: { type: 'array', items: ref('Pago') },
        },
        required: ['precioPersona', 'observaciones', 'adelantoMinimo', 'pasajeros', 'pagos'],
      },
    ],
  },
  Pasajero: {
    type: 'object',
    properties: {
      id: int({ example: 55 }),
      tipoDocumento: str({ enum: TIPOS_DOCUMENTO, example: 'DNI' }),
      documento: str({ maxLength: 20, example: '45678912' }),
      nombres: str({ maxLength: 80, example: 'María' }),
      apellidos: str({ maxLength: 80, example: 'Quispe Rojas' }),
      fechaNacimiento: { allOf: [ref('Fecha')], nullable: true },
    },
    required: ['id', 'tipoDocumento', 'documento', 'nombres', 'apellidos', 'fechaNacimiento'],
  },
  Pago: {
    type: 'object',
    description: 'Los pagos no se editan ni se eliminan (RN-14).',
    properties: {
      id: int({ example: 90 }),
      agenciaId: int({ example: 1 }),
      reservaId: int({ example: 30 }),
      registradoPorId: int({ example: 3 }),
      monto: ref('Decimal'),
      metodo: str({ enum: ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'BILLETERA_DIGITAL'], example: 'TRANSFERENCIA' }),
      referencia: { type: 'string', nullable: true, maxLength: 80, example: 'OP-123456' },
      fechaPago: str({ format: 'date-time' }),
      createdAt: str({ format: 'date-time' }),
    },
    required: ['id', 'agenciaId', 'reservaId', 'registradoPorId', 'monto', 'metodo', 'referencia', 'fechaPago', 'createdAt'],
  },
  ResumenPagos: {
    type: 'object',
    description: 'Situación financiera de una reserva.',
    properties: { total: ref('Decimal'), pagado: ref('Decimal'), saldo: ref('Decimal') },
    required: ['total', 'pagado', 'saldo'],
  },
  PanelResumen: {
    type: 'object',
    description: 'Resumen de la agencia; el AGENTE solo ve sus propias reservas e ingresos (RN-18).',
    properties: {
      reservasPorEstado: {
        type: 'object',
        properties: Object.fromEntries(ESTADOS_RESERVA.map((e) => [e, int({ minimum: 0 })])),
        required: ESTADOS_RESERVA,
      },
      ingresosMes: ref('Decimal'),
      salidasProximas: {
        type: 'array',
        description: 'Salidas ABIERTAS de los próximos 30 días con cupo disponible <= 5 (máximo 10).',
        items: {
          type: 'object',
          properties: {
            id: int(),
            fechaSalida: ref('Fecha'),
            fechaRegreso: ref('Fecha'),
            cupoTotal: int(),
            cupoOcupado: int(),
            cupoDisponible: int(),
            paquete: {
              type: 'object',
              properties: { id: int(), nombre: str(), destino: str(), precioPersona: ref('Decimal') },
            },
          },
        },
      },
    },
    required: ['reservasPorEstado', 'ingresosMes', 'salidasProximas'],
  },
  PanelPlataforma: {
    type: 'object',
    description: 'Cifras de plataforma del SUPER_ADMIN (sin datos de clientes, reservas ni pagos, RN-01).',
    properties: {
      agencias: {
        type: 'object',
        properties: { total: int(), activas: int(), inactivas: int() },
        required: ['total', 'activas', 'inactivas'],
      },
      suscripciones: {
        type: 'object',
        properties: { vigentes: int(), activasVencidasPorFecha: int(), suspendidas: int(), vencidas: int() },
        required: ['vigentes', 'activasVencidasPorFecha', 'suspendidas', 'vencidas'],
      },
      planes: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: int(), nombre: str(), precioMensual: ref('Decimal'), agenciasVigentes: int() },
          required: ['id', 'nombre', 'precioMensual', 'agenciasVigentes'],
        },
      },
      usuariosActivos: int({ description: 'Sin contar SUPER_ADMIN.' }),
      ingresoMensualEstimado: { ...ref('Decimal'), description: 'Suma de precioMensual de las suscripciones vigentes.' },
    },
    required: ['agencias', 'suscripciones', 'planes', 'usuariosActivos', 'ingresoMensualEstimado'],
  },
};

const components = {
  securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
  parameters: {
    Id: { name: 'id', in: 'path', required: true, description: 'Identificador numérico del recurso', schema: { type: 'integer', minimum: 1 } },
    Page: { name: 'page', in: 'query', required: false, description: 'Número de página (desde 1)', schema: { type: 'integer', minimum: 1, default: 1 } },
    Limit: { name: 'limit', in: 'query', required: false, description: 'Elementos por página (1 a 100)', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
  },
  schemas,
  responses: {
    E400: respuestaComun('Solicitud inválida: `INVALID_ID` (id de ruta no numérico) o `INVALID_JSON` (cuerpo no es JSON).', 'INVALID_ID', 'El identificador no es válido'),
    E401: respuestaComun('No autenticado: `UNAUTHENTICATED` (token ausente, mal formado, vencido, de usuario inactivo o desactualizado) o `CREDENCIALES_INVALIDAS` (login).', 'UNAUTHENTICATED', 'No autenticado'),
    E403: respuestaComun('Sin permiso: `FORBIDDEN` (rol no permitido), `AGENCIA_INACTIVA` o `SUSCRIPCION_NO_VIGENTE` (escrituras, RN-04), `USUARIO_INACTIVO` (login).', 'FORBIDDEN', 'No tiene permisos para esta acción'),
    E404: respuestaComun('`NOT_FOUND`: el recurso no existe o pertenece a otra agencia.', 'NOT_FOUND', 'Recurso no encontrado'),
    E409: respuestaComun('Conflicto con una regla de negocio; el `code` identifica la regla (ver la descripción de la operación).', 'LIMITE_PLAN', 'Se alcanzó el límite del plan', { recurso: 'usuarios', limite: 5, usados: 5 }),
    E422: respuestaComun('`VALIDATION_ERROR`: datos inválidos (cuerpo, query o parámetros); `details` lista cada campo.', 'VALIDATION_ERROR', 'Datos inválidos', [{ campo: 'email', mensaje: 'Email inválido' }]),
    E429: respuestaComun('`DEMASIADAS_SOLICITUDES`: se superó el límite de intentos por IP.', 'DEMASIADAS_SOLICITUDES', 'Demasiadas solicitudes; intente más tarde'),
  },
};

module.exports = {
  components,
  ref,
  dataDe,
  listaDe,
  errores,
  publico,
  // Extras opcionales
  cuerpo,
  respuesta,
  respuestaError,
  sinContenido,
  query,
  refParametro,
  nullableRef,
};
