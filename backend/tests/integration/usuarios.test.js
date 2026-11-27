// Pruebas de integración de Usuarios de la agencia (RF-03): CRUD del ADMIN_AGENCIA, RN-01 (404 entre
// agencias y para el SUPER_ADMIN), RN-02 (email único en toda la plataforma), RN-05 (LIMITE_PLAN al crear
// y al reactivar, también en paralelo), RN-19 (AUTOGESTION_NO_PERMITIDA) e invalidación de tokens por
// tokenVersion (D3) al cambiar contraseña o rol y al desactivar. Ninguna respuesta expone secretos.
const { api, headersDe, tokenDe, login, limpiarBD } = require('../helpers/http');
const { crearEscenario, PASSWORD_PRUEBA } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');

const URL = '/api/v1/usuarios';
let esc;
let h; // cabeceras del admin de A

const nuevo = (extra = {}) => ({
  nombre: 'Carla Nueva',
  email: 'carla.nueva@test.local',
  password: 'ClaveNueva123',
  rol: 'AGENTE',
  ...extra,
});
const AVISO_PASSWORD_AJENA = 'Se cambió la contraseña de otro usuario; sus sesiones activas se cerraron.';
const crear = (datos, headers = h) => api.post(URL).set(headers).send(datos);
const editar = (id, datos, headers = h) => api.put(`${URL}/${id}`).set(headers).send(datos);

// Ninguna respuesta debe contener hashes ni tokenVersion.
const sinSecretos = (res) => {
  expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenVersion|\$2[aby]\$/);
};

// Token real de un usuario (por login) para comprobar el efecto de los cambios.
const tokenPorLogin = async (email, password = PASSWORD_PRUEBA) => {
  const res = await login(email, password);
  expect(res.status).toBe(200);
  return res.body.data.token;
};
const conToken = (token) => ({ Authorization: `Bearer ${token}` });

// El plan del escenario lo comparten A y B; los límites se fijan directamente en BD.
const fijarLimites = (datos) => prisma.plan.update({ where: { nombre: 'Profesional' }, data: datos });

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
  h = headersDe(esc.agA.admin);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('autorización de /usuarios', () => {
  const rutas = () => [
    ['get', URL],
    ['post', URL, nuevo()],
    ['get', `${URL}/${esc.agA.agente.id}`],
    ['put', `${URL}/${esc.agA.agente.id}`, { nombre: 'Cambiado' }],
  ];

  it.each([
    ['AGENTE', (e) => e.agA.agente],
    ['SUPER_ADMIN', (e) => e.superAdmin],
  ])('%s recibe 403 FORBIDDEN en las cuatro rutas y no se crea ni modifica nada', async (_rol, quien) => {
    for (const [metodo, ruta, body] of rutas()) {
      const req = api[metodo](ruta).set(headersDe(quien(esc)));
      const res = body ? await req.send(body) : await req;
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    }
    expect(await prisma.usuario.count()).toBe(5); // superAdmin + 3 de A + 1 de B
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.agente.id } })).nombre).toBe('Agente');
  });

  it('sin token responde 401 en las cuatro rutas', async () => {
    for (const [metodo, ruta, body] of rutas()) {
      const req = api[metodo](ruta);
      const res = body ? await req.send(body) : await req;
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHENTICATED');
    }
  });
});

describe('GET /usuarios', () => {
  it('lista solo los usuarios de la agencia, ordenados por nombre, sin secretos', async () => {
    const res = await api.get(URL).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data.map((u) => u.nombre)).toEqual(['Admin', 'Agente', 'Agente2']);
    for (const u of res.body.data) {
      expect(u.agenciaId).toBe(esc.agA.agencia.id);
      expect(Object.keys(u).sort()).toEqual(
        ['activo', 'agenciaId', 'createdAt', 'email', 'id', 'nombre', 'rol', 'updatedAt'],
      );
    }
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 3, totalPages: 1 });
    sinSecretos(res);
  });

  it('el admin de B solo ve a su admin (ni A ni el SUPER_ADMIN)', async () => {
    const res = await api.get(URL).set(headersDe(esc.agB.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.map((u) => u.id)).toEqual([esc.agB.admin.id]);
    expect(res.body.meta.total).toBe(1);
  });

  it('pagina con page y limit', async () => {
    const p2 = await api.get(`${URL}?limit=2&page=2`).set(h);
    expect(p2.status).toBe(200);
    expect(p2.body.data).toHaveLength(1);
    expect(p2.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it.each([
    ['rol=AGENTE', 'rol=AGENTE', 2],
    ['rol=ADMIN_AGENCIA', 'rol=ADMIN_AGENCIA', 1],
    ['q por nombre', 'q=agente2', 1],
    ['q por email', 'q=agente', 2],
    ['activo=true', 'activo=true', 3],
    ['activo=false', 'activo=false', 0],
    ['q sin coincidencias', 'q=zzzz', 0],
  ])('filtra por %s', async (_n, qs, esperados) => {
    const res = await api.get(`${URL}?${qs}`).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(esperados);
  });

  it('activo=false lista a los desactivados', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.agente2.id }, data: { activo: false } });
    const res = await api.get(`${URL}?activo=false`).set(h);
    expect(res.body.data.map((u) => u.id)).toEqual([esc.agA.agente2.id]);
  });

  it.each([
    ['page=0', 'page=0'],
    ['limit=101', 'limit=101'],
    ['parámetro desconocido', 'foo=1'],
    ['rol SUPER_ADMIN', 'rol=SUPER_ADMIN'],
    ['rol inventado', 'rol=ROOT'],
    ['activo no booleano', 'activo=talvez'],
    ['q de más de 100 caracteres', `q=${'a'.repeat(101)}`],
  ])('query inválida (%s) responde 422', async (_n, qs) => {
    const res = await api.get(`${URL}?${qs}`).set(h);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /usuarios', () => {
  it('crea un usuario en la agencia del admin, activo y con email normalizado (201, sin secretos)', async () => {
    const res = await crear(nuevo({ email: '  Carla.Nueva@Test.Local ' }));
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        agenciaId: esc.agA.agencia.id,
        nombre: 'Carla Nueva',
        email: 'carla.nueva@test.local',
        rol: 'AGENTE',
        activo: true,
      }),
    );
    sinSecretos(res);

    const fila = await prisma.usuario.findUnique({ where: { id: res.body.data.id } });
    expect(fila.agenciaId).toBe(esc.agA.agencia.id);
    expect(fila.passwordHash).toMatch(/^\$2[aby]\$/);
    expect(fila.passwordHash).not.toContain('ClaveNueva123');
    expect(fila.tokenVersion).toBe(0);
  });

  it('el usuario creado puede iniciar sesión con su contraseña y opera en la agencia de A', async () => {
    const res = await crear(nuevo());
    const token = await tokenPorLogin(res.body.data.email, 'ClaveNueva123');
    const clientes = await api.get('/api/v1/clientes').set(conToken(token));
    expect(clientes.status).toBe(200);
    expect(clientes.body.data.map((c) => c.id)).toEqual([esc.agA.cliente.id]);
  });

  it('puede crear otro ADMIN_AGENCIA', async () => {
    const res = await crear(nuevo({ rol: 'ADMIN_AGENCIA' }));
    expect(res.status).toBe(201);
    expect(res.body.data.rol).toBe('ADMIN_AGENCIA');
    const token = await tokenPorLogin(res.body.data.email, 'ClaveNueva123');
    expect((await api.get(URL).set(conToken(token))).status).toBe(200);
  });

  it('el admin de B crea usuarios en B (no en A)', async () => {
    const res = await crear(nuevo(), headersDe(esc.agB.admin));
    expect(res.status).toBe(201);
    expect(res.body.data.agenciaId).toBe(esc.agB.agencia.id);
    const lista = await api.get(URL).set(h);
    expect(lista.body.data.map((u) => u.email)).not.toContain('carla.nueva@test.local');
  });

  it('RN-02: email ya usado por un usuario de la misma agencia responde 409 EMAIL_DUPLICADO', async () => {
    const res = await crear(nuevo({ email: esc.agA.agente.email }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_DUPLICADO');
  });

  it('RN-02: email de un usuario de OTRA agencia también responde 409 (único en toda la plataforma)', async () => {
    const res = await crear(nuevo({ email: esc.agB.admin.email }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_DUPLICADO');
    expect(await prisma.usuario.count()).toBe(5);
  });

  it('RN-02: el duplicado no distingue mayúsculas ni espacios', async () => {
    const res = await crear(nuevo({ email: ` ${esc.agB.admin.email.toUpperCase()} ` }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_DUPLICADO');
  });

  it('RN-02: no se puede usar el email del SUPER_ADMIN', async () => {
    const res = await crear(nuevo({ email: esc.superAdmin.email }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_DUPLICADO');
  });

  it.each([
    ['agenciaId', { agenciaId: 1 }],
    ['activo', { activo: false }],
    ['passwordHash', { passwordHash: 'x' }],
    ['tokenVersion', { tokenVersion: 9 }],
    ['rol SUPER_ADMIN', { rol: 'SUPER_ADMIN' }],
    ['rol inventado', { rol: 'ROOT' }],
    ['sin rol', { rol: undefined }],
    ['sin nombre', { nombre: undefined }],
    ['nombre vacío', { nombre: '  ' }],
    ['email inválido', { email: 'no-es-email' }],
    ['contraseña muy corta', { password: 'Ab1' }],
    ['contraseña sin dígitos', { password: 'SoloLetrasAqui' }],
    ['contraseña sin letras', { password: '1234567890' }],
    ['contraseña de más de 72 caracteres', { password: `A1${'x'.repeat(71)}` }],
  ])('body inválido (%s) responde 422 y no crea nada', async (_n, extra) => {
    const res = await crear(nuevo(extra));
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await prisma.usuario.count()).toBe(5);
  });

  it('un body con agenciaId de otra agencia no crea el usuario ni siquiera en B', async () => {
    const res = await crear(nuevo({ agenciaId: esc.agB.agencia.id }));
    expect(res.status).toBe(422);
    expect(await prisma.usuario.count({ where: { email: 'carla.nueva@test.local' } })).toBe(0);
  });
});

describe('GET /usuarios/:id', () => {
  it('devuelve un usuario de la agencia sin secretos', async () => {
    const res = await api.get(`${URL}/${esc.agA.agente.id}`).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ id: esc.agA.agente.id, email: esc.agA.agente.email, rol: 'AGENTE', activo: true }),
    );
    sinSecretos(res);
  });

  it('el propio admin también se puede consultar', async () => {
    const res = await api.get(`${URL}/${esc.agA.admin.id}`).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data.rol).toBe('ADMIN_AGENCIA');
  });

  it('un usuario de otra agencia responde 404', async () => {
    const res = await api.get(`${URL}/${esc.agB.admin.id}`).set(h);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    expect(res.body.data).toBeUndefined();
  });

  it('el SUPER_ADMIN no es visible desde una agencia (404)', async () => {
    const res = await api.get(`${URL}/${esc.superAdmin.id}`).set(h);
    expect(res.status).toBe(404);
  });

  it('un id inexistente responde 404', async () => {
    const res = await api.get(`${URL}/999999`).set(h);
    expect(res.status).toBe(404);
  });

  it.each(['abc', '0', '-3', '1.5'])('id inválido (%s) responde 400 INVALID_ID', async (id) => {
    const res = await api.get(`${URL}/${id}`).set(h);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });
});

describe('PUT /usuarios/:id', () => {
  it('edita el nombre sin invalidar la sesión del usuario', async () => {
    const token = tokenDe(esc.agA.agente2);
    const res = await editar(esc.agA.agente2.id, { nombre: 'Agente Renombrado' });
    expect(res.status).toBe(200);
    expect(res.body.data.nombre).toBe('Agente Renombrado');
    expect(res.body.data.id).toBe(esc.agA.agente2.id);
    sinSecretos(res);
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.agente2.id } })).tokenVersion).toBe(0);
    expect((await api.get('/api/v1/clientes').set(conToken(token))).status).toBe(200);
  });

  it('cambia el email (normalizado) y el usuario entra con el nuevo', async () => {
    const res = await editar(esc.agA.agente2.id, { email: ' Agente2.Nuevo@Test.Local ' });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('agente2.nuevo@test.local');
    expect((await login('agente2.nuevo@test.local', PASSWORD_PRUEBA)).status).toBe(200);
    expect((await login(esc.agA.agente2.email, PASSWORD_PRUEBA)).status).toBe(401);
  });

  it('enviar el mismo email que ya tiene no es un duplicado', async () => {
    const res = await editar(esc.agA.agente2.id, { email: esc.agA.agente2.email, nombre: 'Mismo Email' });
    expect(res.status).toBe(200);
  });

  it('RN-02: email de un usuario de otra agencia responde 409 EMAIL_DUPLICADO', async () => {
    const res = await editar(esc.agA.agente2.id, { email: esc.agB.admin.email });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_DUPLICADO');
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.agente2.id } })).email).toBe(esc.agA.agente2.email);
  });

  it('RN-02: email de otro usuario de la misma agencia responde 409 EMAIL_DUPLICADO', async () => {
    const res = await editar(esc.agA.agente2.id, { email: esc.agA.agente.email });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_DUPLICADO');
  });

  it('cambiar la contraseña invalida el token anterior y aplica la nueva (D3)', async () => {
    const tokenViejo = tokenDe(esc.agA.agente2);
    const res = await editar(esc.agA.agente2.id, { password: 'NuevaClave456' });
    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ aviso: AVISO_PASSWORD_AJENA }); // A1: sin passwordActual y con aviso
    sinSecretos(res);

    const fila = await prisma.usuario.findUnique({ where: { id: esc.agA.agente2.id } });
    expect(fila.tokenVersion).toBe(1);
    expect(fila.passwordHash).not.toBe(esc.agA.agente2.passwordHash);
    expect(fila.passwordHash).not.toContain('NuevaClave456');

    const viejo = await api.get('/api/v1/clientes').set(conToken(tokenViejo));
    expect(viejo.status).toBe(401);
    expect((await login(esc.agA.agente2.email, PASSWORD_PRUEBA)).status).toBe(401);
    const token = await tokenPorLogin(esc.agA.agente2.email, 'NuevaClave456');
    expect((await api.get('/api/v1/clientes').set(conToken(token))).status).toBe(200);
  });

  it('promover a ADMIN_AGENCIA invalida el token anterior y el nuevo login recibe los permisos nuevos', async () => {
    const tokenViejo = tokenDe(esc.agA.agente2);
    expect((await api.get(URL).set(conToken(tokenViejo))).status).toBe(403); // era AGENTE

    const res = await editar(esc.agA.agente2.id, { rol: 'ADMIN_AGENCIA' });
    expect(res.status).toBe(200);
    expect(res.body.data.rol).toBe('ADMIN_AGENCIA');

    expect((await api.get(URL).set(conToken(tokenViejo))).status).toBe(401);
    const token = await tokenPorLogin(esc.agA.agente2.email);
    expect((await api.get(URL).set(conToken(token))).status).toBe(200);
  });

  it('degradar a AGENTE invalida el token anterior y el nuevo login pierde los permisos de admin', async () => {
    const creado = await crear(nuevo({ rol: 'ADMIN_AGENCIA' }));
    const tokenViejo = await tokenPorLogin(creado.body.data.email, 'ClaveNueva123');
    expect((await api.get(URL).set(conToken(tokenViejo))).status).toBe(200);

    const res = await editar(creado.body.data.id, { rol: 'AGENTE' });
    expect(res.status).toBe(200);
    expect(res.body.data.rol).toBe('AGENTE');
    expect((await prisma.usuario.findUnique({ where: { id: creado.body.data.id } })).tokenVersion).toBe(1);

    expect((await api.get(URL).set(conToken(tokenViejo))).status).toBe(401);
    const token = await tokenPorLogin(creado.body.data.email, 'ClaveNueva123');
    expect((await api.get(URL).set(conToken(token))).status).toBe(403);
    expect((await api.get('/api/v1/clientes').set(conToken(token))).status).toBe(200);
  });

  it('desactivar a un usuario invalida su token (401) y bloquea su login (403 USUARIO_INACTIVO)', async () => {
    const token = tokenDe(esc.agA.agente);
    expect((await api.get('/api/v1/clientes').set(conToken(token))).status).toBe(200);

    const res = await editar(esc.agA.agente.id, { activo: false });
    expect(res.status).toBe(200);
    expect(res.body.data.activo).toBe(false);
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.agente.id } })).tokenVersion).toBe(1);

    expect((await api.get('/api/v1/clientes').set(conToken(token))).status).toBe(401);
    const intento = await login(esc.agA.agente.email, PASSWORD_PRUEBA);
    expect(intento.status).toBe(403);
    expect(intento.body.error.code).toBe('USUARIO_INACTIVO');
  });

  it('reactivar a un usuario desactivado le permite volver a entrar; su token anterior sigue inválido', async () => {
    const tokenViejo = tokenDe(esc.agA.agente);
    await editar(esc.agA.agente.id, { activo: false });
    const res = await editar(esc.agA.agente.id, { activo: true });
    expect(res.status).toBe(200);
    expect(res.body.data.activo).toBe(true);

    expect((await api.get('/api/v1/clientes').set(conToken(tokenViejo))).status).toBe(401);
    const token = await tokenPorLogin(esc.agA.agente.email);
    expect((await api.get('/api/v1/clientes').set(conToken(token))).status).toBe(200);
  });

  it('actualizar varios campos a la vez funciona y se refleja en el detalle', async () => {
    const res = await editar(esc.agA.agente2.id, { nombre: 'Doble Cambio', rol: 'ADMIN_AGENCIA', password: 'ClaveDoble99' });
    expect(res.status).toBe(200);
    const detalle = await api.get(`${URL}/${esc.agA.agente2.id}`).set(h);
    expect(detalle.body.data).toEqual(expect.objectContaining({ nombre: 'Doble Cambio', rol: 'ADMIN_AGENCIA' }));
    expect((await login(esc.agA.agente2.email, 'ClaveDoble99')).status).toBe(200);
  });

  it('un usuario de otra agencia responde 404 y no se modifica', async () => {
    const res = await editar(esc.agB.admin.id, { nombre: 'Hackeado', activo: false, password: 'Hackeada123' });
    expect(res.status).toBe(404);
    const fila = await prisma.usuario.findUnique({ where: { id: esc.agB.admin.id } });
    expect(fila.nombre).toBe('Admin');
    expect(fila.activo).toBe(true);
    expect(fila.tokenVersion).toBe(0);
    expect(fila.passwordHash).toBe(esc.agB.admin.passwordHash);
  });

  it('el SUPER_ADMIN no se puede editar desde una agencia (404)', async () => {
    const res = await editar(esc.superAdmin.id, { nombre: 'Hackeado' });
    expect(res.status).toBe(404);
    expect((await prisma.usuario.findUnique({ where: { id: esc.superAdmin.id } })).nombre).toBe('Super');
  });

  it('un id inexistente responde 404', async () => {
    expect((await editar(999999, { nombre: 'X' })).status).toBe(404);
  });

  it('id inválido responde 400 INVALID_ID', async () => {
    const res = await editar('abc', { nombre: 'X' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });

  it.each([
    ['body vacío', {}],
    ['agenciaId', { agenciaId: 2 }],
    ['passwordHash', { passwordHash: 'x' }],
    ['tokenVersion', { tokenVersion: 0 }],
    ['rol SUPER_ADMIN', { rol: 'SUPER_ADMIN' }],
    ['activo no booleano', { activo: 'no' }],
    ['email inválido', { email: 'x' }],
    ['contraseña débil', { password: 'abc' }],
    ['passwordActual sin password', { passwordActual: 'Prueba1234!' }],
    ['passwordActual vacía', { password: 'NuevaClave456', passwordActual: '' }],
    ['nombre vacío', { nombre: '' }],
  ])('body inválido (%s) responde 422', async (_n, body) => {
    const res = await editar(esc.agA.agente2.id, body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fila = await prisma.usuario.findUnique({ where: { id: esc.agA.agente2.id } });
    expect(fila.agenciaId).toBe(esc.agA.agencia.id);
    expect(fila.rol).toBe('AGENTE');
  });
});

describe('RN-19: autogestión del admin', () => {
  it('el admin no puede desactivarse a sí mismo (409 AUTOGESTION_NO_PERMITIDA)', async () => {
    const res = await editar(esc.agA.admin.id, { activo: false });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('AUTOGESTION_NO_PERMITIDA');
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.admin.id } })).activo).toBe(true);
  });

  it('el admin no puede cambiarse el rol a sí mismo (409 AUTOGESTION_NO_PERMITIDA)', async () => {
    const res = await editar(esc.agA.admin.id, { rol: 'AGENTE' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('AUTOGESTION_NO_PERMITIDA');
    const fila = await prisma.usuario.findUnique({ where: { id: esc.agA.admin.id } });
    expect(fila.rol).toBe('ADMIN_AGENCIA');
    expect(fila.tokenVersion).toBe(0);
  });

  it('la autogestión se rechaza aunque el body traiga otros cambios válidos', async () => {
    const res = await editar(esc.agA.admin.id, { nombre: 'Nuevo Nombre', activo: false });
    expect(res.status).toBe(409);
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.admin.id } })).nombre).toBe('Admin');
  });

  it('sí puede editar su nombre, su email y su contraseña, y repetir su rol o su estado activo', async () => {
    const res = await editar(esc.agA.admin.id, { nombre: 'Admin Renombrado', rol: 'ADMIN_AGENCIA', activo: true });
    expect(res.status).toBe(200);
    expect(res.body.data.nombre).toBe('Admin Renombrado');
    const pass = await editar(esc.agA.admin.id, { password: 'ClaveAdmin789', passwordActual: PASSWORD_PRUEBA });
    expect(pass.status).toBe(200);
    expect(pass.body.meta).toBeUndefined(); // la propia no lleva aviso
    sinSecretos(pass);
    // Su token anterior ya no vale: debe volver a entrar.
    expect((await api.get(URL).set(h)).status).toBe(401);
    const token = await tokenPorLogin(esc.agA.admin.email, 'ClaveAdmin789');
    expect((await api.get(URL).set(conToken(token))).status).toBe(200);
  });

  describe('A1: cambiar la propia contraseña por PUT exige passwordActual', () => {
    const sinCambios = async () => {
      const fila = await prisma.usuario.findUnique({ where: { id: esc.agA.admin.id } });
      expect(fila.passwordHash).toBe(esc.agA.admin.passwordHash);
      expect(fila.tokenVersion).toBe(0);
      expect((await api.get(URL).set(h)).status).toBe(200); // su token sigue vigente
    };

    it('sin passwordActual -> 422 y no cambia nada', async () => {
      const res = await editar(esc.agA.admin.id, { password: 'ClaveAdmin789' });
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.details).toEqual([
        { campo: 'passwordActual', mensaje: 'Debe indicar la contraseña actual para cambiar la propia' },
      ]);
      await sinCambios();
    });

    it('con passwordActual incorrecta -> 422 y no cambia nada', async () => {
      const res = await editar(esc.agA.admin.id, { password: 'ClaveAdmin789', passwordActual: 'Incorrecta123' });
      expect(res.status).toBe(422);
      expect(res.body.error.details).toEqual([{ campo: 'passwordActual', mensaje: 'La contraseña actual no es correcta' }]);
      sinSecretos(res);
      await sinCambios();
    });

    it('con passwordActual correcta -> 200, tokenVersion sube y hay que volver a iniciar sesión', async () => {
      const res = await editar(esc.agA.admin.id, { password: 'ClaveAdmin789', passwordActual: PASSWORD_PRUEBA });
      expect(res.status).toBe(200);
      expect((await prisma.usuario.findUnique({ where: { id: esc.agA.admin.id } })).tokenVersion).toBe(1);
      expect((await login(esc.agA.admin.email, PASSWORD_PRUEBA)).status).toBe(401);
      expect((await login(esc.agA.admin.email, 'ClaveAdmin789')).status).toBe(200);
    });

    it('passwordActual sin password -> 422 aunque sea correcta', async () => {
      const res = await editar(esc.agA.admin.id, { passwordActual: PASSWORD_PRUEBA });
      expect(res.status).toBe(422);
      await sinCambios();
    });

    it('con un token robado no se puede fijar una contraseña propia nueva sin conocer la actual', async () => {
      // Quien solo tiene el token del admin no conoce su contraseña: adivinarla da 422 y no toma la cuenta.
      const res = await editar(esc.agA.admin.id, { password: 'TomaCuenta123', passwordActual: 'Adivinada123' });
      expect(res.status).toBe(422);
      await sinCambios();
    });
  });

  describe('A1: cambiar la contraseña de OTRO usuario de la agencia', () => {
    it('se permite sin passwordActual, devuelve meta.aviso y cierra las sesiones del afectado', async () => {
      const tokenViejo = tokenDe(esc.agA.agente);
      const res = await editar(esc.agA.agente.id, { password: 'ClaveReset456' });
      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(esc.agA.agente.id);
      expect(res.body.meta).toEqual({ aviso: AVISO_PASSWORD_AJENA });
      sinSecretos(res);
      expect((await api.get('/api/v1/clientes').set(conToken(tokenViejo))).status).toBe(401);
      expect((await login(esc.agA.agente.email, 'ClaveReset456')).status).toBe(200);
      // El admin que lo hizo conserva su sesión.
      expect((await api.get(URL).set(h)).status).toBe(200);
    });

    it('también aplica a otro ADMIN_AGENCIA de la misma agencia', async () => {
      const segundo = await crear(nuevo({ rol: 'ADMIN_AGENCIA' }));
      const res = await editar(segundo.body.data.id, { password: 'ClaveReset456' });
      expect(res.status).toBe(200);
      expect(res.body.meta.aviso).toBe(AVISO_PASSWORD_AJENA);
    });

    it('con passwordActual -> 422 y no cambia la contraseña', async () => {
      const res = await editar(esc.agA.agente.id, { password: 'ClaveReset456', passwordActual: PASSWORD_PRUEBA });
      expect(res.status).toBe(422);
      expect(res.body.error.details).toEqual([{ campo: 'passwordActual', mensaje: 'Solo se usa al cambiar la propia contraseña' }]);
      const fila = await prisma.usuario.findUnique({ where: { id: esc.agA.agente.id } });
      expect(fila.passwordHash).toBe(esc.agA.agente.passwordHash);
      expect(fila.tokenVersion).toBe(0);
    });

    it('editar otros campos de otro usuario no lleva meta', async () => {
      const res = await editar(esc.agA.agente2.id, { nombre: 'Sin Aviso' });
      expect(res.status).toBe(200);
      expect(res.body.meta).toBeUndefined();
    });
  });

  it('otro admin sí puede desactivar al primero (la agencia conserva un admin activo)', async () => {
    const segundo = await crear(nuevo({ rol: 'ADMIN_AGENCIA' }));
    const hSegundo = conToken(await tokenPorLogin(segundo.body.data.email, 'ClaveNueva123'));
    const res = await editar(esc.agA.admin.id, { activo: false }, hSegundo);
    expect(res.status).toBe(200);
    expect(res.body.data.activo).toBe(false);
    expect((await api.get(URL).set(h)).status).toBe(401); // el desactivado pierde el acceso
  });
});

describe('RN-05: límite de usuarios del plan', () => {
  // A parte con 3 usuarios activos (admin, agente, agente2).
  it('con el plan lleno, crear responde 409 LIMITE_PLAN con details { recurso, limite, usados }', async () => {
    await fijarLimites({ maxUsuarios: 3 });
    const res = await crear(nuevo());
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMITE_PLAN');
    expect(res.body.error.details).toEqual({ recurso: 'usuarios', limite: 3, usados: 3 });
    expect(await prisma.usuario.count({ where: { agenciaId: esc.agA.agencia.id } })).toBe(3);
  });

  it('con una plaza libre crea uno y el siguiente ya no cabe', async () => {
    await fijarLimites({ maxUsuarios: 4 });
    expect((await crear(nuevo())).status).toBe(201);
    const res = await crear(nuevo({ email: 'otra.persona@test.local' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMITE_PLAN');
    expect(res.body.error.details).toEqual({ recurso: 'usuarios', limite: 4, usados: 4 });
  });

  it('el límite es por agencia: B (1 usuario) puede crear aunque A esté llena', async () => {
    await fijarLimites({ maxUsuarios: 3 });
    expect((await crear(nuevo())).status).toBe(409);
    expect((await crear(nuevo(), headersDe(esc.agB.admin))).status).toBe(201);
  });

  it('un límite null es ilimitado', async () => {
    await fijarLimites({ maxUsuarios: null });
    for (let i = 0; i < 3; i += 1) {
      const res = await crear(nuevo({ email: `masivo${i}@test.local` }));
      expect(res.status).toBe(201);
    }
  });

  it('los usuarios inactivos no cuentan: desactivar libera una plaza', async () => {
    await fijarLimites({ maxUsuarios: 3 });
    expect((await crear(nuevo())).status).toBe(409);
    expect((await editar(esc.agA.agente2.id, { activo: false })).status).toBe(200);
    expect((await crear(nuevo())).status).toBe(201);
  });

  it('reactivar un usuario con el plan lleno responde 409 LIMITE_PLAN', async () => {
    await fijarLimites({ maxUsuarios: 3 });
    expect((await editar(esc.agA.agente2.id, { activo: false })).status).toBe(200); // 2 activos
    expect((await crear(nuevo())).status).toBe(201); // 3 activos: lleno

    const res = await editar(esc.agA.agente2.id, { activo: true });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMITE_PLAN');
    expect(res.body.error.details).toEqual({ recurso: 'usuarios', limite: 3, usados: 3 });
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.agente2.id } })).activo).toBe(false);
  });

  it('con el plan lleno, editar un usuario ya activo (activo: true) o uno inactivo sin reactivarlo es válido', async () => {
    await fijarLimites({ maxUsuarios: 3 });
    expect((await editar(esc.agA.agente.id, { activo: true, nombre: 'Sigue Activo' })).status).toBe(200);

    await editar(esc.agA.agente2.id, { activo: false });
    await crear(nuevo()); // lleno de nuevo
    expect((await editar(esc.agA.agente2.id, { nombre: 'Inactivo Renombrado' })).status).toBe(200);
  });

  it('bajar el límite por debajo del uso no afecta a los usuarios existentes, solo impide altas', async () => {
    await fijarLimites({ maxUsuarios: 1 });
    expect((await api.get(URL).set(h)).body.data).toHaveLength(3);
    expect((await editar(esc.agA.agente2.id, { nombre: 'Sigue Existiendo' })).status).toBe(200);
    expect((await crear(nuevo())).status).toBe(409);
  });

  it('concurrencia: con una sola plaza libre, 5 altas en paralelo dejan 1 × 201 y 4 × 409', async () => {
    await fijarLimites({ maxUsuarios: 4 });
    const respuestas = await Promise.all(
      Array.from({ length: 5 }, (_, i) => crear(nuevo({ nombre: `Paralelo ${i}`, email: `paralelo${i}@test.local` }))),
    );
    const creadas = respuestas.filter((r) => r.status === 201);
    const rechazadas = respuestas.filter((r) => r.status === 409);
    expect(creadas).toHaveLength(1);
    expect(rechazadas).toHaveLength(4);
    rechazadas.forEach((r) => expect(['LIMITE_PLAN', 'CONFLICTO_CONCURRENCIA']).toContain(r.body.error.code));
    expect(await prisma.usuario.count({ where: { agenciaId: esc.agA.agencia.id, activo: true } })).toBe(4);
  });
});

describe('RN-04: las escrituras de /usuarios exigen suscripción vigente', () => {
  it('con la suscripción suspendida, listar funciona pero crear y editar responden 403 SUSCRIPCION_NO_VIGENTE', async () => {
    await prisma.suscripcion.updateMany({ where: { agenciaId: esc.agA.agencia.id }, data: { estado: 'SUSPENDIDA' } });
    expect((await api.get(URL).set(h)).status).toBe(200);
    expect((await api.get(`${URL}/${esc.agA.agente.id}`).set(h)).status).toBe(200);

    const alta = await crear(nuevo());
    expect(alta.status).toBe(403);
    expect(alta.body.error.code).toBe('SUSCRIPCION_NO_VIGENTE');
    const edicion = await editar(esc.agA.agente.id, { nombre: 'Cambiado' });
    expect(edicion.status).toBe(403);
    expect(edicion.body.error.code).toBe('SUSCRIPCION_NO_VIGENTE');
    expect((await prisma.usuario.findUnique({ where: { id: esc.agA.agente.id } })).nombre).toBe('Agente');
  });

  it('con la agencia inactiva, crear y editar responden 403 AGENCIA_INACTIVA y listar sigue en 200', async () => {
    await prisma.agencia.update({ where: { id: esc.agA.agencia.id }, data: { activa: false } });
    expect((await api.get(URL).set(h)).status).toBe(200);
    const alta = await crear(nuevo());
    expect(alta.status).toBe(403);
    expect(alta.body.error.code).toBe('AGENCIA_INACTIVA');
    expect((await editar(esc.agA.agente.id, { activo: false })).status).toBe(403);
    expect(await prisma.usuario.count({ where: { agenciaId: esc.agA.agencia.id } })).toBe(3);
  });
});
