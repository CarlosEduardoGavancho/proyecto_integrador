// Pruebas de integración del sistema: /health público, contexto de desarrollo (devContext),
// manejo de errores globales (JSON roto, ruta inexistente, ids y query inválidos) y cabeceras.
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');

const BASE = '/api/v1';
let esc;

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /health', () => {
  it.each(['/health', `${BASE}/health`])('%s es público y responde ok con la BD', async (ruta) => {
    const res = await api.get(ruta);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.db).toBe('ok');
    expect(Number.isNaN(Date.parse(res.body.data.timestamp))).toBe(false);
  });

  it('no expone la cabecera x-powered-by', async () => {
    const res = await api.get('/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('contexto de desarrollo (devContext)', () => {
  it('sin cabeceras responde 401 UNAUTHENTICATED', async () => {
    const res = await api.get(`${BASE}/clientes`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('con cabeceras válidas de admin responde 200', async () => {
    const res = await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(200);
  });

  it('con cabeceras válidas de agente responde 200', async () => {
    const res = await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.agente));
    expect(res.status).toBe(200);
  });

  it.each([
    ['falta X-Agencia-Id', (h) => { delete h['X-Agencia-Id']; }],
    ['falta X-Usuario-Id', (h) => { delete h['X-Usuario-Id']; }],
    ['falta X-Rol', (h) => { delete h['X-Rol']; }],
    ['X-Agencia-Id no numérico', (h) => { h['X-Agencia-Id'] = 'abc'; }],
    ['X-Usuario-Id negativo', (h) => { h['X-Usuario-Id'] = '-1'; }],
    ['X-Rol desconocido', (h) => { h['X-Rol'] = 'ROOT'; }],
  ])('cabeceras inválidas (%s) responde 401', async (_nombre, mutar) => {
    const h = headersDe(esc.agA.admin);
    mutar(h);
    const res = await api.get(`${BASE}/clientes`).set(h);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('usuario inexistente responde 401', async () => {
    const h = { ...headersDe(esc.agA.admin), 'X-Usuario-Id': '99999' };
    const res = await api.get(`${BASE}/clientes`).set(h);
    expect(res.status).toBe(401);
  });

  it('agencia que no corresponde al usuario responde 401', async () => {
    const h = { ...headersDe(esc.agA.admin), 'X-Agencia-Id': String(esc.agB.agencia.id) };
    const res = await api.get(`${BASE}/clientes`).set(h);
    expect(res.status).toBe(401);
  });

  it('rol que no corresponde al usuario responde 401', async () => {
    const h = { ...headersDe(esc.agA.agente), 'X-Rol': 'ADMIN_AGENCIA' };
    const res = await api.get(`${BASE}/clientes`).set(h);
    expect(res.status).toBe(401);
  });

  it('usuario inactivo responde 401', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.agente.id }, data: { activo: false } });
    const res = await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.agente));
    expect(res.status).toBe(401);
  });

  describe('SUPER_ADMIN no accede a datos de agencias (RN-01: 403 FORBIDDEN)', () => {
    let superAdmin;
    beforeEach(async () => {
      superAdmin = await prisma.usuario.create({
        data: { agenciaId: null, nombre: 'Super', email: 'super@test.local', passwordHash: 'x', rol: 'SUPER_ADMIN' },
      });
    });

    it('con X-Agencia-Id de una agencia responde 403', async () => {
      const res = await api
        .get(`${BASE}/clientes`)
        .set({ 'X-Agencia-Id': String(esc.agA.agencia.id), 'X-Usuario-Id': String(superAdmin.id), 'X-Rol': 'SUPER_ADMIN' });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    });

    it('sin X-Agencia-Id (no tiene agencia) también responde 403', async () => {
      const res = await api
        .get(`${BASE}/reservas`)
        .set({ 'X-Usuario-Id': String(superAdmin.id), 'X-Rol': 'SUPER_ADMIN' });
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('si X-Rol no coincide con su rol responde 401', async () => {
      const res = await api
        .get(`${BASE}/clientes`)
        .set({ 'X-Agencia-Id': String(esc.agA.agencia.id), 'X-Usuario-Id': String(superAdmin.id), 'X-Rol': 'ADMIN_AGENCIA' });
      expect(res.status).toBe(401);
    });

    it('un usuario de agencia que se presenta como SUPER_ADMIN responde 401', async () => {
      const res = await api
        .get(`${BASE}/clientes`)
        .set({ 'X-Usuario-Id': String(esc.agA.admin.id), 'X-Rol': 'SUPER_ADMIN' });
      expect(res.status).toBe(401);
    });
  });

  it('/health sigue público aunque haya contexto inválido', async () => {
    const res = await api.get('/health').set({ 'X-Rol': 'ROOT' });
    expect(res.status).toBe(200);
  });
});

describe('manejo de errores', () => {
  it('ruta inexistente con cabeceras válidas responde 404 NOT_FOUND', async () => {
    const res = await api.get(`${BASE}/no-existe`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.message).toBe('Ruta no encontrada');
  });

  it('ruta inexistente sin cabeceras responde 401', async () => {
    const res = await api.get(`${BASE}/no-existe`);
    expect(res.status).toBe(401);
  });

  it('JSON roto responde 400 INVALID_JSON', async () => {
    const res = await api
      .post(`${BASE}/clientes`)
      .set(headersDe(esc.agA.admin))
      .set('Content-Type', 'application/json')
      .send('{"documento": ');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it.each(['abc', '0', '-3', '1.5'])('id de ruta inválido (%s) responde 400 INVALID_ID', async (id) => {
    const res = await api.get(`${BASE}/clientes/${id}`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });

  it('body inválido responde 422 VALIDATION_ERROR con details [{campo, mensaje}]', async () => {
    const res = await api.post(`${BASE}/clientes`).set(headersDe(esc.agA.admin)).send({ documento: '123' });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.error.details.length).toBeGreaterThan(0);
    for (const d of res.body.error.details) {
      expect(d).toEqual(expect.objectContaining({ campo: expect.any(String), mensaje: expect.any(String) }));
    }
    const campos = res.body.error.details.map((d) => d.campo);
    expect(campos).toEqual(expect.arrayContaining(['nombres', 'apellidos']));
  });

  it.each([
    ['page=0', 'page=0'],
    ['limit=101', 'limit=101'],
    ['page no numérico', 'page=abc'],
    ['parámetro desconocido', 'foo=1'],
    ['activo no booleano', 'activo=talvez'],
  ])('query inválida (%s) responde 422', async (_n, qs) => {
    const res = await api.get(`${BASE}/clientes?${qs}`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('el formato de error no incluye la traza', async () => {
    const res = await api.get(`${BASE}/clientes/abc`).set(headersDe(esc.agA.admin));
    expect(Object.keys(res.body)).toEqual(['error']);
    expect(res.body.error.stack).toBeUndefined();
  });
});
