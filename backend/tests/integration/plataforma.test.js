// Pruebas de integración de la plataforma (SUPER_ADMIN) y de la vigencia (RN-04): planes, agencias,
// suscripciones (renovar conserva los días, suspender, reactivar), "Mi agencia" (RF-08), panel de plataforma
// (D14) y el efecto de cada estado de suscripción o de agencia sobre las escrituras de la agencia (403) y
// sus lecturas (200). RN-01: las agencias no acceden a la plataforma y el SUPER_ADMIN no accede a las agencias.
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario, PASSWORD_PRUEBA } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const { hoyISO, aFechaDB } = require('../../src/utils/fechas');

const BASE = '/api/v1';
let esc;
let hSuper; // cabeceras del SUPER_ADMIN

const sumarDias = (iso, dias) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

const planPorNombre = (nombre) => prisma.plan.findUnique({ where: { nombre } });
const suscripcionActivaDe = (agenciaId) => prisma.suscripcion.findFirst({ where: { agenciaId, estado: 'ACTIVA' } });
const suscripcionesDe = (agenciaId) => prisma.suscripcion.findMany({ where: { agenciaId }, orderBy: { id: 'asc' } });
const fijarFechas = (agenciaId, inicioDias, finDias) =>
  prisma.suscripcion.updateMany({
    where: { agenciaId },
    data: { fechaInicio: aFechaDB(sumarDias(hoyISO(), inicioDias)), fechaFin: aFechaDB(sumarDias(hoyISO(), finDias)) },
  });

const clienteNuevo = (documento = '55555555') => ({ documento, nombres: 'Nuevo', apellidos: 'Cliente' });
const planNuevo = (extra = {}) => ({
  nombre: 'Premium',
  precioMensual: '199.00',
  maxUsuarios: 20,
  maxReservasMes: null,
  maxPaquetes: 100,
  ...extra,
});
const agenciaNueva = (planId, extra = {}) => ({
  agencia: { nombre: 'Agencia C', ruc: '20333333333', email: 'contacto.c@test.local', telefono: '999000111' },
  admin: { nombre: 'Admin C', email: 'admin.c@test.local', password: 'ClaveAdminC123' },
  suscripcion: { planId },
  ...extra,
});

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
  hSuper = headersDe(esc.superAdmin);
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ===========================================================================================
// Planes
// ===========================================================================================
describe('Planes (SUPER_ADMIN)', () => {
  it.each([
    ['ADMIN_AGENCIA', (e) => e.agA.admin],
    ['AGENTE', (e) => e.agA.agente],
  ])('%s recibe 403 FORBIDDEN en todas las rutas de planes y no se crea nada', async (_rol, quien) => {
    const hh = headersDe(quien(esc));
    const profesional = await planPorNombre('Profesional');
    const respuestas = [
      await api.get(`${BASE}/planes`).set(hh),
      await api.post(`${BASE}/planes`).set(hh).send(planNuevo()),
      await api.get(`${BASE}/planes/${profesional.id}`).set(hh),
      await api.put(`${BASE}/planes/${profesional.id}`).set(hh).send({ maxUsuarios: 999 }),
      await api.delete(`${BASE}/planes/${profesional.id}`).set(hh),
    ];
    for (const res of respuestas) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    }
    expect(await prisma.plan.count()).toBe(2);
    expect((await planPorNombre('Profesional')).maxUsuarios).toBe(10);
  });

  it('sin token responde 401', async () => {
    expect((await api.get(`${BASE}/planes`)).status).toBe(401);
  });

  it('POST /planes crea un plan (201) con límites y null = ilimitado', async () => {
    const res = await api.post(`${BASE}/planes`).set(hSuper).send(planNuevo());
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        nombre: 'Premium',
        precioMensual: '199.00',
        maxUsuarios: 20,
        maxReservasMes: null,
        maxPaquetes: 100,
        activo: true,
      }),
    );
  });

  it('POST /planes acepta activo: false', async () => {
    const res = await api.post(`${BASE}/planes`).set(hSuper).send(planNuevo({ activo: false }));
    expect(res.status).toBe(201);
    expect(res.body.data.activo).toBe(false);
  });

  it('PLAN_DUPLICADO: crear un plan con un nombre existente responde 409', async () => {
    const res = await api.post(`${BASE}/planes`).set(hSuper).send(planNuevo({ nombre: 'Profesional' }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PLAN_DUPLICADO');
    expect(await prisma.plan.count()).toBe(2);
  });

  it.each([
    ['sin maxReservasMes (los límites son obligatorios; null = ilimitado)', () => { const p = planNuevo(); delete p.maxReservasMes; return p; }],
    ['maxUsuarios 0', () => planNuevo({ maxUsuarios: 0 })],
    ['maxPaquetes negativo', () => planNuevo({ maxPaquetes: -1 })],
    ['maxUsuarios decimal', () => planNuevo({ maxUsuarios: 1.5 })],
    ['precio 0', () => planNuevo({ precioMensual: '0' })],
    ['precio con 3 decimales', () => planNuevo({ precioMensual: '10.123' })],
    ['precio sobre el máximo', () => planNuevo({ precioMensual: '100000000.00' })],
    ['nombre vacío', () => planNuevo({ nombre: ' ' })],
    ['campo extra', () => planNuevo({ gratis: true })],
  ])('POST /planes con %s responde 422', async (_n, fabricar) => {
    const res = await api.post(`${BASE}/planes`).set(hSuper).send(fabricar());
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await prisma.plan.count()).toBe(2);
  });

  it('GET /planes lista ordenado por precio ascendente y filtra por activo', async () => {
    await api.post(`${BASE}/planes`).set(hSuper).send(planNuevo({ activo: false }));
    const todos = await api.get(`${BASE}/planes`).set(hSuper);
    expect(todos.status).toBe(200);
    expect(todos.body.data.map((p) => p.nombre)).toEqual(['Básico', 'Profesional', 'Premium']);
    expect(todos.body.meta).toEqual({ page: 1, limit: 10, total: 3, totalPages: 1 });

    const inactivos = await api.get(`${BASE}/planes?activo=false`).set(hSuper);
    expect(inactivos.body.data.map((p) => p.nombre)).toEqual(['Premium']);
    const activos = await api.get(`${BASE}/planes?activo=true&limit=1&page=2`).set(hSuper);
    expect(activos.body.data.map((p) => p.nombre)).toEqual(['Profesional']);
    expect((await api.get(`${BASE}/planes?foo=1`).set(hSuper)).status).toBe(422);
  });

  it('GET /planes/:id devuelve el plan y cuántas agencias lo tienen activo', async () => {
    const profesional = await planPorNombre('Profesional');
    const basico = await planPorNombre('Básico');
    const p = await api.get(`${BASE}/planes/${profesional.id}`).set(hSuper);
    expect(p.status).toBe(200);
    expect(p.body.data).toEqual(
      expect.objectContaining({ nombre: 'Profesional', precioMensual: '99.00', agenciasConSuscripcionActiva: 2 }),
    );
    const b = await api.get(`${BASE}/planes/${basico.id}`).set(hSuper);
    expect(b.body.data.agenciasConSuscripcionActiva).toBe(0);
  });

  it('GET /planes/:id inexistente responde 404 y un id inválido 400', async () => {
    expect((await api.get(`${BASE}/planes/999999`).set(hSuper)).status).toBe(404);
    const malo = await api.get(`${BASE}/planes/abc`).set(hSuper);
    expect(malo.status).toBe(400);
    expect(malo.body.error.code).toBe('INVALID_ID');
  });

  it('PUT /planes/:id edita parcialmente (también null = ilimitado)', async () => {
    const basico = await planPorNombre('Básico');
    const res = await api
      .put(`${BASE}/planes/${basico.id}`)
      .set(hSuper)
      .send({ precioMensual: '59.50', maxUsuarios: null, activo: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ id: basico.id, precioMensual: '59.50', maxUsuarios: null, maxPaquetes: 10, activo: false }),
    );
  });

  it('PUT /planes/:id puede bajar un límite por debajo del uso actual (solo impide nuevas altas)', async () => {
    const profesional = await planPorNombre('Profesional');
    const res = await api.put(`${BASE}/planes/${profesional.id}`).set(hSuper).send({ maxUsuarios: 1 });
    expect(res.status).toBe(200);
    // A conserva sus 3 usuarios, pero no puede crear más.
    const lista = await api.get(`${BASE}/usuarios`).set(headersDe(esc.agA.admin));
    expect(lista.body.data).toHaveLength(3);
    const alta = await api.post(`${BASE}/usuarios`).set(headersDe(esc.agA.admin)).send({
      nombre: 'Extra', email: 'extra@test.local', password: 'ClaveExtra123', rol: 'AGENTE',
    });
    expect(alta.status).toBe(409);
    expect(alta.body.error.code).toBe('LIMITE_PLAN');
  });

  it('PUT /planes/:id: PLAN_DUPLICADO al renombrar con un nombre ajeno, y permite repetir el propio', async () => {
    const basico = await planPorNombre('Básico');
    const dup = await api.put(`${BASE}/planes/${basico.id}`).set(hSuper).send({ nombre: 'Profesional' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('PLAN_DUPLICADO');
    const propio = await api.put(`${BASE}/planes/${basico.id}`).set(hSuper).send({ nombre: 'Básico', maxPaquetes: 11 });
    expect(propio.status).toBe(200);
    expect(propio.body.data.maxPaquetes).toBe(11);
  });

  it('PUT /planes/:id con body vacío o campos extra responde 422; inexistente 404', async () => {
    const basico = await planPorNombre('Básico');
    expect((await api.put(`${BASE}/planes/${basico.id}`).set(hSuper).send({})).status).toBe(422);
    expect((await api.put(`${BASE}/planes/${basico.id}`).set(hSuper).send({ id: 99 })).status).toBe(422);
    expect((await api.put(`${BASE}/planes/999999`).set(hSuper).send({ maxUsuarios: 5 })).status).toBe(404);
  });

  it('DELETE /planes/:id: PLAN_EN_USO si tiene suscripciones; 204 si no; luego 404', async () => {
    const profesional = await planPorNombre('Profesional');
    const enUso = await api.delete(`${BASE}/planes/${profesional.id}`).set(hSuper);
    expect(enUso.status).toBe(409);
    expect(enUso.body.error.code).toBe('PLAN_EN_USO');
    expect(await planPorNombre('Profesional')).not.toBeNull();

    const basico = await planPorNombre('Básico');
    const ok = await api.delete(`${BASE}/planes/${basico.id}`).set(hSuper);
    expect(ok.status).toBe(204);
    expect(await planPorNombre('Básico')).toBeNull();
    expect((await api.delete(`${BASE}/planes/${basico.id}`).set(hSuper)).status).toBe(404);
  });

  it('PLAN_EN_USO también aplica cuando solo hay suscripciones históricas (VENCIDA o SUSPENDIDA)', async () => {
    await prisma.suscripcion.updateMany({ where: { agenciaId: esc.agA.agencia.id }, data: { estado: 'VENCIDA' } });
    await prisma.suscripcion.updateMany({ where: { agenciaId: esc.agB.agencia.id }, data: { estado: 'SUSPENDIDA' } });
    const profesional = await planPorNombre('Profesional');
    const res = await api.delete(`${BASE}/planes/${profesional.id}`).set(hSuper);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PLAN_EN_USO');
  });
});

// ===========================================================================================
// Agencias
// ===========================================================================================
describe('Agencias (SUPER_ADMIN)', () => {
  it.each([
    ['ADMIN_AGENCIA', (e) => e.agA.admin],
    ['AGENTE', (e) => e.agA.agente],
  ])('%s recibe 403 en las rutas de agencias y suscripciones (aunque sea su propia agencia)', async (_rol, quien) => {
    const hh = headersDe(quien(esc));
    const idPropio = esc.agA.agencia.id;
    const sub = await suscripcionActivaDe(idPropio);
    const respuestas = [
      await api.get(`${BASE}/agencias`).set(hh),
      await api.get(`${BASE}/agencias/${idPropio}`).set(hh),
      await api.put(`${BASE}/agencias/${idPropio}`).set(hh).send({ activa: false }),
      await api.post(`${BASE}/agencias`).set(hh).send(agenciaNueva(1)),
      await api.post(`${BASE}/agencias/${idPropio}/suscripciones`).set(hh).send({ planId: 1 }),
      await api.patch(`${BASE}/suscripciones/${sub.id}`).set(hh).send({ estado: 'SUSPENDIDA' }),
    ];
    for (const res of respuestas) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    expect((await prisma.agencia.findUnique({ where: { id: idPropio } })).activa).toBe(true);
    expect((await suscripcionActivaDe(idPropio)).id).toBe(sub.id);
    expect(await prisma.agencia.count()).toBe(2);
  });

  it('GET /agencias lista con suscripcionActual y usuariosActivos, ordenado por nombre', async () => {
    const res = await api.get(`${BASE}/agencias`).set(hSuper);
    expect(res.status).toBe(200);
    expect(res.body.data.map((a) => a.nombre)).toEqual(['Agencia A', 'Agencia B']);
    expect(res.body.meta.total).toBe(2);

    const [a, b] = res.body.data;
    expect(a.id).toBe(esc.agA.agencia.id);
    expect(a.usuariosActivos).toBe(3);
    expect(b.usuariosActivos).toBe(1);
    for (const ag of res.body.data) {
      expect(ag.suscripcionActual).toEqual(
        expect.objectContaining({
          agenciaId: ag.id,
          estado: 'ACTIVA',
          fechaInicio: hoyISO(),
          fechaFin: sumarDias(hoyISO(), 30),
          vigente: true,
        }),
      );
      expect(ag.suscripcionActual.plan).toEqual(
        expect.objectContaining({ nombre: 'Profesional', precioMensual: '99.00', maxUsuarios: 10, maxReservasMes: 300, maxPaquetes: 50 }),
      );
    }
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenVersion/);
  });

  it('GET /agencias filtra por q (nombre, RUC o email) y por activa', async () => {
    const porRuc = await api.get(`${BASE}/agencias?q=${esc.agB.agencia.ruc}`).set(hSuper);
    expect(porRuc.body.data.map((a) => a.id)).toEqual([esc.agB.agencia.id]);
    const porNombre = await api.get(`${BASE}/agencias?q=${encodeURIComponent('Agencia A')}`).set(hSuper);
    expect(porNombre.body.data.map((a) => a.id)).toEqual([esc.agA.agencia.id]);
    const porEmail = await api.get(`${BASE}/agencias?q=${encodeURIComponent('contacto.b@')}`).set(hSuper);
    expect(porEmail.body.data.map((a) => a.id)).toEqual([esc.agB.agencia.id]);

    await prisma.agencia.update({ where: { id: esc.agB.agencia.id }, data: { activa: false } });
    const inactivas = await api.get(`${BASE}/agencias?activa=false`).set(hSuper);
    expect(inactivas.body.data.map((a) => a.id)).toEqual([esc.agB.agencia.id]);
    const activas = await api.get(`${BASE}/agencias?activa=true`).set(hSuper);
    expect(activas.body.data.map((a) => a.id)).toEqual([esc.agA.agencia.id]);

    expect((await api.get(`${BASE}/agencias?activa=quizas`).set(hSuper)).status).toBe(422);
    expect((await api.get(`${BASE}/agencias?limit=1`).set(hSuper)).body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
  });

  it('GET /agencias/:id devuelve el detalle con suscripciones y consumo del plan', async () => {
    const res = await api.get(`${BASE}/agencias/${esc.agA.agencia.id}`).set(hSuper);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ id: esc.agA.agencia.id, nombre: 'Agencia A', ruc: '20111111111', activa: true }),
    );
    expect(res.body.data.suscripciones).toHaveLength(1);
    expect(res.body.data.suscripciones[0].vigente).toBe(true);
    expect(res.body.data.consumo).toEqual({
      usuarios: { usados: 3, limite: 10 },
      reservasMes: { usados: 0, limite: 300 },
      paquetes: { usados: 1, limite: 50 },
    });
  });

  it('el consumo refleja las reservas del mes y es propio de cada agencia', async () => {
    const r = await api.post(`${BASE}/reservas`).set(headersDe(esc.agA.admin)).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '70000001', nombres: 'Pas', apellidos: 'Uno' }],
    });
    expect(r.status).toBe(201);
    const a = await api.get(`${BASE}/agencias/${esc.agA.agencia.id}`).set(hSuper);
    const b = await api.get(`${BASE}/agencias/${esc.agB.agencia.id}`).set(hSuper);
    expect(a.body.data.consumo.reservasMes.usados).toBe(1);
    expect(b.body.data.consumo.reservasMes.usados).toBe(0);
    expect(b.body.data.consumo.usuarios.usados).toBe(1);
  });

  it('GET /agencias/:id inexistente responde 404; id inválido 400', async () => {
    expect((await api.get(`${BASE}/agencias/999999`).set(hSuper)).status).toBe(404);
    expect((await api.get(`${BASE}/agencias/abc`).set(hSuper)).status).toBe(400);
  });

  it('PUT /agencias/:id edita nombre, email y teléfono (el RUC no se edita)', async () => {
    const res = await api
      .put(`${BASE}/agencias/${esc.agA.agencia.id}`)
      .set(hSuper)
      .send({ nombre: 'Agencia A Renombrada', email: 'nuevo@test.local', telefono: '999111222' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        id: esc.agA.agencia.id,
        nombre: 'Agencia A Renombrada',
        email: 'nuevo@test.local',
        telefono: '999111222',
        ruc: '20111111111',
      }),
    );
    expect(res.body.data.suscripcionActual.vigente).toBe(true);

    const sinTelefono = await api.put(`${BASE}/agencias/${esc.agA.agencia.id}`).set(hSuper).send({ telefono: null });
    expect(sinTelefono.status).toBe(200);
    expect(sinTelefono.body.data.telefono).toBeNull();
  });

  it.each([
    ['ruc', { ruc: '20999999999' }],
    ['body vacío', {}],
    ['activa no booleano', { activa: 'no' }],
    ['email inválido', { email: 'x' }],
    ['campo extra', { suscripcion: 1 }],
  ])('PUT /agencias/:id con %s responde 422 y no modifica la agencia', async (_n, body) => {
    const res = await api.put(`${BASE}/agencias/${esc.agA.agencia.id}`).set(hSuper).send(body);
    expect(res.status).toBe(422);
    const fila = await prisma.agencia.findUnique({ where: { id: esc.agA.agencia.id } });
    expect(fila.ruc).toBe('20111111111');
    expect(fila.activa).toBe(true);
  });

  it('PUT /agencias/:id inexistente responde 404', async () => {
    expect((await api.put(`${BASE}/agencias/999999`).set(hSuper).send({ nombre: 'X' })).status).toBe(404);
  });

  describe('POST /agencias (alta por el SUPER_ADMIN)', () => {
    it('crea agencia + admin + suscripción con plan y días a elección (201, sin token)', async () => {
      const basico = await planPorNombre('Básico');
      const res = await api
        .post(`${BASE}/agencias`)
        .set(hSuper)
        .send(agenciaNueva(basico.id, { suscripcion: { planId: basico.id, dias: 60 } }));
      expect(res.status).toBe(201);

      const { agencia, admin, suscripcion } = res.body.data;
      expect(res.body.data.token).toBeUndefined();
      expect(agencia).toEqual(expect.objectContaining({ nombre: 'Agencia C', ruc: '20333333333', activa: true }));
      expect(admin).toEqual(
        expect.objectContaining({ agenciaId: agencia.id, rol: 'ADMIN_AGENCIA', email: 'admin.c@test.local', activo: true }),
      );
      expect(suscripcion).toEqual(
        expect.objectContaining({
          agenciaId: agencia.id,
          estado: 'ACTIVA',
          fechaInicio: hoyISO(),
          fechaFin: sumarDias(hoyISO(), 60),
          vigente: true,
        }),
      );
      expect(suscripcion.plan.nombre).toBe('Básico');
      expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|tokenVersion/);

      // El admin recién creado puede entrar y operar en su agencia (y solo en ella).
      const ingreso = await api.post(`${BASE}/auth/login`).send({ email: 'admin.c@test.local', password: 'ClaveAdminC123' });
      expect(ingreso.status).toBe(200);
      const hC = { Authorization: `Bearer ${ingreso.body.data.token}` };
      const cliente = await api.post(`${BASE}/clientes`).set(hC).send(clienteNuevo());
      expect(cliente.status).toBe(201);
      expect(cliente.body.data.agenciaId).toBe(agencia.id);
    });

    it('sin días usa 30 por defecto', async () => {
      const basico = await planPorNombre('Básico');
      const res = await api.post(`${BASE}/agencias`).set(hSuper).send(agenciaNueva(basico.id));
      expect(res.status).toBe(201);
      expect(res.body.data.suscripcion.fechaFin).toBe(sumarDias(hoyISO(), 30));
    });

    it('plan inexistente responde 404 y plan inactivo 409 PLAN_INACTIVO, sin crear nada', async () => {
      const basico = await planPorNombre('Básico');
      expect((await api.post(`${BASE}/agencias`).set(hSuper).send(agenciaNueva(999999))).status).toBe(404);
      await prisma.plan.update({ where: { id: basico.id }, data: { activo: false } });
      const inactivo = await api.post(`${BASE}/agencias`).set(hSuper).send(agenciaNueva(basico.id));
      expect(inactivo.status).toBe(409);
      expect(inactivo.body.error.code).toBe('PLAN_INACTIVO');
      expect(await prisma.agencia.count()).toBe(2);
      expect(await prisma.usuario.count()).toBe(5);
    });

    it('RUC duplicado responde 409 RUC_DUPLICADO y email duplicado 409 EMAIL_DUPLICADO, sin crear nada', async () => {
      const basico = await planPorNombre('Básico');
      const ruc = await api.post(`${BASE}/agencias`).set(hSuper).send(
        agenciaNueva(basico.id, { agencia: { nombre: 'X', ruc: esc.agA.agencia.ruc, email: 'x@test.local' } }),
      );
      expect(ruc.status).toBe(409);
      expect(ruc.body.error.code).toBe('RUC_DUPLICADO');

      const email = await api.post(`${BASE}/agencias`).set(hSuper).send(
        agenciaNueva(basico.id, { admin: { nombre: 'X', email: esc.agB.admin.email.toUpperCase(), password: 'ClaveAdminC123' } }),
      );
      expect(email.status).toBe(409);
      expect(email.body.error.code).toBe('EMAIL_DUPLICADO');

      expect(await prisma.agencia.count()).toBe(2);
      expect(await prisma.suscripcion.count()).toBe(2);
      expect(await prisma.usuario.count()).toBe(5);
    });

    it.each([
      ['sin suscripcion', (id) => { const b = agenciaNueva(id); delete b.suscripcion; return b; }],
      ['planId no numérico', () => agenciaNueva('x')],
      ['dias = 0', (id) => agenciaNueva(id, { suscripcion: { planId: id, dias: 0 } })],
      ['dias = 367', (id) => agenciaNueva(id, { suscripcion: { planId: id, dias: 367 } })],
      ['dias decimal', (id) => agenciaNueva(id, { suscripcion: { planId: id, dias: 1.5 } })],
      ['contraseña débil', (id) => agenciaNueva(id, { admin: { nombre: 'X', email: 'x@test.local', password: 'abc' } })],
      ['RUC inválido', (id) => agenciaNueva(id, { agencia: { nombre: 'X', ruc: '123', email: 'x@test.local' } })],
      ['campo extra en la raíz', (id) => agenciaNueva(id, { activa: true })],
    ])('con %s responde 422 y no crea nada', async (_n, fabricar) => {
      const basico = await planPorNombre('Básico');
      const res = await api.post(`${BASE}/agencias`).set(hSuper).send(fabricar(basico.id));
      expect(res.status).toBe(422);
      expect(await prisma.agencia.count()).toBe(2);
    });
  });
});

// ===========================================================================================
// Suscripciones
// ===========================================================================================
describe('Suscripciones (SUPER_ADMIN)', () => {
  const renovar = (agenciaId, body) => api.post(`${BASE}/agencias/${agenciaId}/suscripciones`).set(hSuper).send(body);
  const cambiar = (id, estado) => api.patch(`${BASE}/suscripciones/${id}`).set(hSuper).send({ estado });

  describe('POST /agencias/:id/suscripciones (asignar o renovar)', () => {
    it('renovar con una vigente conserva los días que quedan; la anterior pasa a VENCIDA', async () => {
      const idA = esc.agA.agencia.id;
      const anterior = await suscripcionActivaDe(idA); // vence en hoy + 30
      const basico = await planPorNombre('Básico');

      const res = await renovar(idA, { planId: basico.id, dias: 10 });
      expect(res.status).toBe(201);
      expect(res.body.data).toEqual(
        expect.objectContaining({
          agenciaId: idA,
          estado: 'ACTIVA',
          fechaInicio: hoyISO(),
          fechaFin: sumarDias(hoyISO(), 40),
          vigente: true,
        }),
      );
      expect(res.body.data.plan.nombre).toBe('Básico');
      expect(res.body.data.id).not.toBe(anterior.id);

      const todas = await suscripcionesDe(idA);
      expect(todas).toHaveLength(2);
      expect(todas.filter((s) => s.estado === 'ACTIVA')).toHaveLength(1);
      expect((await prisma.suscripcion.findUnique({ where: { id: anterior.id } })).estado).toBe('VENCIDA');
    });

    it('sin días renueva por 30 y el cambio de plan rige de inmediato (RN-05 usa el plan nuevo)', async () => {
      const idA = esc.agA.agencia.id;
      const basico = await planPorNombre('Básico'); // maxUsuarios 3
      const res = await renovar(idA, { planId: basico.id });
      expect(res.status).toBe(201);
      expect(res.body.data.fechaFin).toBe(sumarDias(hoyISO(), 60));

      const alta = await api.post(`${BASE}/usuarios`).set(headersDe(esc.agA.admin)).send({
        nombre: 'Extra', email: 'extra@test.local', password: 'ClaveExtra123', rol: 'AGENTE',
      });
      expect(alta.status).toBe(409);
      expect(alta.body.error.code).toBe('LIMITE_PLAN');
      expect(alta.body.error.details).toEqual({ recurso: 'usuarios', limite: 3, usados: 3 });
    });

    it('renovar una ACTIVA vencida por fecha empieza desde hoy (no conserva días)', async () => {
      const idA = esc.agA.agencia.id;
      await fijarFechas(idA, -40, -1);
      const profesional = await planPorNombre('Profesional');
      const res = await renovar(idA, { planId: profesional.id });
      expect(res.status).toBe(201);
      expect(res.body.data.fechaInicio).toBe(hoyISO());
      expect(res.body.data.fechaFin).toBe(sumarDias(hoyISO(), 30));
      expect(res.body.data.vigente).toBe(true);
      expect((await suscripcionesDe(idA)).filter((s) => s.estado === 'VENCIDA')).toHaveLength(1);
    });

    it('renovar una agencia con la suscripción SUSPENDIDA crea una ACTIVA nueva y conserva la suspendida', async () => {
      const idA = esc.agA.agencia.id;
      const previa = await suscripcionActivaDe(idA);
      expect((await cambiar(previa.id, 'SUSPENDIDA')).status).toBe(200);
      const profesional = await planPorNombre('Profesional');
      const res = await renovar(idA, { planId: profesional.id });
      expect(res.status).toBe(201);
      expect(res.body.data.fechaFin).toBe(sumarDias(hoyISO(), 30));
      expect((await prisma.suscripcion.findUnique({ where: { id: previa.id } })).estado).toBe('SUSPENDIDA');
      // La agencia vuelve a poder escribir.
      const cliente = await api.post(`${BASE}/clientes`).set(headersDe(esc.agA.admin)).send(clienteNuevo());
      expect(cliente.status).toBe(201);
    });

    it('un agencia sin suscripciones puede recibir su primera', async () => {
      await prisma.suscripcion.deleteMany({ where: { agenciaId: esc.agA.agencia.id } });
      const profesional = await planPorNombre('Profesional');
      const res = await renovar(esc.agA.agencia.id, { planId: profesional.id, dias: 5 });
      expect(res.status).toBe(201);
      expect(res.body.data.fechaFin).toBe(sumarDias(hoyISO(), 5));
    });

    it('la renovación de A no toca la suscripción de B', async () => {
      const subB = await suscripcionActivaDe(esc.agB.agencia.id);
      const basico = await planPorNombre('Básico');
      await renovar(esc.agA.agencia.id, { planId: basico.id });
      const despues = await suscripcionActivaDe(esc.agB.agencia.id);
      expect(despues.id).toBe(subB.id);
    });

    it('agencia inexistente 404; plan inexistente 404; plan inactivo 409 PLAN_INACTIVO', async () => {
      const basico = await planPorNombre('Básico');
      expect((await renovar(999999, { planId: basico.id })).status).toBe(404);
      expect((await renovar(esc.agA.agencia.id, { planId: 999999 })).status).toBe(404);
      await prisma.plan.update({ where: { id: basico.id }, data: { activo: false } });
      const res = await renovar(esc.agA.agencia.id, { planId: basico.id });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('PLAN_INACTIVO');
      expect(await suscripcionesDe(esc.agA.agencia.id)).toHaveLength(1);
    });

    it.each([
      ['sin planId', {}],
      ['dias = 0', { planId: 1, dias: 0 }],
      ['dias = 367', { planId: 1, dias: 367 }],
      ['campo extra', { planId: 1, estado: 'SUSPENDIDA' }],
    ])('con %s responde 422', async (_n, body) => {
      const res = await renovar(esc.agA.agencia.id, body);
      expect(res.status).toBe(422);
    });
  });

  describe('PATCH /suscripciones/:id (suspender y reactivar)', () => {
    it('suspender: la agencia pierde la escritura (403 SUSCRIPCION_NO_VIGENTE) pero conserva la lectura', async () => {
      const sub = await suscripcionActivaDe(esc.agA.agencia.id);
      const res = await cambiar(sub.id, 'SUSPENDIDA');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(expect.objectContaining({ id: sub.id, estado: 'SUSPENDIDA', vigente: false }));

      const hA = headersDe(esc.agA.admin);
      const escritura = await api.post(`${BASE}/clientes`).set(hA).send(clienteNuevo());
      expect(escritura.status).toBe(403);
      expect(escritura.body.error.code).toBe('SUSCRIPCION_NO_VIGENTE');
      const lectura = await api.get(`${BASE}/clientes`).set(hA);
      expect(lectura.status).toBe(200);
      expect(lectura.body.data).toHaveLength(1);
      expect(await prisma.cliente.count({ where: { documento: '55555555' } })).toBe(0);

      // B no se ve afectada.
      const deB = await api.post(`${BASE}/clientes`).set(headersDe(esc.agB.admin)).send(clienteNuevo());
      expect(deB.status).toBe(201);
    });

    it('reactivar devuelve la escritura a la agencia', async () => {
      const sub = await suscripcionActivaDe(esc.agA.agencia.id);
      await cambiar(sub.id, 'SUSPENDIDA');
      const res = await cambiar(sub.id, 'ACTIVA');
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual(expect.objectContaining({ estado: 'ACTIVA', vigente: true }));
      const escritura = await api.post(`${BASE}/clientes`).set(headersDe(esc.agA.admin)).send(clienteNuevo());
      expect(escritura.status).toBe(201);
    });

    it('reactivar con fechaFin = hoy es posible (el extremo es inclusivo)', async () => {
      const sub = await suscripcionActivaDe(esc.agA.agencia.id);
      await cambiar(sub.id, 'SUSPENDIDA');
      await prisma.suscripcion.update({ where: { id: sub.id }, data: { fechaFin: aFechaDB(hoyISO()) } });
      const res = await cambiar(sub.id, 'ACTIVA');
      expect(res.status).toBe(200);
      expect(res.body.data.vigente).toBe(true);
    });

    it('SUSCRIPCION_ACTIVA_EXISTENTE: no se puede reactivar una suspendida si ya hay otra ACTIVA', async () => {
      const idA = esc.agA.agencia.id;
      const vieja = await suscripcionActivaDe(idA);
      await cambiar(vieja.id, 'SUSPENDIDA');
      const profesional = await planPorNombre('Profesional');
      expect((await renovar(idA, { planId: profesional.id })).status).toBe(201);

      const res = await cambiar(vieja.id, 'ACTIVA');
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('SUSCRIPCION_ACTIVA_EXISTENTE');
      expect((await suscripcionesDe(idA)).filter((s) => s.estado === 'ACTIVA')).toHaveLength(1);
    });

    it('SUSCRIPCION_EXPIRADA: no se reactiva una suspendida cuya fechaFin ya pasó', async () => {
      const sub = await suscripcionActivaDe(esc.agA.agencia.id);
      await cambiar(sub.id, 'SUSPENDIDA');
      await fijarFechas(esc.agA.agencia.id, -40, -1);
      const res = await cambiar(sub.id, 'ACTIVA');
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('SUSCRIPCION_EXPIRADA');
      expect((await prisma.suscripcion.findUnique({ where: { id: sub.id } })).estado).toBe('SUSPENDIDA');
    });

    it.each([
      ['ACTIVA -> ACTIVA', 'ACTIVA', 'ACTIVA'],
      ['SUSPENDIDA -> SUSPENDIDA', 'SUSPENDIDA', 'SUSPENDIDA'],
      ['VENCIDA -> ACTIVA', 'VENCIDA', 'ACTIVA'],
      ['VENCIDA -> SUSPENDIDA', 'VENCIDA', 'SUSPENDIDA'],
    ])('TRANSICION_INVALIDA: %s responde 409 con details { actual, nuevo }', async (_n, actual, nuevo) => {
      const sub = await suscripcionActivaDe(esc.agA.agencia.id);
      await prisma.suscripcion.update({ where: { id: sub.id }, data: { estado: actual } });
      const res = await cambiar(sub.id, nuevo);
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('TRANSICION_INVALIDA');
      expect(res.body.error.details).toEqual({ actual, nuevo });
      expect((await prisma.suscripcion.findUnique({ where: { id: sub.id } })).estado).toBe(actual);
    });

    it('inexistente responde 404; estados no permitidos o body inválido responden 422', async () => {
      expect((await cambiar(999999, 'SUSPENDIDA')).status).toBe(404);
      const sub = await suscripcionActivaDe(esc.agA.agencia.id);
      expect((await cambiar(sub.id, 'VENCIDA')).status).toBe(422);
      expect((await cambiar(sub.id, 'otra')).status).toBe(422);
      expect((await api.patch(`${BASE}/suscripciones/${sub.id}`).set(hSuper).send({})).status).toBe(422);
      expect((await api.patch(`${BASE}/suscripciones/${sub.id}`).set(hSuper).send({ estado: 'SUSPENDIDA', planId: 1 })).status).toBe(422);
      expect((await api.patch(`${BASE}/suscripciones/abc`).set(hSuper).send({ estado: 'SUSPENDIDA' })).status).toBe(400);
    });
  });
});

// ===========================================================================================
// RN-04: efecto de la suscripción y de la agencia sobre lecturas y escrituras
// ===========================================================================================
describe('RN-04: lectura permitida y escritura 403 según el estado de la agencia', () => {
  let reservaId; // reserva PENDIENTE de A creada por el AGENTE (el agente solo ve las suyas; el admin ve todas)

  beforeEach(async () => {
    const r = await api.post(`${BASE}/reservas`).set(headersDe(esc.agA.agente)).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '70000001', nombres: 'Pas', apellidos: 'Uno' }],
    });
    expect(r.status).toBe(201);
    reservaId = r.body.data.id;
  });

  const idA = () => esc.agA.agencia.id;
  const ESTADOS = [
    [
      'suscripción SUSPENDIDA',
      'SUSCRIPCION_NO_VIGENTE',
      () => prisma.suscripcion.updateMany({ where: { agenciaId: idA() }, data: { estado: 'SUSPENDIDA' } }),
    ],
    [
      'suscripción VENCIDA',
      'SUSCRIPCION_NO_VIGENTE',
      () => prisma.suscripcion.updateMany({ where: { agenciaId: idA() }, data: { estado: 'VENCIDA' } }),
    ],
    ['suscripción ACTIVA con fechaFin ayer', 'SUSCRIPCION_NO_VIGENTE', () => fijarFechas(idA(), -30, -1)],
    ['suscripción ACTIVA que empieza mañana', 'SUSCRIPCION_NO_VIGENTE', () => fijarFechas(idA(), 1, 31)],
    ['agencia sin suscripciones', 'SUSCRIPCION_NO_VIGENTE', () => prisma.suscripcion.deleteMany({ where: { agenciaId: idA() } })],
    ['agencia inactiva', 'AGENCIA_INACTIVA', () => prisma.agencia.update({ where: { id: idA() }, data: { activa: false } })],
    [
      'agencia inactiva y suscripción vencida (gana AGENCIA_INACTIVA)',
      'AGENCIA_INACTIVA',
      async () => {
        await prisma.agencia.update({ where: { id: idA() }, data: { activa: false } });
        await fijarFechas(idA(), -30, -1);
      },
    ],
  ];

  // [nombre, quién puede, construye [metodo, ruta, body]]. Los cuerpos son válidos: el 403 llega antes que la validación.
  const ESCRITURAS = [
    ['POST /clientes', 'ambos', (e) => ['post', '/clientes', clienteNuevo('66666666')]],
    ['PUT /clientes/:id', 'ambos', (e) => ['put', `/clientes/${e.agA.cliente.id}`, { nombres: 'Cambiado' }]],
    ['DELETE /clientes/:id', 'admin', (e) => ['delete', `/clientes/${e.agA.cliente.id}`]],
    ['POST /paquetes', 'admin', () => ['post', '/paquetes', {
      nombre: 'Nuevo', destino: 'Lima', tipo: 'NACIONAL', duracionDias: 2, precioPersona: '100.00',
    }]],
    ['PUT /paquetes/:id', 'admin', (e) => ['put', `/paquetes/${e.agA.paquete.id}`, { nombre: 'Cambiado' }]],
    ['DELETE /paquetes/:id', 'admin', (e) => ['delete', `/paquetes/${e.agA.paquete.id}`]],
    ['POST /paquetes/:id/salidas', 'admin', (e) => ['post', `/paquetes/${e.agA.paquete.id}/salidas`, {
      fechaSalida: sumarDias(hoyISO(), 90), fechaRegreso: sumarDias(hoyISO(), 97), cupoTotal: 5,
    }]],
    ['PUT /salidas/:id', 'admin', (e) => ['put', `/salidas/${e.agA.salida.id}`, { cupoTotal: 9 }]],
    ['DELETE /salidas/:id', 'admin', (e) => ['delete', `/salidas/${e.agA.salida.id}`]],
    ['POST /reservas', 'ambos', (e) => ['post', '/reservas', {
      clienteId: e.agA.cliente.id,
      salidaId: e.agA.salida.id,
      pasajeros: [{ documento: '70000002', nombres: 'Pas', apellidos: 'Dos' }],
    }]],
    ['PUT /reservas/:id', 'ambos', (e, r) => ['put', `/reservas/${r}`, { observaciones: 'Cambiada' }]],
    ['PATCH /reservas/:id/estado', 'ambos', (e, r) => ['patch', `/reservas/${r}/estado`, { estado: 'CANCELADA' }]],
    ['DELETE /reservas/:id', 'ambos', (e, r) => ['delete', `/reservas/${r}`]],
    ['POST /reservas/:id/pagos', 'ambos', (e, r) => ['post', `/reservas/${r}/pagos`, { monto: '10.00', metodo: 'EFECTIVO' }]],
    ['POST /usuarios', 'admin', () => ['post', '/usuarios', {
      nombre: 'Extra', email: 'extra@test.local', password: 'ClaveExtra123', rol: 'AGENTE',
    }]],
    ['PUT /usuarios/:id', 'admin', (e) => ['put', `/usuarios/${e.agA.agente.id}`, { nombre: 'Cambiado' }]],
  ];

  const LECTURAS = [
    ['GET /clientes', 'ambos', () => '/clientes'],
    ['GET /clientes/:id', 'ambos', (e) => `/clientes/${e.agA.cliente.id}`],
    ['GET /paquetes', 'ambos', () => '/paquetes'],
    ['GET /paquetes/:id', 'ambos', (e) => `/paquetes/${e.agA.paquete.id}`],
    ['GET /paquetes/:id/salidas', 'ambos', (e) => `/paquetes/${e.agA.paquete.id}/salidas`],
    ['GET /salidas', 'ambos', () => '/salidas'],
    ['GET /salidas/:id', 'ambos', (e) => `/salidas/${e.agA.salida.id}`],
    ['GET /reservas', 'ambos', () => '/reservas'],
    ['GET /reservas/:id', 'ambos', (e, r) => `/reservas/${r}`],
    ['GET /reservas/:id/pagos', 'ambos', (e, r) => `/reservas/${r}/pagos`],
    ['GET /panel/resumen', 'ambos', () => '/panel/resumen'],
    ['GET /usuarios', 'admin', () => '/usuarios'],
    ['GET /usuarios/:id', 'admin', (e) => `/usuarios/${e.agA.agente.id}`],
    ['GET /mi-agencia', 'admin', () => '/mi-agencia'],
  ];

  const lanzar = (headers, [metodo, ruta, body]) => {
    const req = api[metodo](`${BASE}${ruta}`).set(headers);
    return body ? req.send(body) : req;
  };

  describe.each(ESTADOS)('con %s', (_nombre, codigo, preparar) => {
    beforeEach(async () => {
      await preparar();
    });

    it.each(ESCRITURAS)('admin: %s responde 403', async (_n, _quien, construir) => {
      const res = await lanzar(headersDe(esc.agA.admin), construir(esc, reservaId));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe(codigo);
      expect(res.body.data).toBeUndefined();
    });

    it.each(ESCRITURAS.filter(([, quien]) => quien === 'ambos'))('agente: %s responde 403', async (_n, _quien, construir) => {
      const res = await lanzar(headersDe(esc.agA.agente), construir(esc, reservaId));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe(codigo);
    });

    it('ninguna escritura bloqueada modificó datos', async () => {
      for (const [, , construir] of ESCRITURAS) {
        await lanzar(headersDe(esc.agA.admin), construir(esc, reservaId));
      }
      expect(await prisma.cliente.count({ where: { agenciaId: idA() } })).toBe(1);
      expect((await prisma.cliente.findUnique({ where: { id: esc.agA.cliente.id } })).nombres).toBe('Ana');
      expect(await prisma.paquete.count({ where: { agenciaId: idA() } })).toBe(1);
      expect((await prisma.paquete.findUnique({ where: { id: esc.agA.paquete.id } })).nombre).toBe('Cusco Clásico');
      expect(await prisma.salida.count({ where: { agenciaId: idA() } })).toBe(1);
      expect(await prisma.reserva.count({ where: { agenciaId: idA() } })).toBe(1);
      expect((await prisma.reserva.findUnique({ where: { id: reservaId } })).estado).toBe('PENDIENTE');
      expect(await prisma.pago.count({ where: { agenciaId: idA() } })).toBe(0);
      expect(await prisma.usuario.count({ where: { agenciaId: idA() } })).toBe(3);
      expect((await prisma.usuario.findUnique({ where: { id: esc.agA.agente.id } })).nombre).toBe('Agente');
    });

    it.each(LECTURAS)('admin: %s sigue respondiendo 200', async (_n, _quien, ruta) => {
      const res = await api.get(`${BASE}${ruta(esc, reservaId)}`).set(headersDe(esc.agA.admin));
      expect(res.status).toBe(200);
    });

    it.each(LECTURAS.filter(([, quien]) => quien === 'ambos'))('agente: %s sigue respondiendo 200', async (_n, _quien, ruta) => {
      const res = await api.get(`${BASE}${ruta(esc, reservaId)}`).set(headersDe(esc.agA.agente));
      expect(res.status).toBe(200);
    });

    it('el login, /auth/me y el cambio de contraseña siguen disponibles; /auth/me informa soloLectura', async () => {
      const ingreso = await api.post(`${BASE}/auth/login`).send({ email: esc.agA.admin.email, password: PASSWORD_PRUEBA });
      expect(ingreso.status).toBe(200);
      const me = await api.get(`${BASE}/auth/me`).set(headersDe(esc.agA.admin));
      expect(me.status).toBe(200);
      expect(me.body.data.soloLectura).toBe(true);
      const pass = await api
        .patch(`${BASE}/auth/password`)
        .set(headersDe(esc.agA.agente))
        .send({ passwordActual: PASSWORD_PRUEBA, passwordNueva: 'OtraClave789' });
      expect(pass.status).toBe(200);
    });

    it('GET /mi-agencia informa soloLectura true', async () => {
      const res = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agA.admin));
      expect(res.body.data.soloLectura).toBe(true);
    });

    it('la agencia B sigue escribiendo con normalidad', async () => {
      const res = await api.post(`${BASE}/clientes`).set(headersDe(esc.agB.admin)).send(clienteNuevo('66666666'));
      expect(res.status).toBe(201);
    });

    it('el SUPER_ADMIN puede seguir gestionando esa agencia', async () => {
      const res = await api.get(`${BASE}/agencias/${idA()}`).set(hSuper);
      expect(res.status).toBe(200);
    });
  });

  it('la suscripción que vence hoy (fechaFin = hoy) todavía permite escribir', async () => {
    await fijarFechas(idA(), -29, 0);
    const res = await api.post(`${BASE}/clientes`).set(headersDe(esc.agA.admin)).send(clienteNuevo('66666666'));
    expect(res.status).toBe(201);
  });

  it('la suscripción que empieza hoy (fechaInicio = hoy) ya permite escribir', async () => {
    await fijarFechas(idA(), 0, 30);
    const res = await api.post(`${BASE}/clientes`).set(headersDe(esc.agA.admin)).send(clienteNuevo('66666666'));
    expect(res.status).toBe(201);
  });

  it('desactivar la agencia desde la plataforma (PUT activa:false) bloquea la escritura y reactivarla la devuelve', async () => {
    const baja = await api.put(`${BASE}/agencias/${idA()}`).set(hSuper).send({ activa: false });
    expect(baja.status).toBe(200);
    expect(baja.body.data.activa).toBe(false);

    const hA = headersDe(esc.agA.admin);
    const bloqueada = await api.post(`${BASE}/clientes`).set(hA).send(clienteNuevo('66666666'));
    expect(bloqueada.status).toBe(403);
    expect(bloqueada.body.error.code).toBe('AGENCIA_INACTIVA');
    expect((await api.get(`${BASE}/clientes`).set(hA)).status).toBe(200);

    const alta = await api.put(`${BASE}/agencias/${idA()}`).set(hSuper).send({ activa: true });
    expect(alta.status).toBe(200);
    expect((await api.post(`${BASE}/clientes`).set(hA).send(clienteNuevo('66666666'))).status).toBe(201);
  });

  it('suspender y reactivar desde la plataforma se refleja en la siguiente petición (sin esperar al token)', async () => {
    const sub = await suscripcionActivaDe(idA());
    const hA = headersDe(esc.agA.agente);
    expect((await api.post(`${BASE}/clientes`).set(hA).send(clienteNuevo('66666666'))).status).toBe(201);
    await api.patch(`${BASE}/suscripciones/${sub.id}`).set(hSuper).send({ estado: 'SUSPENDIDA' });
    expect((await api.post(`${BASE}/clientes`).set(hA).send(clienteNuevo('77777777'))).status).toBe(403);
    await api.patch(`${BASE}/suscripciones/${sub.id}`).set(hSuper).send({ estado: 'ACTIVA' });
    expect((await api.post(`${BASE}/clientes`).set(hA).send(clienteNuevo('77777777'))).status).toBe(201);
  });
});

// ===========================================================================================
// Mi agencia
// ===========================================================================================
describe('GET /mi-agencia', () => {
  it('ADMIN_AGENCIA recibe los datos de su agencia, su suscripción vigente y su consumo', async () => {
    const res = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(['agencia', 'consumo', 'soloLectura', 'suscripcion']);
    expect(res.body.data.agencia).toEqual({
      id: esc.agA.agencia.id,
      nombre: 'Agencia A',
      ruc: '20111111111',
      email: 'contacto.a@test.local',
      telefono: null,
      activa: true,
    });
    expect(res.body.data.suscripcion).toEqual(
      expect.objectContaining({
        agenciaId: esc.agA.agencia.id,
        estado: 'ACTIVA',
        fechaFin: sumarDias(hoyISO(), 30),
        vigente: true,
      }),
    );
    expect(res.body.data.consumo).toEqual({
      usuarios: { usados: 3, limite: 10 },
      reservasMes: { usados: 0, limite: 300 },
      paquetes: { usados: 1, limite: 50 },
    });
    expect(res.body.data.soloLectura).toBe(false);
  });

  it('cada admin ve solo su agencia (aislamiento) y su propio consumo', async () => {
    const b = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agB.admin));
    expect(b.status).toBe(200);
    expect(b.body.data.agencia.id).toBe(esc.agB.agencia.id);
    expect(b.body.data.agencia.ruc).toBe('20222222222');
    expect(b.body.data.consumo.usuarios.usados).toBe(1);
  });

  it('el consumo se actualiza al crear reservas y paquetes', async () => {
    const hA = headersDe(esc.agA.admin);
    await api.post(`${BASE}/reservas`).set(hA).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '70000001', nombres: 'Pas', apellidos: 'Uno' }],
    });
    await api.post(`${BASE}/paquetes`).set(hA).send({
      nombre: 'Otro', destino: 'Lima', tipo: 'NACIONAL', duracionDias: 2, precioPersona: '100.00',
    });
    const res = await api.get(`${BASE}/mi-agencia`).set(hA);
    expect(res.body.data.consumo.reservasMes.usados).toBe(1);
    expect(res.body.data.consumo.paquetes.usados).toBe(2);
  });

  it('con un plan de límites null el consumo informa limite: null (ilimitado)', async () => {
    await prisma.plan.update({
      where: { nombre: 'Profesional' },
      data: { maxUsuarios: null, maxReservasMes: null, maxPaquetes: null },
    });
    const res = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agA.admin));
    expect(res.body.data.consumo.usuarios.limite).toBeNull();
    expect(res.body.data.consumo.reservasMes.limite).toBeNull();
    expect(res.body.data.consumo.paquetes.limite).toBeNull();
  });

  it('sin suscripción vigente: soloLectura true, suscripcion.vigente false y límites null', async () => {
    await prisma.suscripcion.updateMany({ where: { agenciaId: esc.agA.agencia.id }, data: { estado: 'SUSPENDIDA' } });
    const res = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.soloLectura).toBe(true);
    expect(res.body.data.suscripcion.vigente).toBe(false);
    expect(res.body.data.consumo.usuarios).toEqual({ usados: 3, limite: null });
  });

  it('sin ninguna suscripción: suscripcion null y soloLectura true', async () => {
    await prisma.suscripcion.deleteMany({ where: { agenciaId: esc.agA.agencia.id } });
    const res = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agA.admin));
    expect(res.status).toBe(200);
    expect(res.body.data.suscripcion).toBeNull();
    expect(res.body.data.soloLectura).toBe(true);
  });

  it('AGENTE y SUPER_ADMIN reciben 403; sin token 401', async () => {
    const agente = await api.get(`${BASE}/mi-agencia`).set(headersDe(esc.agA.agente));
    expect(agente.status).toBe(403);
    expect(agente.body.error.code).toBe('FORBIDDEN');
    const superAdmin = await api.get(`${BASE}/mi-agencia`).set(hSuper);
    expect(superAdmin.status).toBe(403);
    expect(superAdmin.body.error.code).toBe('FORBIDDEN');
    expect((await api.get(`${BASE}/mi-agencia`)).status).toBe(401);
  });
});

// ===========================================================================================
// Panel de plataforma
// ===========================================================================================
describe('GET /panel/plataforma', () => {
  it('SUPER_ADMIN recibe las cifras de la plataforma (estado inicial del escenario)', async () => {
    const res = await api.get(`${BASE}/panel/plataforma`).set(hSuper);
    expect(res.status).toBe(200);
    const profesional = await planPorNombre('Profesional');
    const basico = await planPorNombre('Básico');
    expect(res.body.data).toEqual({
      agencias: { total: 2, activas: 2, inactivas: 0 },
      suscripciones: { vigentes: 2, activasVencidasPorFecha: 0, suspendidas: 0, vencidas: 0 },
      planes: [
        { id: basico.id, nombre: 'Básico', precioMensual: '49.00', agenciasVigentes: 0 },
        { id: profesional.id, nombre: 'Profesional', precioMensual: '99.00', agenciasVigentes: 2 },
      ],
      usuariosActivos: 4, // A: 3 + B: 1; el SUPER_ADMIN no cuenta
      ingresoMensualEstimado: '198.00',
    });
  });

  it('no incluye cifras de clientes, reservas ni pagos (RN-01, D14)', async () => {
    const res = await api.get(`${BASE}/panel/plataforma`).set(hSuper);
    expect(Object.keys(res.body.data).sort()).toEqual(
      ['agencias', 'ingresoMensualEstimado', 'planes', 'suscripciones', 'usuariosActivos'],
    );
    expect(JSON.stringify(res.body)).not.toMatch(/cliente|reserva|pago/i);
  });

  it('las cifras cambian con las suscripciones, las agencias y los usuarios', async () => {
    // A: suspendida; B: ACTIVA pero vencida por fecha; B queda además inactiva.
    await prisma.suscripcion.updateMany({ where: { agenciaId: esc.agA.agencia.id }, data: { estado: 'SUSPENDIDA' } });
    await fijarFechas(esc.agB.agencia.id, -40, -1);
    await prisma.agencia.update({ where: { id: esc.agB.agencia.id }, data: { activa: false } });

    const a = await api.get(`${BASE}/panel/plataforma`).set(hSuper);
    expect(a.body.data.agencias).toEqual({ total: 2, activas: 1, inactivas: 1 });
    expect(a.body.data.suscripciones).toEqual({ vigentes: 0, activasVencidasPorFecha: 1, suspendidas: 1, vencidas: 0 });
    expect(a.body.data.ingresoMensualEstimado).toBe('0.00');
    expect(a.body.data.planes.every((p) => p.agenciasVigentes === 0)).toBe(true);

    // Se da de alta una tercera agencia con el plan Básico.
    const basico = await planPorNombre('Básico');
    const alta = await api.post(`${BASE}/agencias`).set(hSuper).send(agenciaNueva(basico.id));
    expect(alta.status).toBe(201);

    const b = await api.get(`${BASE}/panel/plataforma`).set(hSuper);
    expect(b.body.data.agencias.total).toBe(3);
    expect(b.body.data.suscripciones.vigentes).toBe(1);
    expect(b.body.data.usuariosActivos).toBe(5);
    expect(b.body.data.ingresoMensualEstimado).toBe('49.00');
    expect(b.body.data.planes.find((p) => p.nombre === 'Básico').agenciasVigentes).toBe(1);
  });

  it('cuenta las suscripciones VENCIDA históricas tras una renovación', async () => {
    const profesional = await planPorNombre('Profesional');
    await api.post(`${BASE}/agencias/${esc.agA.agencia.id}/suscripciones`).set(hSuper).send({ planId: profesional.id });
    const res = await api.get(`${BASE}/panel/plataforma`).set(hSuper);
    expect(res.body.data.suscripciones).toEqual({ vigentes: 2, activasVencidasPorFecha: 0, suspendidas: 0, vencidas: 1 });
  });

  it('ADMIN_AGENCIA y AGENTE reciben 403 sin data; sin token 401', async () => {
    for (const u of [esc.agA.admin, esc.agA.agente]) {
      const res = await api.get(`${BASE}/panel/plataforma`).set(headersDe(u));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
      expect(res.body.data).toBeUndefined();
    }
    expect((await api.get(`${BASE}/panel/plataforma`)).status).toBe(401);
  });

  it('el panel de la agencia (/panel/resumen) sigue vedado al SUPER_ADMIN y el de plataforma a las agencias', async () => {
    const resumen = await api.get(`${BASE}/panel/resumen`).set(hSuper);
    expect(resumen.status).toBe(403);
    const plataforma = await api.get(`${BASE}/panel/plataforma`).set(headersDe(esc.agA.admin));
    expect(plataforma.status).toBe(403);
  });
});
