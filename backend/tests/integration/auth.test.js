// Pruebas de integración de Auth: login (RNF-02, D6), perfil /auth/me con soloLectura (RN-04), cambio de
// contraseña con invalidación del token anterior (D3), registro público de agencia (RF-02, RN-02, D4) y
// límite de intentos en login y registro (D7, 429).
const jwt = require('jsonwebtoken');
const request = require('supertest');
const { api, headersDe, tokenDe, login, limpiarBD } = require('../helpers/http');
const { crearEscenario, PASSWORD_PRUEBA } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const env = require('../../src/config/env');
const { EMISOR, AUDIENCIA } = require('../../src/modules/auth/tokens');
const { hoyISO, aFechaDB } = require('../../src/utils/fechas');

const BASE = '/api/v1';
let esc;

const sumarDias = (iso, dias) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

// Nada que huela a secreto debe salir en las respuestas.
const sinSecretos = (res) => {
  expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenVersion|\$2[aby]\$/);
};

const conteos = async () => ({
  agencias: await prisma.agencia.count(),
  suscripciones: await prisma.suscripcion.count(),
  usuarios: await prisma.usuario.count(),
});

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ---------------------------------------------------------------------------------------------

describe('POST /auth/login', () => {
  const casos = [
    ['ADMIN_AGENCIA', (e) => e.agA.admin],
    ['AGENTE', (e) => e.agA.agente],
    ['SUPER_ADMIN', (e) => e.superAdmin],
  ];

  it.each(casos)('login de %s responde 200 con una sesión Bearer y el usuario sin secretos', async (_rol, quien) => {
    const usuario = quien(esc);
    const res = await login(usuario.email, PASSWORD_PRUEBA);

    expect(res.status).toBe(200);
    const { token, tipo, expiraEn, usuario: u } = res.body.data;
    expect(tipo).toBe('Bearer');
    expect(typeof token).toBe('string');

    // Claims del token (D2).
    const claims = jwt.decode(token);
    expect(claims).toEqual(
      expect.objectContaining({
        sub: String(usuario.id),
        rol: usuario.rol,
        agenciaId: usuario.agenciaId,
        tv: 0,
        iss: EMISOR,
        aud: AUDIENCIA,
      }),
    );
    expect(new Date(expiraEn).getTime()).toBe(claims.exp * 1000);
    expect(claims.exp * 1000).toBeGreaterThan(Date.now());

    // Usuario público (más la agencia básica), sin passwordHash ni tokenVersion.
    expect(u).toEqual(
      expect.objectContaining({
        id: usuario.id,
        agenciaId: usuario.agenciaId,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
        activo: true,
      }),
    );
    if (usuario.agenciaId === null) {
      expect(u.agencia).toBeNull();
    } else {
      expect(u.agencia).toEqual({ id: usuario.agenciaId, nombre: 'Agencia A', activa: true });
    }
    sinSecretos(res);
  });

  it('el token del login sirve para llamar a la API', async () => {
    const res = await login(esc.agA.admin.email, PASSWORD_PRUEBA);
    const me = await api.get(`${BASE}/auth/me`).set('Authorization', `Bearer ${res.body.data.token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.id).toBe(esc.agA.admin.id);
    const clientes = await api.get(`${BASE}/clientes`).set('Authorization', `Bearer ${res.body.data.token}`);
    expect(clientes.status).toBe(200);
  });

  it('el email se normaliza: mayúsculas y espacios responden 200', async () => {
    const res = await login(`  ${esc.agA.admin.email.toUpperCase()} `, PASSWORD_PRUEBA);
    expect(res.status).toBe(200);
    expect(res.body.data.usuario.id).toBe(esc.agA.admin.id);
  });

  it('contraseña incorrecta y email inexistente responden 401 con el mismo body', async () => {
    const mala = await login(esc.agA.admin.email, 'ClaveEquivocada1');
    const inexistente = await login('nadie@test.local', 'ClaveEquivocada1');
    expect(mala.status).toBe(401);
    expect(inexistente.status).toBe(401);
    expect(mala.body.error.code).toBe('CREDENCIALES_INVALIDAS');
    expect(inexistente.body).toEqual(mala.body);
    expect(mala.body.data).toBeUndefined();
  });

  it('la contraseña distingue mayúsculas de minúsculas', async () => {
    const res = await login(esc.agA.admin.email, PASSWORD_PRUEBA.toUpperCase());
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('CREDENCIALES_INVALIDAS');
  });

  it('usuario inactivo con la contraseña correcta responde 403 USUARIO_INACTIVO', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.agente.id }, data: { activo: false } });
    const res = await login(esc.agA.agente.email, PASSWORD_PRUEBA);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('USUARIO_INACTIVO');
    expect(res.body.data).toBeUndefined();
  });

  it('usuario inactivo con contraseña incorrecta responde 401 (no revela el estado)', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.agente.id }, data: { activo: false } });
    const res = await login(esc.agA.agente.email, 'ClaveEquivocada1');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('CREDENCIALES_INVALIDAS');
  });

  it('agencia inactiva: el login responde 200 y la escritura 403 AGENCIA_INACTIVA', async () => {
    await prisma.agencia.update({ where: { id: esc.agA.agencia.id }, data: { activa: false } });
    const res = await login(esc.agA.admin.email, PASSWORD_PRUEBA);
    expect(res.status).toBe(200);
    expect(res.body.data.usuario.agencia.activa).toBe(false);

    const h = { Authorization: `Bearer ${res.body.data.token}` };
    const escritura = await api.post(`${BASE}/clientes`).set(h).send({ documento: '31313131', nombres: 'A', apellidos: 'B' });
    expect(escritura.status).toBe(403);
    expect(escritura.body.error.code).toBe('AGENCIA_INACTIVA');
    const lectura = await api.get(`${BASE}/clientes`).set(h);
    expect(lectura.status).toBe(200);
  });

  it('un login posterior al cambio de tokenVersion emite un token con el tv actual', async () => {
    await prisma.usuario.update({ where: { id: esc.agA.admin.id }, data: { tokenVersion: 3 } });
    const res = await login(esc.agA.admin.email, PASSWORD_PRUEBA);
    expect(res.status).toBe(200);
    expect(jwt.decode(res.body.data.token).tv).toBe(3);
    const me = await api.get(`${BASE}/auth/me`).set('Authorization', `Bearer ${res.body.data.token}`);
    expect(me.status).toBe(200);
  });

  it.each([
    ['body vacío', {}],
    ['sin contraseña', { email: 'admin.a@test.local' }],
    ['sin email', { password: 'Prueba1234!' }],
    ['contraseña vacía', { email: 'admin.a@test.local', password: '' }],
    ['email vacío', { email: '', password: 'Prueba1234!' }],
    ['contraseña de más de 72 caracteres', { email: 'admin.a@test.local', password: 'a1'.repeat(37) }],
    ['email que no es texto', { email: 123, password: 'Prueba1234!' }],
    ['campo extra (rol)', { email: 'admin.a@test.local', password: 'Prueba1234!', rol: 'SUPER_ADMIN' }],
    ['campo extra (agenciaId)', { email: 'admin.a@test.local', password: 'Prueba1234!', agenciaId: 1 }],
  ])('body inválido (%s) responde 422 VALIDATION_ERROR', async (_nombre, body) => {
    const res = await api.post(`${BASE}/auth/login`).send(body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('el login no valida la política de contraseñas (cuentas antiguas con contraseña corta)', async () => {
    const res = await login(esc.agA.admin.email, 'x');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('CREDENCIALES_INVALIDAS');
  });
});

describe('GET /auth/me', () => {
  const me = (usuario) => api.get(`${BASE}/auth/me`).set(headersDe(usuario));

  it('sin token responde 401', async () => {
    const res = await api.get(`${BASE}/auth/me`);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it.each([
    ['ADMIN_AGENCIA', (e) => e.agA.admin],
    ['AGENTE', (e) => e.agA.agente],
  ])('perfil de %s: usuario, agencia y soloLectura false', async (_rol, quien) => {
    const usuario = quien(esc);
    const res = await me(usuario);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        id: usuario.id,
        agenciaId: esc.agA.agencia.id,
        nombre: usuario.nombre,
        email: usuario.email,
        rol: usuario.rol,
        activo: true,
        agencia: { id: esc.agA.agencia.id, nombre: 'Agencia A', activa: true },
        soloLectura: false,
      }),
    );
    sinSecretos(res);
  });

  it('perfil del SUPER_ADMIN: sin agencia y soloLectura false', async () => {
    const res = await me(esc.superAdmin);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        id: esc.superAdmin.id,
        agenciaId: null,
        rol: 'SUPER_ADMIN',
        agencia: null,
        soloLectura: false,
      }),
    );
    sinSecretos(res);
  });

  it('cada usuario ve solo su propio perfil (no el de otra agencia)', async () => {
    const res = await me(esc.agB.admin);
    expect(res.body.data.id).toBe(esc.agB.admin.id);
    expect(res.body.data.agencia.id).toBe(esc.agB.agencia.id);
    expect(res.body.data.email).toBe(esc.agB.admin.email);
  });

  it.each([
    ['suscripción suspendida', (e) => prisma.suscripcion.updateMany({ where: { agenciaId: e.agA.agencia.id }, data: { estado: 'SUSPENDIDA' } })],
    ['suscripción ACTIVA con fechaFin ayer', (e) => prisma.suscripcion.updateMany({
      where: { agenciaId: e.agA.agencia.id },
      data: { fechaInicio: aFechaDB(sumarDias(hoyISO(), -30)), fechaFin: aFechaDB(sumarDias(hoyISO(), -1)) },
    })],
    ['agencia sin suscripciones', (e) => prisma.suscripcion.deleteMany({ where: { agenciaId: e.agA.agencia.id } })],
    ['agencia inactiva', (e) => prisma.agencia.update({ where: { id: e.agA.agencia.id }, data: { activa: false } })],
  ])('soloLectura es true con %s (y false para la otra agencia)', async (_nombre, preparar) => {
    await preparar(esc);
    const a = await me(esc.agA.admin);
    expect(a.status).toBe(200);
    expect(a.body.data.soloLectura).toBe(true);
    const agente = await me(esc.agA.agente);
    expect(agente.body.data.soloLectura).toBe(true);
    const b = await me(esc.agB.admin);
    expect(b.body.data.soloLectura).toBe(false);
  });

  it('con la suscripción venciendo hoy (fechaFin = hoy) soloLectura sigue en false', async () => {
    await prisma.suscripcion.updateMany({
      where: { agenciaId: esc.agA.agencia.id },
      data: { fechaFin: aFechaDB(hoyISO()) },
    });
    const res = await me(esc.agA.admin);
    expect(res.body.data.soloLectura).toBe(false);
  });
});

describe('PATCH /auth/password', () => {
  const NUEVA = 'OtraClave789';
  const cambiar = (usuario, body) => api.patch(`${BASE}/auth/password`).set(headersDe(usuario)).send(body);

  it('sin token responde 401', async () => {
    const res = await api.patch(`${BASE}/auth/password`).send({ passwordActual: PASSWORD_PRUEBA, passwordNueva: NUEVA });
    expect(res.status).toBe(401);
  });

  it('cambia la contraseña: devuelve un token nuevo, el viejo da 401 y el login usa la nueva', async () => {
    const tokenViejo = tokenDe(esc.agA.agente);
    const res = await cambiar(esc.agA.agente, { passwordActual: PASSWORD_PRUEBA, passwordNueva: NUEVA });
    expect(res.status).toBe(200);
    expect(res.body.data.tipo).toBe('Bearer');
    expect(jwt.decode(res.body.data.token).tv).toBe(1);
    expect(new Date(res.body.data.expiraEn).getTime()).toBe(jwt.decode(res.body.data.token).exp * 1000);
    sinSecretos(res);

    const viejo = await api.get(`${BASE}/clientes`).set('Authorization', `Bearer ${tokenViejo}`);
    expect(viejo.status).toBe(401);
    expect(viejo.body.error.code).toBe('UNAUTHENTICATED');
    const nuevo = await api.get(`${BASE}/clientes`).set('Authorization', `Bearer ${res.body.data.token}`);
    expect(nuevo.status).toBe(200);

    expect((await login(esc.agA.agente.email, NUEVA)).status).toBe(200);
    expect((await login(esc.agA.agente.email, PASSWORD_PRUEBA)).status).toBe(401);

    const fila = await prisma.usuario.findUnique({ where: { id: esc.agA.agente.id } });
    expect(fila.tokenVersion).toBe(1);
    expect(fila.passwordHash).not.toBe(esc.agA.agente.passwordHash);
    expect(fila.passwordHash).not.toContain(NUEVA);
  });

  it('el cambio de un usuario no afecta los tokens de los demás', async () => {
    await cambiar(esc.agA.agente, { passwordActual: PASSWORD_PRUEBA, passwordNueva: NUEVA });
    expect((await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.admin))).status).toBe(200);
    expect((await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.agente2))).status).toBe(200);
  });

  it('el SUPER_ADMIN también puede cambiar su contraseña', async () => {
    const res = await cambiar(esc.superAdmin, { passwordActual: PASSWORD_PRUEBA, passwordNueva: NUEVA });
    expect(res.status).toBe(200);
    expect((await login(esc.superAdmin.email, NUEVA)).status).toBe(200);
  });

  it('con la agencia en solo lectura (suscripción suspendida) el cambio de contraseña sigue permitido (D8)', async () => {
    await prisma.suscripcion.updateMany({ where: { agenciaId: esc.agA.agencia.id }, data: { estado: 'SUSPENDIDA' } });
    const res = await cambiar(esc.agA.admin, { passwordActual: PASSWORD_PRUEBA, passwordNueva: NUEVA });
    expect(res.status).toBe(200);
  });

  it('contraseña actual incorrecta responde 422 con details en passwordActual (no 401)', async () => {
    const res = await cambiar(esc.agA.agente, { passwordActual: 'Equivocada123', passwordNueva: NUEVA });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([
      { campo: 'passwordActual', mensaje: 'La contraseña actual no es correcta' },
    ]);
    // Nada cambió: el token y la contraseña siguen valiendo.
    expect((await api.get(`${BASE}/clientes`).set(headersDe(esc.agA.agente))).status).toBe(200);
    expect((await login(esc.agA.agente.email, PASSWORD_PRUEBA)).status).toBe(200);
  });

  it('la misma contraseña responde 422 en passwordNueva', async () => {
    const res = await cambiar(esc.agA.agente, { passwordActual: PASSWORD_PRUEBA, passwordNueva: PASSWORD_PRUEBA });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.campo)).toContain('passwordNueva');
    expect((await login(esc.agA.agente.email, PASSWORD_PRUEBA)).status).toBe(200);
  });

  it.each([
    ['muy corta', 'Ab1'],
    ['sin dígitos', 'SoloLetrasAqui'],
    ['sin letras', '1234567890'],
    ['de más de 72 caracteres', `A1${'x'.repeat(71)}`],
    ['de más de 72 bytes (multibyte)', `A1${'ñ'.repeat(36)}`],
  ])('contraseña nueva %s responde 422 en passwordNueva', async (_n, passwordNueva) => {
    const res = await cambiar(esc.agA.agente, { passwordActual: PASSWORD_PRUEBA, passwordNueva });
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.campo)).toContain('passwordNueva');
  });

  it.each([
    ['body vacío', {}],
    ['sin passwordNueva', { passwordActual: PASSWORD_PRUEBA }],
    ['sin passwordActual', { passwordNueva: NUEVA }],
    ['campo extra', { passwordActual: PASSWORD_PRUEBA, passwordNueva: NUEVA, rol: 'SUPER_ADMIN' }],
  ])('body inválido (%s) responde 422', async (_n, body) => {
    const res = await cambiar(esc.agA.agente, body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /auth/register-agencia', () => {
  const registro = () => ({
    agencia: { nombre: 'Viajes Nuevos SAC', ruc: '20333333333', email: 'info@viajesnuevos.test', telefono: '987654321' },
    admin: { nombre: 'Rosa Nueva', email: 'rosa@viajesnuevos.test', password: 'ClaveSegura123' },
  });
  const conAgencia = (cambios) => { const r = registro(); r.agencia = { ...r.agencia, ...cambios }; return r; };
  const conAdmin = (cambios) => { const r = registro(); r.admin = { ...r.admin, ...cambios }; return r; };
  const registrar = (body) => api.post(`${BASE}/auth/register-agencia`).send(body);

  it('crea agencia, suscripción inicial del plan de registro y primer admin (201)', async () => {
    const antes = await conteos();
    const res = await registrar(registro());
    expect(res.status).toBe(201);

    const { token, tipo, expiraEn, usuario, agencia, suscripcion } = res.body.data;
    expect(tipo).toBe('Bearer');
    expect(Number.isNaN(Date.parse(expiraEn))).toBe(false);
    expect(usuario).toEqual(
      expect.objectContaining({
        agenciaId: agencia.id,
        nombre: 'Rosa Nueva',
        email: 'rosa@viajesnuevos.test',
        rol: 'ADMIN_AGENCIA',
        activo: true,
      }),
    );
    expect(agencia).toEqual(
      expect.objectContaining({ nombre: 'Viajes Nuevos SAC', ruc: '20333333333', activa: true, telefono: '987654321' }),
    );

    const hoy = hoyISO();
    expect(suscripcion).toEqual(
      expect.objectContaining({
        agenciaId: agencia.id,
        estado: 'ACTIVA',
        fechaInicio: hoy,
        fechaFin: sumarDias(hoy, env.DIAS_SUSCRIPCION_INICIAL),
        vigente: true,
      }),
    );
    expect(suscripcion.plan.nombre).toBe(env.PLAN_REGISTRO);
    expect(agencia.suscripcionActual.id).toBe(suscripcion.id);
    sinSecretos(res);

    // En BD: exactamente 1 agencia, 1 suscripción y 1 usuario nuevos.
    const despues = await conteos();
    expect(despues.agencias).toBe(antes.agencias + 1);
    expect(despues.suscripciones).toBe(antes.suscripciones + 1);
    expect(despues.usuarios).toBe(antes.usuarios + 1);
    const fila = await prisma.usuario.findUnique({ where: { email: 'rosa@viajesnuevos.test' } });
    expect(fila.agenciaId).toBe(agencia.id);
    expect(fila.passwordHash).not.toContain('ClaveSegura123');
    expect(fila.tokenVersion).toBe(0);

    // El token sirve para operar en la agencia nueva.
    const h = { Authorization: `Bearer ${token}` };
    const cliente = await api.post(`${BASE}/clientes`).set(h).send({ documento: '10101010', nombres: 'Ana', apellidos: 'Nueva' });
    expect(cliente.status).toBe(201);
    expect(cliente.body.data.agenciaId).toBe(agencia.id);
    const me = await api.get(`${BASE}/auth/me`).set(h);
    expect(me.body.data.soloLectura).toBe(false);
  });

  it('el admin registrado puede iniciar sesión (email normalizado a minúsculas)', async () => {
    const res = await registrar(conAdmin({ email: '  Rosa@ViajesNuevos.TEST ' }));
    expect(res.status).toBe(201);
    expect(res.body.data.usuario.email).toBe('rosa@viajesnuevos.test');
    const ingreso = await login('rosa@viajesnuevos.test', 'ClaveSegura123');
    expect(ingreso.status).toBe(200);
  });

  it('el teléfono es opcional', async () => {
    const body = registro();
    delete body.agencia.telefono;
    const res = await registrar(body);
    expect(res.status).toBe(201);
    expect(res.body.data.agencia.telefono).toBeNull();
  });

  it('dos registros distintos crean agencias aisladas entre sí', async () => {
    const r1 = await registrar(registro());
    const r2 = await registrar({
      agencia: { nombre: 'Otra SAC', ruc: '20444444444', email: 'info@otra.test' },
      admin: { nombre: 'Luis', email: 'luis@otra.test', password: 'ClaveSegura123' },
    });
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    const h1 = { Authorization: `Bearer ${r1.body.data.token}` };
    const h2 = { Authorization: `Bearer ${r2.body.data.token}` };
    await api.post(`${BASE}/clientes`).set(h1).send({ documento: '20202020', nombres: 'Solo', apellidos: 'Uno' });
    const lista2 = await api.get(`${BASE}/clientes`).set(h2);
    expect(lista2.body.data).toHaveLength(0);
  });

  it('RUC duplicado responde 409 RUC_DUPLICADO y no crea filas', async () => {
    const antes = await conteos();
    const res = await registrar(conAgencia({ ruc: esc.agA.agencia.ruc }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RUC_DUPLICADO');
    expect(await conteos()).toEqual(antes);
    expect(await prisma.usuario.count({ where: { email: 'rosa@viajesnuevos.test' } })).toBe(0);
  });

  it.each([
    ['de un admin existente', 'admin.a@test.local'],
    ['en mayúsculas', 'ADMIN.A@TEST.LOCAL'],
    ['del SUPER_ADMIN', 'super.admin@test.local'],
  ])('email %s responde 409 EMAIL_DUPLICADO sin agencia huérfana', async (_n, email) => {
    const antes = await conteos();
    const res = await registrar(conAdmin({ email }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_DUPLICADO');
    expect(await conteos()).toEqual(antes);
    expect(await prisma.agencia.count({ where: { ruc: '20333333333' } })).toBe(0);
  });

  it('si el plan de registro está inactivo o no existe responde 409 PLAN_NO_DISPONIBLE sin crear nada', async () => {
    const antes = await conteos();
    await prisma.plan.update({ where: { nombre: env.PLAN_REGISTRO }, data: { activo: false } });
    const inactivo = await registrar(registro());
    expect(inactivo.status).toBe(409);
    expect(inactivo.body.error.code).toBe('PLAN_NO_DISPONIBLE');
    expect(await conteos()).toEqual(antes);

    await prisma.plan.delete({ where: { nombre: env.PLAN_REGISTRO } });
    const inexistente = await registrar(registro());
    expect(inexistente.status).toBe(409);
    expect(inexistente.body.error.code).toBe('PLAN_NO_DISPONIBLE');
    expect(await conteos()).toEqual(antes);
  });

  it.each([
    ['contraseña muy corta', () => conAdmin({ password: 'Ab1' })],
    ['contraseña sin dígitos', () => conAdmin({ password: 'SoloLetrasAqui' })],
    ['contraseña sin letras', () => conAdmin({ password: '1234567890' })],
    ['contraseña de más de 72 caracteres', () => conAdmin({ password: `A1${'x'.repeat(71)}` })],
    ['email inválido', () => conAdmin({ email: 'no-es-email' })],
    ['RUC con letras', () => conAgencia({ ruc: '2033333333A' })],
    ['RUC de 10 dígitos', () => conAgencia({ ruc: '2033333333' })],
    ['nombre de agencia vacío', () => conAgencia({ nombre: '   ' })],
    ['email de agencia inválido', () => conAgencia({ email: 'x' })],
    ['sin admin', () => ({ agencia: registro().agencia })],
    ['sin agencia', () => ({ admin: registro().admin })],
    ['body vacío', () => ({})],
    ['campo extra rol en admin', () => conAdmin({ rol: 'SUPER_ADMIN' })],
    ['campo extra agenciaId en admin', () => conAdmin({ agenciaId: 1 })],
    ['campo extra activa en agencia', () => conAgencia({ activa: false })],
    ['campo extra en la raíz (planId)', () => ({ ...registro(), planId: 1 })],
    ['campo extra en la raíz (suscripcion)', () => ({ ...registro(), suscripcion: { planId: 1, dias: 999 } })],
  ])('%s responde 422 VALIDATION_ERROR y no crea nada', async (_n, fabricar) => {
    const antes = await conteos();
    const res = await registrar(fabricar());
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await conteos()).toEqual(antes);
  });

  it('un token ya emitido no es necesario ni se usa: el registro ignora Authorization', async () => {
    const res = await registrar(registro()).set('Authorization', 'Bearer basura');
    expect(res.status).toBe(201);
  });
});

describe('límite de intentos en login y registro (D7, 429)', () => {
  // Se carga una app aparte con AUTH_RATE_LIMIT_MAX=2: los contadores viven en memoria, por instancia de app,
  // así que la app compartida (límite alto de .env.test) no se ve afectada.
  let appLimitada;
  let prismaAislado;

  beforeAll(() => {
    const previo = process.env.AUTH_RATE_LIMIT_MAX;
    process.env.AUTH_RATE_LIMIT_MAX = '2';
    try {
      jest.isolateModules(() => {
        appLimitada = require('../../src/app'); // eslint-disable-line global-require
        prismaAislado = require('../../src/config/prisma').prisma; // eslint-disable-line global-require
      });
    } finally {
      if (previo === undefined) delete process.env.AUTH_RATE_LIMIT_MAX;
      else process.env.AUTH_RATE_LIMIT_MAX = previo;
    }
  });

  afterAll(async () => {
    if (prismaAislado) await prismaAislado.$disconnect();
  });

  const intentoLogin = () => request(appLimitada).post(`${BASE}/auth/login`).send({ email: 'nadie@test.local', password: 'Equivocada123' });
  const intentoRegistro = () => request(appLimitada).post(`${BASE}/auth/register-agencia`).send({});

  it('el tercer intento de login desde la misma IP responde 429 DEMASIADAS_SOLICITUDES', async () => {
    expect((await intentoLogin()).status).toBe(401);
    expect((await intentoLogin()).status).toBe(401);
    const res = await intentoLogin();
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('DEMASIADAS_SOLICITUDES');
    expect(typeof res.body.error.message).toBe('string');
    expect(res.body.data).toBeUndefined();
  });

  it('el registro tiene un contador propio, separado del de login', async () => {
    // El login ya agotó su contador (test anterior); el registro empieza de cero.
    expect((await intentoRegistro()).status).toBe(422);
    expect((await intentoRegistro()).status).toBe(422);
    const res = await intentoRegistro();
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('DEMASIADAS_SOLICITUDES');
  });

  it('el límite no alcanza a /auth/me ni a /health', async () => {
    const me = await request(appLimitada).get(`${BASE}/auth/me`);
    expect(me.status).toBe(401);
    const health = await request(appLimitada).get('/health');
    expect(health.status).toBe(200);
  });
});
