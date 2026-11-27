// Pruebas de integración de la matriz de autorización (sección 3 del plan; RN-01, RNF-02): recorre las 44 filas
// de tests/helpers/matriz.js con tokens reales de ADMIN_AGENCIA, AGENTE y SUPER_ADMIN. Los roles no permitidos
// reciben 403 FORBIDDEN (el SUPER_ADMIN en rutas de agencia, también 403) y los permitidos algo distinto de
// 401/403. Las escrituras permitidas usan ids inexistentes y bodies vacíos para no ensuciar los datos (el
// resultado esperado es 404 o 422). Además: sin token todo es 401, los roles no permitidos no producen efectos
// ni con ids y bodies válidos, y el aislamiento entre agencias en usuarios y plataforma.
//
// Cada describe parte de una BD limpia (limpiarBD + crearEscenario) en su propio beforeAll: las pruebas de la
// matriz no modifican datos, así que no hace falta repetirlo por cada una de las 132 combinaciones.
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const matriz = require('../helpers/matriz');
const { prisma } = require('../../src/config/prisma');
const { hoyISO } = require('../../src/utils/fechas');

const BASE = '/api/v1';
const ID_INEXISTENTE = 999999;
const ROLES = ['ADMIN_AGENCIA', 'AGENTE', 'SUPER_ADMIN'];

let esc;

const sumarDias = (iso, dias) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

const actorDe = (rol) => ({ ADMIN_AGENCIA: esc.agA.admin, AGENTE: esc.agA.agente, SUPER_ADMIN: esc.superAdmin })[rol];

const etiqueta = (fila) => `${fila.metodo.toUpperCase()} ${fila.ruta}`;
const rutaConIdInexistente = (ruta) => `${BASE}${ruta.replace(':id', ID_INEXISTENTE)}`;
const lanzar = (headers, metodo, ruta, body) => {
  const req = api[metodo](ruta).set(headers);
  return body === undefined ? req : req.send(body);
};
const cuerpoVacio = (metodo) => (['post', 'put', 'patch'].includes(metodo) ? {} : undefined);

// Foto de los conteos y de las filas clave, para comprobar que una petición bloqueada no modificó nada.
const foto = async () => ({
  planes: await prisma.plan.count(),
  agencias: await prisma.agencia.count(),
  suscripciones: await prisma.suscripcion.count(),
  usuarios: await prisma.usuario.count(),
  clientes: await prisma.cliente.count(),
  paquetes: await prisma.paquete.count(),
  salidas: await prisma.salida.count(),
  reservas: await prisma.reserva.count(),
  pagos: await prisma.pago.count(),
  claves: {
    agenciaA: (await prisma.agencia.findUnique({ where: { id: esc.agA.agencia.id } })).activa,
    estados: (await prisma.suscripcion.findMany({ orderBy: { id: 'asc' }, select: { id: true, estado: true } })),
    usuarios: (await prisma.usuario.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, nombre: true, rol: true, activo: true, tokenVersion: true, passwordHash: true },
    })),
    cliente: (await prisma.cliente.findUnique({ where: { id: esc.agA.cliente.id } })).nombres,
    paquete: (await prisma.paquete.findUnique({ where: { id: esc.agA.paquete.id } })).nombre,
    plan: (await prisma.plan.findMany({ orderBy: { id: 'asc' }, select: { id: true, nombre: true, maxUsuarios: true } })),
  },
});

const prepararEscenario = async () => {
  await limpiarBD();
  esc = await crearEscenario();
};

afterAll(async () => {
  await prisma.$disconnect();
});

// ---------------------------------------------------------------------------------------------
describe('estructura de la matriz de autorización', () => {
  beforeAll(prepararEscenario);

  it('tiene 44 filas, sin repetidas, con roles válidos', () => {
    expect(matriz).toHaveLength(44);
    const claves = matriz.map((f) => `${f.metodo} ${f.ruta}`);
    expect(new Set(claves).size).toBe(44);
    for (const f of matriz) {
      expect(['get', 'post', 'put', 'patch', 'delete']).toContain(f.metodo);
      expect(f.ruta.startsWith('/')).toBe(true);
      expect(f.roles.length).toBeGreaterThan(0);
      f.roles.forEach((r) => expect(ROLES).toContain(r));
    }
  });

  it('el SUPER_ADMIN solo está permitido en rutas fuera de la zona de agencia (y viceversa)', () => {
    for (const f of matriz) {
      if (f.agencia) {
        expect(f.roles).not.toContain('SUPER_ADMIN');
      } else if (f.roles.includes('SUPER_ADMIN')) {
        expect(f.roles.includes('ADMIN_AGENCIA') || f.roles.length === 1).toBe(true);
      }
    }
    const plataforma = matriz.filter((f) => !f.agencia && f.ruta !== '/auth/me' && f.ruta !== '/auth/password');
    plataforma.forEach((f) => expect(f.roles).toEqual(['SUPER_ADMIN']));
  });

  it('el AGENTE nunca puede en las rutas de solo administrador (usuarios, mi-agencia, escrituras de catálogo)', () => {
    const soloAdmin = matriz.filter((f) => f.agencia && !f.roles.includes('AGENTE'));
    expect(soloAdmin.length).toBeGreaterThan(0);
    soloAdmin.forEach((f) => expect(f.roles).toEqual(['ADMIN_AGENCIA']));
  });
});

// ---------------------------------------------------------------------------------------------
describe('rutas públicas (no están en la matriz)', () => {
  beforeAll(prepararEscenario);

  it.each(['/health', `${BASE}/health`, '/api-docs.json', '/api-docs/'])('GET %s no exige token', async (ruta) => {
    expect((await api.get(ruta)).status).toBe(200);
  });

  it('POST /auth/login y /auth/register-agencia no exigen token (con body vacío responden 422)', async () => {
    expect((await api.post(`${BASE}/auth/login`).send({})).status).toBe(422);
    expect((await api.post(`${BASE}/auth/register-agencia`).send({})).status).toBe(422);
  });
});

// ---------------------------------------------------------------------------------------------
describe('matriz sin token y con token inválido: 401 UNAUTHENTICATED en las 44 filas', () => {
  beforeAll(prepararEscenario);

  it.each(matriz.map((f) => [etiqueta(f), f]))('%s sin token responde 401 (no 404 ni 403)', async (_n, fila) => {
    const res = await lanzar({}, fila.metodo, rutaConIdInexistente(fila.ruta), cuerpoVacio(fila.metodo));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
    expect(res.body.data).toBeUndefined();
  });

  it.each(matriz.map((f) => [etiqueta(f), f]))('%s con token basura responde 401', async (_n, fila) => {
    const res = await lanzar(
      { Authorization: 'Bearer abc.def.ghi' },
      fila.metodo,
      rutaConIdInexistente(fila.ruta),
      cuerpoVacio(fila.metodo),
    );
    expect(res.status).toBe(401);
  });
});

// ---------------------------------------------------------------------------------------------
describe('matriz por rol: 3 roles × 44 filas', () => {
  let antes;

  beforeAll(async () => {
    await prepararEscenario();
    antes = await foto();
  });

  const casos = matriz.flatMap((fila) => ROLES.map((rol) => [`${etiqueta(fila)} como ${rol}`, fila, rol]));

  it.each(casos)('%s', async (_n, fila, rol) => {
    const res = await lanzar(
      headersDe(actorDe(rol)),
      fila.metodo,
      rutaConIdInexistente(fila.ruta),
      cuerpoVacio(fila.metodo),
    );

    if (fila.roles.includes(rol)) {
      // Permitido: pasa la cadena de seguridad. Con ids inexistentes y body vacío queda 200, 404 o 422.
      expect([200, 404, 422]).toContain(res.status);
    } else {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    }
  });

  it('el SUPER_ADMIN recibe 403 FORBIDDEN en todas las rutas de negocio de la matriz', async () => {
    const rutasDeAgencia = matriz.filter((f) => f.agencia);
    expect(rutasDeAgencia.length).toBeGreaterThan(0);
    for (const fila of rutasDeAgencia) {
      const res = await lanzar(
        headersDe(esc.superAdmin),
        fila.metodo,
        rutaConIdInexistente(fila.ruta),
        cuerpoVacio(fila.metodo),
      );
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    }
  });

  it('ninguna de las peticiones anteriores modificó datos', async () => {
    expect(await foto()).toEqual(antes);
  });
});

// ---------------------------------------------------------------------------------------------
describe('roles no permitidos no producen efectos ni con ids y bodies válidos', () => {
  let reservaId;
  let basicoId;
  let suscripcionAId;
  let antes;

  beforeAll(async () => {
    await prepararEscenario();
    const r = await api.post(`${BASE}/reservas`).set(headersDe(esc.agA.admin)).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '70000001', nombres: 'Pas', apellidos: 'Uno' }],
    });
    expect(r.status).toBe(201);
    reservaId = r.body.data.id;
    basicoId = (await prisma.plan.findUnique({ where: { nombre: 'Básico' } })).id;
    suscripcionAId = (await prisma.suscripcion.findFirst({ where: { agenciaId: esc.agA.agencia.id } })).id;
    antes = await foto();
  });

  // [metodo, ruta, body]: peticiones con ids reales y bodies válidos.
  const soloAdminAgencia = () => [
    ['delete', `/clientes/${esc.agA.cliente.id}`],
    ['post', '/paquetes', { nombre: 'Nuevo', destino: 'Lima', tipo: 'NACIONAL', duracionDias: 2, precioPersona: '100.00' }],
    ['put', `/paquetes/${esc.agA.paquete.id}`, { nombre: 'Hackeado' }],
    ['delete', `/paquetes/${esc.agA.paquete.id}`],
    ['post', `/paquetes/${esc.agA.paquete.id}/salidas`, {
      fechaSalida: sumarDias(hoyISO(), 90), fechaRegreso: sumarDias(hoyISO(), 97), cupoTotal: 5,
    }],
    ['put', `/salidas/${esc.agA.salida.id}`, { cupoTotal: 1 }],
    ['delete', `/salidas/${esc.agA.salida.id}`],
    ['get', '/usuarios'],
    ['post', '/usuarios', { nombre: 'Extra', email: 'extra@test.local', password: 'ClaveExtra123', rol: 'AGENTE' }],
    ['get', `/usuarios/${esc.agA.agente2.id}`],
    ['put', `/usuarios/${esc.agA.agente2.id}`, { activo: false, nombre: 'Hackeado' }],
    ['get', '/mi-agencia'],
  ];
  const comunAgencia = () => [
    ['get', '/clientes'],
    ['post', '/clientes', { documento: '99999999', nombres: 'X', apellidos: 'Y' }],
    ['put', `/clientes/${esc.agA.cliente.id}`, { nombres: 'Hackeado' }],
    ['get', '/paquetes'],
    ['get', '/salidas'],
    ['get', '/reservas'],
    ['post', '/reservas', {
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '70000009', nombres: 'Pas', apellidos: 'Nueve' }],
    }],
    ['put', `/reservas/${reservaId}`, { observaciones: 'Hackeada' }],
    ['patch', `/reservas/${reservaId}/estado`, { estado: 'CANCELADA' }],
    ['delete', `/reservas/${reservaId}`],
    ['get', `/reservas/${reservaId}/pagos`],
    ['post', `/reservas/${reservaId}/pagos`, { monto: '10.00', metodo: 'EFECTIVO' }],
    ['get', '/panel/resumen'],
  ];
  const plataforma = () => [
    ['get', '/planes'],
    ['post', '/planes', { nombre: 'Hackeado', precioMensual: '1.00', maxUsuarios: null, maxReservasMes: null, maxPaquetes: null }],
    ['put', `/planes/${basicoId}`, { maxUsuarios: 1 }],
    ['delete', `/planes/${basicoId}`],
    ['get', '/agencias'],
    ['post', '/agencias', {
      agencia: { nombre: 'Hackeada', ruc: '20999999999', email: 'h@test.local' },
      admin: { nombre: 'H', email: 'h@test.local', password: 'ClaveHack123' },
      suscripcion: { planId: basicoId },
    }],
    ['get', `/agencias/${esc.agA.agencia.id}`],
    ['put', `/agencias/${esc.agA.agencia.id}`, { activa: false }],
    ['post', `/agencias/${esc.agA.agencia.id}/suscripciones`, { planId: basicoId }],
    ['patch', `/suscripciones/${suscripcionAId}`, { estado: 'SUSPENDIDA' }],
    ['get', '/panel/plataforma'],
  ];

  const esperar403 = async (rol, peticiones) => {
    for (const [metodo, ruta, body] of peticiones) {
      const res = await lanzar(headersDe(actorDe(rol)), metodo, `${BASE}${ruta}`, body);
      expect([rol, metodo, ruta, res.status]).toEqual([rol, metodo, ruta, 403]);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    }
  };

  it('AGENTE: rutas de solo administrador y de plataforma responden 403 y no cambian nada', async () => {
    await esperar403('AGENTE', [...soloAdminAgencia(), ...plataforma()]);
    expect(await foto()).toEqual(antes);
  });

  it('ADMIN_AGENCIA: rutas de plataforma responden 403 y no cambian nada', async () => {
    await esperar403('ADMIN_AGENCIA', plataforma());
    expect(await foto()).toEqual(antes);
  });

  it('SUPER_ADMIN: rutas de agencia (administrador y comunes) responden 403 y no cambian nada', async () => {
    await esperar403('SUPER_ADMIN', [...soloAdminAgencia(), ...comunAgencia()]);
    expect(await foto()).toEqual(antes);
  });

  it('la autorización se evalúa antes que la validación: un body inválido de un rol no permitido es 403, no 422', async () => {
    const agente = await api.post(`${BASE}/paquetes`).set(headersDe(esc.agA.agente)).send({ basura: true });
    expect(agente.status).toBe(403);
    const admin = await api.post(`${BASE}/planes`).set(headersDe(esc.agA.admin)).send({ basura: true });
    expect(admin.status).toBe(403);
    const superAdmin = await api.post(`${BASE}/clientes`).set(headersDe(esc.superAdmin)).send({ basura: true });
    expect(superAdmin.status).toBe(403);
  });

  it('la autorización se evalúa antes que la existencia del recurso: un id inexistente es 403 para un rol no permitido', async () => {
    const res = await api.delete(`${BASE}/paquetes/${ID_INEXISTENTE}`).set(headersDe(esc.agA.agente));
    expect(res.status).toBe(403);
  });

  it('el AGENTE sí puede lo suyo: crear clientes y reservas y consultar el panel', async () => {
    const h = headersDe(esc.agA.agente);
    const cliente = await api.post(`${BASE}/clientes`).set(h).send({ documento: '88888888', nombres: 'Por', apellidos: 'Agente' });
    expect(cliente.status).toBe(201);
    expect((await api.get(`${BASE}/panel/resumen`).set(h)).status).toBe(200);
    expect((await api.get(`${BASE}/paquetes`).set(h)).status).toBe(200);
    expect((await api.get(`${BASE}/salidas`).set(h)).status).toBe(200);
    const reserva = await api.post(`${BASE}/reservas`).set(h).send({
      clienteId: cliente.body.data.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '70000010', nombres: 'Pas', apellidos: 'Diez' }],
    });
    expect(reserva.status).toBe(201);
  });
});

// ---------------------------------------------------------------------------------------------
describe('aislamiento entre agencias en usuarios y plataforma (RN-01)', () => {
  beforeAll(prepararEscenario);

  it('un admin no ve ni modifica usuarios de otra agencia (404) en ambos sentidos', async () => {
    const hA = headersDe(esc.agA.admin);
    const hB = headersDe(esc.agB.admin);

    expect((await api.get(`${BASE}/usuarios/${esc.agB.admin.id}`).set(hA)).status).toBe(404);
    expect((await api.get(`${BASE}/usuarios/${esc.agA.agente.id}`).set(hB)).status).toBe(404);
    const putA = await api.put(`${BASE}/usuarios/${esc.agB.admin.id}`).set(hA).send({ nombre: 'Hackeado' });
    expect(putA.status).toBe(404);
    const putB = await api.put(`${BASE}/usuarios/${esc.agA.agente.id}`).set(hB).send({ nombre: 'Hackeado' });
    expect(putB.status).toBe(404);

    const nombres = (await prisma.usuario.findMany({ select: { nombre: true } })).map((u) => u.nombre);
    expect(nombres).not.toContain('Hackeado');
  });

  it('el listado de usuarios de cada admin contiene solo a su agencia', async () => {
    const a = await api.get(`${BASE}/usuarios`).set(headersDe(esc.agA.admin));
    const b = await api.get(`${BASE}/usuarios`).set(headersDe(esc.agB.admin));
    expect(a.body.data.every((u) => u.agenciaId === esc.agA.agencia.id)).toBe(true);
    expect(b.body.data.every((u) => u.agenciaId === esc.agB.agencia.id)).toBe(true);
    const idsA = new Set(a.body.data.map((u) => u.id));
    expect(b.body.data.some((u) => idsA.has(u.id))).toBe(false);
    expect([...idsA]).not.toContain(esc.superAdmin.id);
  });

  it('un body con agenciaId ajeno no permite crear usuarios en otra agencia', async () => {
    const res = await api.post(`${BASE}/usuarios`).set(headersDe(esc.agA.admin)).send({
      nombre: 'Intruso', email: 'intruso@test.local', password: 'ClaveIntruso1', rol: 'AGENTE', agenciaId: esc.agB.agencia.id,
    });
    expect(res.status).toBe(422);
    expect(await prisma.usuario.count({ where: { email: 'intruso@test.local' } })).toBe(0);
  });

  it('GET /mi-agencia devuelve siempre la agencia del token', async () => {
    const a = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agA.admin));
    const b = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agB.admin));
    expect(a.body.data.agencia.id).toBe(esc.agA.agencia.id);
    expect(b.body.data.agencia.id).toBe(esc.agB.agencia.id);
    expect(a.body.data.suscripcion.agenciaId).toBe(esc.agA.agencia.id);
    expect(b.body.data.suscripcion.agenciaId).toBe(esc.agB.agencia.id);
    // Un parámetro de consulta no cambia de agencia.
    const manipulada = await api
      .get(`${BASE}/mi-agencia?agenciaId=${esc.agB.agencia.id}`)
      .set(headersDe(esc.agA.admin));
    expect([200, 422]).toContain(manipulada.status);
    if (manipulada.status === 200) expect(manipulada.body.data.agencia.id).toBe(esc.agA.agencia.id);
  });

  it('las agencias no acceden a la plataforma, ni siquiera a su propio registro', async () => {
    for (const [ag, admin] of [[esc.agA, esc.agA.admin], [esc.agB, esc.agB.admin]]) {
      const h = headersDe(admin);
      expect((await api.get(`${BASE}/agencias/${ag.agencia.id}`).set(h)).status).toBe(403);
      expect((await api.get(`${BASE}/agencias`).set(h)).status).toBe(403);
      expect((await api.get(`${BASE}/planes`).set(h)).status).toBe(403);
      expect((await api.get(`${BASE}/panel/plataforma`).set(h)).status).toBe(403);
    }
  });

  it('el SUPER_ADMIN ve cada agencia con su propio consumo y suscripción', async () => {
    const h = headersDe(esc.superAdmin);
    const a = await api.get(`${BASE}/agencias/${esc.agA.agencia.id}`).set(h);
    const b = await api.get(`${BASE}/agencias/${esc.agB.agencia.id}`).set(h);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(a.body.data.consumo.usuarios.usados).toBe(3);
    expect(b.body.data.consumo.usuarios.usados).toBe(1);
    expect(a.body.data.suscripciones.every((s) => s.agenciaId === esc.agA.agencia.id)).toBe(true);
    expect(b.body.data.suscripciones.every((s) => s.agenciaId === esc.agB.agencia.id)).toBe(true);
  });

  it('una suscripción de una agencia no se puede modificar desde un token de agencia', async () => {
    const subB = await prisma.suscripcion.findFirst({ where: { agenciaId: esc.agB.agencia.id } });
    const res = await api
      .patch(`${BASE}/suscripciones/${subB.id}`)
      .set(headersDe(esc.agA.admin))
      .send({ estado: 'SUSPENDIDA' });
    expect(res.status).toBe(403);
    expect((await prisma.suscripcion.findUnique({ where: { id: subB.id } })).estado).toBe('ACTIVA');
  });

  it('suspender a A no afecta a las escrituras de B', async () => {
    const subA = await prisma.suscripcion.findFirst({ where: { agenciaId: esc.agA.agencia.id } });
    const res = await api
      .patch(`${BASE}/suscripciones/${subA.id}`)
      .set(headersDe(esc.superAdmin))
      .send({ estado: 'SUSPENDIDA' });
    expect(res.status).toBe(200);
    const deA = await api.post(`${BASE}/clientes`).set(headersDe(esc.agA.admin)).send({ documento: '31313131', nombres: 'A', apellidos: 'B' });
    expect(deA.status).toBe(403);
    const deB = await api.post(`${BASE}/clientes`).set(headersDe(esc.agB.admin)).send({ documento: '31313131', nombres: 'A', apellidos: 'B' });
    expect(deB.status).toBe(201);
  });
});
