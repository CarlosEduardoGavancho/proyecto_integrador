// App real (src/app.js) con @prisma/client simulado: cadena de seguridad, 404, documentación y cabeceras de helmet.
jest.mock('@prisma/client', () => require('./mocks/prismaClient'));
const request = require('supertest');
const app = require('../../src/app');
const { prisma } = require('../../src/config/prisma');
const { firmarToken } = require('../../src/modules/auth/tokens');
const { matriz } = require('../helpers/matriz');
const { reiniciar } = require('./mocks/utilesPrisma');

const concreta = (ruta) => ruta.replace(/:\w+/g, '1');
const tokenAdmin = () => firmarToken({ id: 2, rol: 'ADMIN_AGENCIA', agenciaId: 3, tokenVersion: 0 }).token;

beforeEach(() => {
  reiniciar(prisma);
  prisma.usuario.findUnique.mockResolvedValue({
    id: 2, rol: 'ADMIN_AGENCIA', agenciaId: 3, activo: true, tokenVersion: 0, agencia: { id: 3, activa: true },
  });
  prisma.suscripcion.findFirst.mockResolvedValue({ id: 1, plan: { nombre: 'Básico', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 } });
  prisma.$queryRaw.mockResolvedValue([{ 1: 1 }]);
});

describe('sin token: toda ruta protegida responde 401 (no 404)', () => {
  it.each(matriz.map((f) => [`${f.metodo.toUpperCase()} ${f.ruta}`, f]))('%s', async (_n, fila) => {
    const res = await request(app)[fila.metodo](`/api/v1${concreta(fila.ruta)}`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it('las cabeceras X-Agencia-Id / X-Usuario-Id / X-Rol de la Fase 2 no dan acceso', async () => {
    const res = await request(app)
      .get('/api/v1/clientes')
      .set('X-Agencia-Id', '1')
      .set('X-Usuario-Id', '1')
      .set('X-Rol', 'ADMIN_AGENCIA');
    expect(res.status).toBe(401);
  });
});

describe('rutas públicas de auth', () => {
  it('POST /auth/login con {} -> 422 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({});
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('POST /auth/register-agencia con {} -> 422 VALIDATION_ERROR', async () => {
    const res = await request(app).post('/api/v1/auth/register-agencia').send({});
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('login con campos extra -> 422 (body estricto)', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'a@a.com', password: 'x', rol: 'SUPER_ADMIN' });
    expect(res.status).toBe(422);
  });

  it('JSON roto -> 400 INVALID_JSON', async () => {
    const res = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('rutas inexistentes', () => {
  it('bajo /api/v1 sin token -> 401', async () => {
    const res = await request(app).get('/api/v1/no-existe');
    expect(res.status).toBe(401);
  });

  it('bajo /api/v1 con token -> 404 NOT_FOUND', async () => {
    const res = await request(app).get('/api/v1/no-existe').set('Authorization', `Bearer ${tokenAdmin()}`);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('fuera de /api/v1 -> 404 NOT_FOUND', async () => {
    const res = await request(app).get('/otra-cosa');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('un método no registrado en una ruta existente con token -> 404 (no 405)', async () => {
    const res = await request(app).patch('/api/v1/clientes').set('Authorization', `Bearer ${tokenAdmin()}`).send({});
    expect(res.status).toBe(404);
  });
});

describe('sistema y documentación', () => {
  it('GET /health y /api/v1/health son públicos', async () => {
    for (const ruta of ['/health', '/api/v1/health']) {
      const res = await request(app).get(ruta);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: 'ok', db: 'ok' });
    }
  });

  it('GET /health informa db: "error" si la BD falla (sin caerse)', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('sin BD'));
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.data.db).toBe('error');
  });

  it("GET /api-docs.json -> 200 con openapi '3.0.3' y esquema bearerAuth", async () => {
    const res = await request(app).get('/api-docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
  });

  it('GET /api-docs/ -> 200 HTML (Swagger UI) sin token', async () => {
    const res = await request(app).get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toMatch(/swagger/i);
  });

  it('las respuestas incluyen cabeceras de helmet y no x-powered-by', async () => {
    for (const ruta of ['/health', '/api/v1/clientes', '/api-docs.json', '/otra-cosa']) {
      const res = await request(app).get(ruta);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['x-powered-by']).toBeUndefined();
    }
  });

  it('las rutas de la API llevan la CSP por defecto de helmet; /api-docs va sin CSP (rompería Swagger UI)', async () => {
    const api = await request(app).get('/api/v1/clientes');
    expect(api.headers['content-security-policy']).toBeDefined();
    const docs = await request(app).get('/api-docs.json');
    expect(docs.headers['content-security-policy']).toBeUndefined();
  });

  it('el cuerpo de más de 100kb -> 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await request(app).post('/api/v1/auth/login').send({ email: 'a@a.com', password: 'x'.repeat(150 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('cadena completa con token', () => {
  it('un token válido de ADMIN_AGENCIA llega al controlador (GET /usuarios con servicio simulado)', async () => {
    prisma.usuario.findMany.mockResolvedValue([]);
    prisma.usuario.count.mockResolvedValue(0);
    const res = await request(app).get('/api/v1/usuarios').set('Authorization', `Bearer ${tokenAdmin()}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } });
  });

  it('id de ruta inválido -> 400 INVALID_ID', async () => {
    const res = await request(app).get('/api/v1/usuarios/abc').set('Authorization', `Bearer ${tokenAdmin()}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });

  it('el JWT de un usuario desactivado deja de valer en la petición siguiente (D3)', async () => {
    const token = tokenAdmin();
    expect((await request(app).get('/api/v1/usuarios').set('Authorization', `Bearer ${token}`)).status).not.toBe(401);
    prisma.usuario.findUnique.mockResolvedValue({
      id: 2, rol: 'ADMIN_AGENCIA', agenciaId: 3, activo: false, tokenVersion: 0, agencia: { id: 3, activa: true },
    });
    expect((await request(app).get('/api/v1/usuarios').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });
});
