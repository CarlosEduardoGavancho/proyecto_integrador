// Pruebas de integración del sistema: /health y /api-docs públicos, cabeceras de seguridad (helmet),
// autenticación por JWT (RNF-02, D2, D3: tokens ausentes, mal formados, firmados con otra clave, vencidos,
// alterados o desactualizados respecto de la BD), SUPER_ADMIN sin acceso a datos de agencias (RN-01, 403),
// que las cabeceras X-* se ignoran por completo y el manejo de errores globales (JSON roto, ruta inexistente,
// ids y query inválidos).
const jwt = require('jsonwebtoken');
const { api, headersDe, tokenDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const env = require('../../src/config/env');
const { EMISOR, AUDIENCIA } = require('../../src/modules/auth/tokens');

const BASE = '/api/v1';
let esc;

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ---------------------------------------------------------------------------------------------
// Utilidades para fabricar tokens (válidos o defectuosos). `u` es una fila de Usuario de la BD.
// ---------------------------------------------------------------------------------------------
const ahora = () => Math.floor(Date.now() / 1000);
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
const base64url = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
const SECRETO_AJENO = 'otra-clave-'.padEnd(64, 'x');

// Firma con los mismos claims que firmarToken; `reclamos` y `opciones` permiten romper una pieza.
// En `opciones`, un valor null elimina esa opción (p. ej. expiresIn: null => token sin exp).
const firmar = (u, { reclamos = {}, secreto = env.JWT_SECRET, opciones = {} } = {}) => {
  const payload = { rol: u.rol, agenciaId: u.agenciaId ?? null, tv: u.tokenVersion ?? 0, ...reclamos };
  const opts = {
    algorithm: 'HS256',
    expiresIn: '1h',
    issuer: EMISOR,
    audience: AUDIENCIA,
    subject: String(u.id),
    ...opciones,
  };
  for (const k of Object.keys(opts)) if (opts[k] === null) delete opts[k];
  return jwt.sign(payload, secreto, opts);
};

// Reemplaza el payload de un token por otro dejando la firma original (token alterado).
const conPayload = (token, cambios) => {
  const [h, p, s] = token.split('.');
  const payload = { ...JSON.parse(Buffer.from(p, 'base64url').toString('utf8')), ...cambios };
  return `${h}.${base64url(payload)}.${s}`;
};

// Cambia el primer carácter de la firma (el último puede no alterar los bytes decodificados).
const conFirmaAlterada = (token) => {
  const [h, p, s] = token.split('.');
  return `${h}.${p}.${s[0] === 'A' ? 'B' : 'A'}${s.slice(1)}`;
};

const esperar401 = (res) => {
  expect(res.status).toBe(401);
  expect(res.body.error.code).toBe('UNAUTHENTICATED');
  expect(res.body.data).toBeUndefined();
};

// ---------------------------------------------------------------------------------------------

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

  it('/health sigue público aunque lleve cabeceras X-* o un token basura', async () => {
    const res = await api.get('/health').set({ 'X-Rol': 'ROOT', Authorization: 'Bearer basura' });
    expect(res.status).toBe(200);
  });
});

describe('GET /api-docs y /api-docs.json (públicos)', () => {
  it('/api-docs.json responde la especificación OpenAPI 3.0.3 sin token', async () => {
    const res = await api.get('/api-docs.json');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.components.securitySchemes.bearerAuth).toEqual(
      expect.objectContaining({ type: 'http', scheme: 'bearer' }),
    );
    expect(Object.keys(res.body.paths).length).toBeGreaterThan(0);
  });

  it('/api-docs/ sirve la interfaz Swagger UI (HTML) sin token', async () => {
    const res = await api.get('/api-docs/');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toMatch(/swagger/i);
  });

  it('la documentación no se ve afectada por un token inválido o cabeceras X-*', async () => {
    const res = await api.get('/api-docs.json').set({ Authorization: 'Bearer basura', 'X-Rol': 'ROOT' });
    expect(res.status).toBe(200);
  });
});

describe('cabeceras de seguridad (helmet)', () => {
  it('la API envía las cabeceras de helmet, incluida la CSP, y oculta x-powered-by', async () => {
    const res = await api.get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('también las respuestas de error (401) llevan x-content-type-options', async () => {
    const res = await api.get(`${BASE}/clientes`);
    expect(res.status).toBe(401);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  it.each(['/api-docs.json', '/api-docs/'])(
    '%s lleva helmet pero sin CSP (la CSP por defecto rompería Swagger UI)',
    async (ruta) => {
      const res = await api.get(ruta);
      expect(res.status).toBe(200);
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['content-security-policy']).toBeUndefined();
      expect(res.headers['x-powered-by']).toBeUndefined();
    },
  );
});

describe('autenticación: token ausente o mal formado', () => {
  it('sin Authorization responde 401 UNAUTHENTICATED', async () => {
    esperar401(await api.get(`${BASE}/clientes`));
  });

  it('con un token válido de admin responde 200', async () => {
    const res = await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(200);
  });

  it('con un token válido de agente responde 200', async () => {
    const res = await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.agente));
    expect(res.status).toBe(200);
  });

  it.each([
    ['Bearer basura', 'Bearer basura'],
    ['Bearer sin token', 'Bearer'],
    ['Bearer con espacio y sin token', 'Bearer '],
    ['esquema Basic', 'Basic dXNlcjpwYXNz'],
    ['sin esquema', 'abc.def.ghi'],
    ['esquema en minúsculas', 'bearer abc.def.ghi'],
    ['dos tokens', 'Bearer abc.def.ghi abc.def.ghi'],
    ['token con solo dos segmentos', 'Bearer abc.def'],
    ['token con caracteres no permitidos', 'Bearer abc.d$f.ghi'],
  ])('Authorization mal formado (%s) responde 401', async (_nombre, valor) => {
    esperar401(await api.get(`${BASE}/clientes`).set('Authorization', valor));
  });

  it('un JWT válido enviado por query o por cookie no se acepta', async () => {
    const token = tokenDe(esc.agA.admin);
    esperar401(await api.get(`${BASE}/clientes?token=${token}`));
    esperar401(await api.get(`${BASE}/clientes?access_token=${token}`));
    esperar401(await api.get(`${BASE}/clientes`).set('Cookie', `token=${token}; jwt=${token}`));
  });

  it('el 401 usa el formato estándar y no incluye traza', async () => {
    const res = await api.get(`${BASE}/clientes`);
    expect(Object.keys(res.body)).toEqual(['error']);
    expect(res.body.error.message).toEqual(expect.any(String));
    expect(res.body.error.stack).toBeUndefined();
  });
});

describe('autenticación: tokens inválidos, vencidos o alterados', () => {
  it.each([
    ['firmado con otra clave', (e) => firmar(e.agA.admin, { secreto: SECRETO_AJENO })],
    ['vencido', (e) => firmar(e.agA.admin, {
      reclamos: { iat: ahora() - 3600, exp: ahora() - 60 },
      opciones: { expiresIn: null },
    })],
    ['sin vencimiento (sin exp)', (e) => firmar(e.agA.admin, { opciones: { expiresIn: null } })],
    ['algoritmo HS512 con la misma clave', (e) => firmar(e.agA.admin, { opciones: { algorithm: 'HS512' } })],
    ['emisor distinto', (e) => firmar(e.agA.admin, { opciones: { issuer: 'otro-emisor' } })],
    ['sin emisor', (e) => firmar(e.agA.admin, { opciones: { issuer: null } })],
    ['audiencia distinta', (e) => firmar(e.agA.admin, { opciones: { audience: 'otra-aplicacion' } })],
    ['sin audiencia', (e) => firmar(e.agA.admin, { opciones: { audience: null } })],
    ['sub no numérico', (e) => firmar(e.agA.admin, { opciones: { subject: 'abc' } })],
    ['sub negativo', (e) => firmar(e.agA.admin, { opciones: { subject: '-1' } })],
    ['sin sub', (e) => firmar(e.agA.admin, { opciones: { subject: null } })],
    ['rol desconocido', (e) => firmar(e.agA.admin, { reclamos: { rol: 'ROOT' } })],
    ['agenciaId null con rol AGENTE', (e) => firmar(e.agA.agente, { reclamos: { agenciaId: null } })],
    ['agenciaId de texto', (e) => firmar(e.agA.admin, { reclamos: { agenciaId: String(e.agA.agencia.id) } })],
    ['SUPER_ADMIN con agenciaId', (e) => firmar(e.superAdmin, { reclamos: { agenciaId: e.agA.agencia.id } })],
    ['tv negativo', (e) => firmar(e.agA.admin, { reclamos: { tv: -1 } })],
    ['sin tv', (e) => firmar(e.agA.admin, { reclamos: { tv: undefined } })],
  ])('token %s responde 401', async (_nombre, fabricar) => {
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(fabricar(esc))));
  });

  it('un token vencido es rechazado con el mensaje de expiración', async () => {
    const token = firmar(esc.agA.admin, {
      reclamos: { iat: ahora() - 3600, exp: ahora() - 60 },
      opciones: { expiresIn: null },
    });
    const res = await api.get(`${BASE}/clientes`).set(bearer(token));
    esperar401(res);
    expect(res.body.error.message).toMatch(/expir/i);
  });

  it('alg none (token armado a mano) responde 401', async () => {
    const cabecera = base64url({ alg: 'none', typ: 'JWT' });
    const payload = base64url({
      sub: String(esc.agA.admin.id), rol: 'ADMIN_AGENCIA', agenciaId: esc.agA.agencia.id, tv: 0,
      iss: EMISOR, aud: AUDIENCIA, iat: ahora(), exp: ahora() + 3600,
    });
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(`${cabecera}.${payload}.`)));
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(`${cabecera}.${payload}.firma`)));
  });

  it('payload alterado conservando la firma (cambiar rol o agencia) responde 401', async () => {
    const token = tokenDe(esc.agA.agente);
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(conPayload(token, { rol: 'ADMIN_AGENCIA' }))));
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(conPayload(token, { agenciaId: esc.agB.agencia.id }))));
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(conPayload(token, { sub: String(esc.agB.admin.id) }))));
  });

  it('un agente no puede ascender a SUPER_ADMIN alterando el token', async () => {
    const token = conPayload(tokenDe(esc.agA.agente), { rol: 'SUPER_ADMIN', agenciaId: null });
    esperar401(await api.get(`${BASE}/agencias`).set(bearer(token)));
  });

  it('firma alterada responde 401', async () => {
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(conFirmaAlterada(tokenDe(esc.agA.admin)))));
  });

  it('token alterado en una ruta de plataforma y en una de escritura también responde 401', async () => {
    const malo = conFirmaAlterada(tokenDe(esc.superAdmin));
    esperar401(await api.get(`${BASE}/planes`).set(bearer(malo)));
    esperar401(await api.post(`${BASE}/clientes`).set(bearer(malo)).send({ documento: '99999999', nombres: 'X', apellidos: 'Y' }));
    expect(await prisma.cliente.count({ where: { documento: '99999999' } })).toBe(0);
  });
});

describe('autenticación: el token se contrasta con la BD en cada petición (D3)', () => {
  const pedir = (usuario) => api.get(`${BASE}/clientes`).set(headersDe(usuario));

  it('usuario eliminado responde 401', async () => {
    const token = tokenDe(esc.agA.agente2);
    await prisma.usuario.delete({ where: { id: esc.agA.agente2.id } });
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(token)));
  });

  it('usuario inactivo responde 401 aunque el token no haya vencido', async () => {
    expect((await pedir(esc.agA.agente)).status).toBe(200);
    await prisma.usuario.update({ where: { id: esc.agA.agente.id }, data: { activo: false } });
    esperar401(await pedir(esc.agA.agente));
  });

  it('tokenVersion de la BD mayor que el del token responde 401', async () => {
    const token = tokenDe(esc.agA.admin); // tv = 0
    await prisma.usuario.update({ where: { id: esc.agA.admin.id }, data: { tokenVersion: { increment: 1 } } });
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(token)));
  });

  it('tokenVersion del token mayor que el de la BD responde 401', async () => {
    esperar401(await pedir({ ...esc.agA.admin, tokenVersion: 1 }));
  });

  it('rol cambiado en BD (AGENTE -> ADMIN_AGENCIA) invalida el token anterior', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.agente.id }, data: { rol: 'ADMIN_AGENCIA' } });
    esperar401(await pedir(esc.agA.agente));
  });

  it('rol cambiado en BD (ADMIN_AGENCIA -> AGENTE) invalida el token anterior', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.admin.id }, data: { rol: 'AGENTE' } });
    esperar401(await pedir(esc.agA.admin));
  });

  it('usuario movido de agencia en BD invalida el token anterior', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.agente.id }, data: { agenciaId: esc.agB.agencia.id } });
    esperar401(await pedir(esc.agA.agente));
  });

  it('un token válido de B no sirve para suplantar a un usuario de A', async () => {
    const token = firmar(esc.agB.admin, { opciones: { subject: String(esc.agA.admin.id) } });
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(token)));
  });

  it('desactivar la agencia no invalida el token (queda en solo lectura, RN-04)', async () => {
    await prisma.agencia.update({ where: { id: esc.agA.agencia.id }, data: { activa: false } });
    expect((await pedir(esc.agA.admin)).status).toBe(200);
  });
});

describe('cabeceras X-* (el modo de desarrollo ya no existe)', () => {
  const CABECERAS = (usuario) => ({
    'X-Agencia-Id': String(usuario.agenciaId ?? esc.agA.agencia.id),
    'X-Usuario-Id': String(usuario.id),
    'X-Rol': usuario.rol,
  });

  it('con cabeceras X-* válidas y sin token responde 401', async () => {
    esperar401(await api.get(`${BASE}/clientes`).set(CABECERAS(esc.agA.admin)));
    esperar401(await api.get(`${BASE}/reservas`).set(CABECERAS(esc.agA.agente)));
    esperar401(await api.get(`${BASE}/agencias`).set(CABECERAS(esc.superAdmin)));
  });

  it('con un token válido, las cabeceras X-* se ignoran (no se puede cambiar de agencia)', async () => {
    const res = await api
      .get(`${BASE}/clientes`)
      .set({ ...headersDe(esc.agA.agente), 'X-Agencia-Id': String(esc.agB.agencia.id), 'X-Usuario-Id': String(esc.agB.admin.id) });
    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => c.id)).toEqual([esc.agA.cliente.id]);
  });

  it('con un token de agente, X-Rol: ADMIN_AGENCIA no otorga permisos de admin', async () => {
    const res = await api
      .delete(`${BASE}/clientes/${esc.agA.cliente.id}`)
      .set({ ...headersDe(esc.agA.agente), 'X-Rol': 'ADMIN_AGENCIA' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(await prisma.cliente.count({ where: { id: esc.agA.cliente.id } })).toBe(1);
  });

  it('con un token de agencia, X-Rol: SUPER_ADMIN no abre la plataforma', async () => {
    const res = await api.get(`${BASE}/agencias`).set({ ...headersDe(esc.agA.admin), 'X-Rol': 'SUPER_ADMIN' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});

describe('SUPER_ADMIN no accede a datos de agencias (RN-01: 403 FORBIDDEN)', () => {
  it.each(['/clientes', '/reservas', '/paquetes', '/salidas', '/panel/resumen', '/usuarios', '/mi-agencia'])(
    'GET %s responde 403 sin data',
    async (ruta) => {
      const res = await api.get(`${BASE}${ruta}`).set(headersDe(esc.superAdmin));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    },
  );

  it('POST /clientes y POST /reservas responden 403 y no crean nada', async () => {
    const h = headersDe(esc.superAdmin);
    const c = await api.post(`${BASE}/clientes`).set(h).send({ documento: '88888888', nombres: 'X', apellidos: 'Y' });
    expect(c.status).toBe(403);
    const r = await api.post(`${BASE}/reservas`).set(h).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '77777777', nombres: 'P', apellidos: 'Q' }],
    });
    expect(r.status).toBe(403);
    expect(await prisma.cliente.count({ where: { documento: '88888888' } })).toBe(0);
    expect(await prisma.reserva.count()).toBe(0);
  });

  it('con X-Agencia-Id de una agencia sigue siendo 403', async () => {
    const res = await api
      .get(`${BASE}/clientes`)
      .set({ ...headersDe(esc.superAdmin), 'X-Agencia-Id': String(esc.agA.agencia.id) });
    expect(res.status).toBe(403);
    expect(res.body.data).toBeUndefined();
  });

  it('un token de SUPER_ADMIN que declara una agencia se rechaza con 401', async () => {
    const token = firmar(esc.superAdmin, { reclamos: { agenciaId: esc.agA.agencia.id } });
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(token)));
  });

  it('un usuario de agencia que se presenta como SUPER_ADMIN en el token responde 401', async () => {
    const token = firmar(esc.agA.admin, { reclamos: { rol: 'SUPER_ADMIN', agenciaId: null } });
    esperar401(await api.get(`${BASE}/clientes`).set(bearer(token)));
  });

  it('el SUPER_ADMIN sí accede a sus rutas de plataforma', async () => {
    const res = await api.get(`${BASE}/planes`).set(headersDe(esc.superAdmin));
    expect(res.status).toBe(200);
  });
});

describe('manejo de errores', () => {
  it.each([
    ['admin', (e) => e.agA.admin],
    ['agente', (e) => e.agA.agente],
    ['SUPER_ADMIN', (e) => e.superAdmin],
  ])('ruta inexistente con token de %s responde 404 NOT_FOUND', async (_n, quien) => {
    const res = await api.get(`${BASE}/no-existe`).set(headersDe(quien(esc)));
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.error.message).toBe('Ruta no encontrada');
  });

  it('ruta inexistente sin token responde 401', async () => {
    esperar401(await api.get(`${BASE}/no-existe`));
  });

  it('ruta inexistente fuera de /api/v1 responde 404 NOT_FOUND sin token', async () => {
    const res = await api.get('/no-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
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

  it('JSON roto en una ruta pública (login) también responde 400 INVALID_JSON', async () => {
    const res = await api.post(`${BASE}/auth/login`).set('Content-Type', 'application/json').send('{"email": ');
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

  it('un body demasiado grande responde 413 PAYLOAD_TOO_LARGE', async () => {
    const res = await api
      .post(`${BASE}/clientes`)
      .set(headersDe(esc.agA.admin))
      .send({ documento: '12345679', nombres: 'X'.repeat(150 * 1024), apellidos: 'Y' });
    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
