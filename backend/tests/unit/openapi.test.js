// Pruebas unitarias de la especificación OpenAPI (sección 6 del plan de la Fase 3). Sin servidor ni BD.
const SwaggerParser = require('@apidevtools/swagger-parser');
const spec = require('../../src/docs/openapi');
const matriz = require('../helpers/matriz');

const METODOS = ['get', 'put', 'post', 'delete', 'patch'];
const ROLES = ['SUPER_ADMIN', 'ADMIN_AGENCIA', 'AGENTE'];
const PUBLICAS = [
  { metodo: 'post', ruta: '/auth/login' },
  { metodo: 'post', ruta: '/auth/register-agencia' },
  { metodo: 'get', ruta: '/health' },
];

const aRutaOpenApi = (ruta) => ruta.replace(/:([A-Za-z]+)/g, '{$1}');
const clave = (metodo, ruta) => `${metodo.toUpperCase()} ${ruta}`;

const operaciones = [];
for (const [ruta, item] of Object.entries(spec.paths)) {
  for (const metodo of METODOS) {
    if (item[metodo]) operaciones.push({ metodo, ruta, op: item[metodo], item });
  }
}
const esPublica = (metodo, ruta) => PUBLICAS.some((p) => p.metodo === metodo && p.ruta === ruta);
const noPublicas = operaciones.filter((o) => !esPublica(o.metodo, o.ruta));
const seguridadEfectiva = (o) => o.op.security || spec.security || [];
const parametrosDe = (o) => [...(o.item.parameters || []), ...(o.op.parameters || [])];
const tieneQuery = (o) => parametrosDe(o).some((p) => (p.$ref ? /Page|Limit/.test(p.$ref) : p.in === 'query'));

// Las rutas /auth/me y /auth/password no exigen un rol específico: no tienen un 403 propio (la cadena solo da 401).
const SIN_403 = new Set(['/auth/me', '/auth/password']);

describe('OpenAPI: validez', () => {
  it('es OpenAPI 3.0.3 y SwaggerParser.validate lo acepta (referencias incluidas)', async () => {
    expect(spec.openapi).toBe('3.0.3');
    const validado = await SwaggerParser.validate(structuredClone(spec));
    expect(validado.paths).toBeDefined();
  });

  it('declara el esquema bearerAuth (http bearer JWT) y seguridad global', () => {
    expect(spec.components.securitySchemes.bearerAuth).toEqual({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
    expect(spec.security).toEqual([{ bearerAuth: [] }]);
    expect(spec.servers).toEqual([{ url: '/api/v1' }]);
  });

  it('incluye los componentes fijados por el contrato', () => {
    const { schemas, parameters, responses } = spec.components;
    for (const n of [
      'Error', 'ErrorDetalle', 'Meta', 'Decimal', 'Fecha', 'Sesion', 'UsuarioPublico', 'Plan', 'Agencia', 'Suscripcion', 'Consumo',
      'Cliente', 'Paquete', 'Salida', 'Reserva', 'ReservaDetalle', 'Pasajero', 'Pago', 'ResumenPagos', 'PanelResumen', 'PanelPlataforma',
    ]) {
      expect(schemas[n]).toBeDefined();
    }
    for (const n of ['Id', 'Page', 'Limit']) expect(parameters[n]).toBeDefined();
    for (const c of [400, 401, 403, 404, 409, 422, 429]) {
      const r = responses[`E${c}`];
      expect(r.content['application/json'].schema).toEqual({ $ref: '#/components/schemas/Error' });
      expect(r.content['application/json'].example.error.code).toEqual(expect.any(String));
    }
  });

  it('las etiquetas usadas están declaradas', () => {
    const declaradas = new Set(spec.tags.map((t) => t.name));
    for (const o of operaciones) {
      expect(o.op.tags && o.op.tags.length).toBeGreaterThan(0);
      for (const t of o.op.tags) expect(declaradas.has(t)).toBe(true);
    }
  });
});

describe('OpenAPI: cobertura de la matriz', () => {
  it('el conjunto método + ruta es exactamente la matriz más las rutas públicas', () => {
    const esperado = [
      ...matriz.map((f) => clave(f.metodo, aRutaOpenApi(f.ruta))),
      ...PUBLICAS.map((p) => clave(p.metodo, p.ruta)),
    ].sort();
    const real = operaciones.map((o) => clave(o.metodo, o.ruta)).sort();
    expect(real).toEqual(esperado);
  });

  it.each(matriz.map((f) => [clave(f.metodo, f.ruta), f]))('%s está documentada con bearerAuth y roles en la descripción', (_n, fila) => {
    const ruta = aRutaOpenApi(fila.ruta);
    const o = operaciones.find((x) => x.metodo === fila.metodo && x.ruta === ruta);
    expect(o).toBeDefined();
    expect(seguridadEfectiva(o)).toContainEqual({ bearerAuth: [] });
    for (const rol of fila.roles) expect(o.op.description).toContain(rol);
  });

  it.each(PUBLICAS.map((p) => [clave(p.metodo, p.ruta), p]))('%s es pública (security vacío)', (_n, p) => {
    const o = operaciones.find((x) => x.metodo === p.metodo && x.ruta === p.ruta);
    expect(o).toBeDefined();
    expect(o.op.security).toEqual([]);
  });
});

describe('OpenAPI: calidad de las operaciones', () => {
  it('toda operación tiene summary, description, respuesta de éxito y operationId único', () => {
    const ids = new Set();
    for (const o of operaciones) {
      expect(typeof o.op.summary).toBe('string');
      expect(o.op.summary.length).toBeGreaterThan(0);
      expect(typeof o.op.description).toBe('string');
      expect(Object.keys(o.op.responses).some((c) => /^2\d\d$/.test(c))).toBe(true);
      if (o.op.operationId) {
        expect(ids.has(o.op.operationId)).toBe(false);
        ids.add(o.op.operationId);
      }
    }
  });

  it('toda operación protegida documenta 401 y (salvo /auth/me y /auth/password) 403', () => {
    for (const o of noPublicas) {
      expect(o.op.responses['401']).toBeDefined();
      if (!SIN_403.has(o.ruta)) expect(o.op.responses['403']).toBeDefined();
    }
  });

  it('toda operación con {id} documenta 400 y 404', () => {
    for (const o of operaciones.filter((x) => x.ruta.includes('{'))) {
      expect(o.op.responses['400']).toBeDefined();
      expect(o.op.responses['404']).toBeDefined();
    }
  });

  it('toda operación con body o query documenta 422', () => {
    for (const o of operaciones) {
      if (o.op.requestBody || tieneQuery(o)) expect(o.op.responses['422']).toBeDefined();
    }
  });

  it('login, registro y las escrituras de agencia documentan sus conflictos', () => {
    expect(spec.paths['/auth/login'].post.responses['429']).toBeDefined();
    expect(spec.paths['/auth/register-agencia'].post.responses['409']).toBeDefined();
    expect(spec.paths['/usuarios'].post.responses['409']).toBeDefined();
    expect(spec.paths['/usuarios/{id}'].put.responses['409']).toBeDefined();
    expect(spec.paths['/planes'].post.responses['409']).toBeDefined();
    expect(spec.paths['/suscripciones/{id}'].patch.responses['409']).toBeDefined();
  });

  it('los códigos de error de la Fase 3 están descritos en las operaciones que los producen', () => {
    const descripcion = (metodo, ruta) => {
      const o = operaciones.find((x) => x.metodo === metodo && x.ruta === ruta);
      return `${o.op.description} ${JSON.stringify(o.op.responses)}`;
    };
    const esperados = [
      ['post', '/auth/login', ['CREDENCIALES_INVALIDAS', 'USUARIO_INACTIVO', 'DEMASIADAS_SOLICITUDES']],
      ['post', '/auth/register-agencia', ['RUC_DUPLICADO', 'EMAIL_DUPLICADO', 'PLAN_NO_DISPONIBLE']],
      ['post', '/usuarios', ['LIMITE_PLAN', 'EMAIL_DUPLICADO']],
      ['put', '/usuarios/{id}', ['AUTOGESTION_NO_PERMITIDA', 'ULTIMO_ADMIN', 'LIMITE_PLAN', 'EMAIL_DUPLICADO']],
      ['post', '/planes', ['PLAN_DUPLICADO']],
      ['put', '/planes/{id}', ['PLAN_DUPLICADO']],
      ['delete', '/planes/{id}', ['PLAN_EN_USO']],
      ['post', '/agencias', ['PLAN_INACTIVO', 'RUC_DUPLICADO', 'EMAIL_DUPLICADO']],
      ['post', '/agencias/{id}/suscripciones', ['PLAN_INACTIVO']],
      ['patch', '/suscripciones/{id}', ['TRANSICION_INVALIDA', 'SUSCRIPCION_ACTIVA_EXISTENTE', 'SUSCRIPCION_EXPIRADA']],
    ];
    for (const [metodo, ruta, codigos] of esperados) {
      const texto = descripcion(metodo, ruta);
      for (const c of codigos) expect(texto).toContain(c);
    }
  });

  it('los cuerpos con esquema de objeto en línea son estrictos (additionalProperties: false)', () => {
    for (const o of operaciones) {
      const schema = o.op.requestBody && o.op.requestBody.content['application/json'].schema;
      if (schema && schema.type === 'object') expect(schema.additionalProperties).toBe(false);
    }
  });
});

describe('OpenAPI: ensamblador', () => {
  afterEach(() => {
    jest.dontMock('../../src/docs/paths/auth');
    jest.resetModules();
  });

  it('lanza un error si dos archivos definen la misma ruta', () => {
    jest.resetModules();
    jest.doMock('../../src/docs/paths/auth', () => ({ '/health': { get: {} } }));
    expect(() => require('../../src/docs/openapi')).toThrow(/definida en más de un archivo/);
  });
});
