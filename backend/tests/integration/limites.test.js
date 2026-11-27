// Pruebas de integración de RN-05 (límites del plan, 409 LIMITE_PLAN con details { recurso, limite, usados }):
// paquetes activos (crear y reactivar), reservas del mes (las canceladas cuentan, las eliminadas y las de
// meses anteriores no) y límite null = ilimitado. Incluye altas concurrentes de la misma agencia.
// Los usuarios tienen su propio bloque de límites en usuarios.test.js.
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');

const BASE = '/api/v1';
let esc;
let hAdmin; // admin de A
let hAgente; // agente de A
let contadorDoc;

// El plan "Profesional" lo comparten A y B; los límites se fijan directamente en BD.
const fijarLimites = (datos) => prisma.plan.update({ where: { nombre: 'Profesional' }, data: datos });

const paqueteNuevo = (i = 0, extra = {}) => ({
  nombre: `Paquete ${i}`,
  destino: 'Lima',
  tipo: 'NACIONAL',
  duracionDias: 3,
  precioPersona: '100.00',
  ...extra,
});
const crearPaquete = (i, extra, headers = hAdmin) => api.post(`${BASE}/paquetes`).set(headers).send(paqueteNuevo(i, extra));
const activosA = () => prisma.paquete.count({ where: { agenciaId: esc.agA.agencia.id, activo: true } });

const pasajeros = (n) =>
  Array.from({ length: n }, () => {
    contadorDoc += 1;
    return { documento: String(40000000 + contadorDoc), nombres: 'Pas', apellidos: `Num${contadorDoc}` };
  });
const reservar = (headers = hAdmin, ag = () => esc.agA) =>
  api.post(`${BASE}/reservas`).set(headers).send({
    clienteId: ag().cliente.id,
    salidaId: ag().salida.id,
    pasajeros: pasajeros(1),
  });
const reservasA = () => prisma.reserva.count({ where: { agenciaId: esc.agA.agencia.id } });

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
  hAdmin = headersDe(esc.agA.admin);
  hAgente = headersDe(esc.agA.agente);
  contadorDoc = 0;
  // Cupo holgado para que el límite del plan sea lo único que frene las reservas.
  await prisma.salida.updateMany({ data: { cupoTotal: 50 } });
});

afterAll(async () => {
  await prisma.$disconnect();
});

// ---------------------------------------------------------------------------------------------
describe('RN-05: maxPaquetes', () => {
  // A parte con 1 paquete activo (el del escenario).
  it('crear hasta el límite funciona y el siguiente responde 409 LIMITE_PLAN con details', async () => {
    await fijarLimites({ maxPaquetes: 3 });
    expect((await crearPaquete(1)).status).toBe(201);
    expect((await crearPaquete(2)).status).toBe(201);

    const res = await crearPaquete(3);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMITE_PLAN');
    expect(res.body.error.details).toEqual({ recurso: 'paquetes', limite: 3, usados: 3 });
    expect(res.body.data).toBeUndefined();
    expect(await activosA()).toBe(3);
    expect(await prisma.paquete.count({ where: { agenciaId: esc.agA.agencia.id } })).toBe(3);
  });

  it('el mensaje de error menciona el plan', async () => {
    await fijarLimites({ maxPaquetes: 1 });
    const res = await crearPaquete(1);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Profesional/);
  });

  it('un paquete creado con activo: false no cuenta ni se bloquea por el límite', async () => {
    await fijarLimites({ maxPaquetes: 1 }); // ya hay 1 activo: lleno
    expect((await crearPaquete(1)).status).toBe(409);
    const inactivo = await crearPaquete(2, { activo: false });
    expect(inactivo.status).toBe(201);
    expect(inactivo.body.data.activo).toBe(false);
    expect(await activosA()).toBe(1);
  });

  it('reactivar un paquete inactivo por encima del límite responde 409 LIMITE_PLAN', async () => {
    await fijarLimites({ maxPaquetes: 1 });
    const inactivo = await crearPaquete(2, { activo: false });
    const res = await api.put(`${BASE}/paquetes/${inactivo.body.data.id}`).set(hAdmin).send({ activo: true });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMITE_PLAN');
    expect(res.body.error.details).toEqual({ recurso: 'paquetes', limite: 1, usados: 1 });
    expect((await prisma.paquete.findUnique({ where: { id: inactivo.body.data.id } })).activo).toBe(false);
  });

  it('desactivar uno libera una plaza y permite reactivar otro', async () => {
    await fijarLimites({ maxPaquetes: 1 });
    const inactivo = await crearPaquete(2, { activo: false });
    expect((await api.put(`${BASE}/paquetes/${esc.agA.paquete.id}`).set(hAdmin).send({ activo: false })).status).toBe(200);
    const res = await api.put(`${BASE}/paquetes/${inactivo.body.data.id}`).set(hAdmin).send({ activo: true });
    expect(res.status).toBe(200);
    expect(res.body.data.activo).toBe(true);
    expect(await activosA()).toBe(1);
  });

  it('con el plan lleno, editar un paquete ya activo (incluso enviando activo: true) sigue permitido', async () => {
    await fijarLimites({ maxPaquetes: 1 });
    const res = await api
      .put(`${BASE}/paquetes/${esc.agA.paquete.id}`)
      .set(hAdmin)
      .send({ nombre: 'Renombrado', activo: true });
    expect(res.status).toBe(200);
    expect(res.body.data.nombre).toBe('Renombrado');
  });

  it('con el plan lleno, editar un paquete inactivo sin reactivarlo sigue permitido', async () => {
    await fijarLimites({ maxPaquetes: 1 });
    const inactivo = await crearPaquete(2, { activo: false });
    const res = await api.put(`${BASE}/paquetes/${inactivo.body.data.id}`).set(hAdmin).send({ nombre: 'Sigue inactivo' });
    expect(res.status).toBe(200);
    expect(res.body.data.activo).toBe(false);
  });

  it('reactivar un paquete inexistente responde 404 (antes que el límite)', async () => {
    await fijarLimites({ maxPaquetes: 1 });
    const res = await api.put(`${BASE}/paquetes/999999`).set(hAdmin).send({ activo: true });
    expect(res.status).toBe(404);
  });

  it('eliminar un paquete libera una plaza', async () => {
    await fijarLimites({ maxPaquetes: 2 });
    const creado = await crearPaquete(1);
    expect(creado.status).toBe(201);
    expect((await crearPaquete(2)).status).toBe(409);
    expect((await api.delete(`${BASE}/paquetes/${creado.body.data.id}`).set(hAdmin)).status).toBe(204);
    expect((await crearPaquete(2)).status).toBe(201);
  });

  it('un límite null es ilimitado', async () => {
    await fijarLimites({ maxPaquetes: null });
    for (let i = 1; i <= 5; i += 1) {
      expect((await crearPaquete(i)).status).toBe(201);
    }
    expect(await activosA()).toBe(6);
  });

  it('el límite es por agencia: B puede crear aunque A esté llena', async () => {
    await fijarLimites({ maxPaquetes: 2 }); // A y B tienen 1 activo cada una
    expect((await crearPaquete(1)).status).toBe(201); // A: 2 de 2
    expect((await crearPaquete(2)).status).toBe(409);
    const deB = await crearPaquete(1, {}, headersDe(esc.agB.admin));
    expect(deB.status).toBe(201);
    expect(deB.body.data.agenciaId).toBe(esc.agB.agencia.id);
    expect(await activosA()).toBe(2);
  });

  it('bajar el límite por debajo del uso no desactiva nada: solo impide nuevas altas', async () => {
    await fijarLimites({ maxPaquetes: 5 });
    for (let i = 1; i <= 3; i += 1) await crearPaquete(i);
    await fijarLimites({ maxPaquetes: 2 });
    expect(await activosA()).toBe(4);
    expect((await crearPaquete(9)).status).toBe(409);
    const lista = await api.get(`${BASE}/paquetes?activo=true`).set(hAdmin);
    expect(lista.body.data).toHaveLength(4);
  });

  it('el AGENTE no puede crear paquetes: 403 FORBIDDEN (no LIMITE_PLAN)', async () => {
    await fijarLimites({ maxPaquetes: 1 });
    const res = await crearPaquete(1, {}, hAgente);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('concurrencia: con una sola plaza libre, 5 POST /paquetes en paralelo dejan 1 × 201 y 4 × 409', async () => {
    await fijarLimites({ maxPaquetes: 2 }); // 1 usado + 1 libre
    const respuestas = await Promise.all(Array.from({ length: 5 }, (_, i) => crearPaquete(i + 1)));
    const creadas = respuestas.filter((r) => r.status === 201);
    const rechazadas = respuestas.filter((r) => r.status === 409);
    expect(creadas).toHaveLength(1);
    expect(rechazadas).toHaveLength(4);
    rechazadas.forEach((r) => expect(['LIMITE_PLAN', 'CONFLICTO_CONCURRENCIA']).toContain(r.body.error.code));
    expect(await activosA()).toBe(2);
  });
});

// ---------------------------------------------------------------------------------------------
describe('RN-05: maxReservasMes', () => {
  it('crear hasta el límite funciona y la siguiente responde 409 LIMITE_PLAN con details', async () => {
    await fijarLimites({ maxReservasMes: 2 });
    expect((await reservar()).status).toBe(201);
    expect((await reservar(hAgente)).status).toBe(201); // el límite es de la agencia, no del usuario

    const res = await reservar();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMITE_PLAN');
    expect(res.body.error.details).toEqual({ recurso: 'reservasMes', limite: 2, usados: 2 });
    expect(res.body.data).toBeUndefined();
    expect(await reservasA()).toBe(2);
  });

  it('las reservas canceladas siguen contando y las eliminadas no', async () => {
    await fijarLimites({ maxReservasMes: 2 });
    const r1 = await reservar();
    const r2 = await reservar();
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(201);
    expect((await reservar()).status).toBe(409);

    // Cancelar r1 no libera el cupo del plan (cuentan las del mes aunque estén canceladas).
    const cancelada = await api.patch(`${BASE}/reservas/${r1.body.data.id}/estado`).set(hAdmin).send({ estado: 'CANCELADA' });
    expect(cancelada.status).toBe(200);
    const trasCancelar = await reservar();
    expect(trasCancelar.status).toBe(409);
    expect(trasCancelar.body.error.details).toEqual({ recurso: 'reservasMes', limite: 2, usados: 2 });

    // Eliminar r2 (PENDIENTE sin pagos) sí libera una plaza.
    expect((await api.delete(`${BASE}/reservas/${r2.body.data.id}`).set(hAdmin)).status).toBe(204);
    expect((await reservar()).status).toBe(201);
    expect((await reservar()).status).toBe(409);
    expect(await reservasA()).toBe(2);
  });

  it('las reservas de meses anteriores no cuentan', async () => {
    await fijarLimites({ maxReservasMes: 2 });
    const r1 = await reservar();
    expect((await reservar()).status).toBe(201);
    expect((await reservar()).status).toBe(409);

    // 40 días atrás siempre cae en un mes anterior al actual.
    const haceUnMes = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000);
    await prisma.reserva.update({ where: { id: r1.body.data.id }, data: { createdAt: haceUnMes } });
    expect((await reservar()).status).toBe(201);
    expect((await reservar()).status).toBe(409);
  });

  it('un límite null es ilimitado', async () => {
    await fijarLimites({ maxReservasMes: null });
    for (let i = 0; i < 4; i += 1) {
      expect((await reservar()).status).toBe(201);
    }
    expect(await reservasA()).toBe(4);
  });

  it('el límite es por agencia: B reserva aunque A haya agotado el suyo', async () => {
    await fijarLimites({ maxReservasMes: 1 });
    expect((await reservar()).status).toBe(201);
    expect((await reservar()).status).toBe(409);
    const deB = await reservar(headersDe(esc.agB.admin), () => esc.agB);
    expect(deB.status).toBe(201);
    expect(await prisma.reserva.count({ where: { agenciaId: esc.agB.agencia.id } })).toBe(1);
  });

  it('CUPO_INSUFICIENTE se evalúa antes que LIMITE_PLAN', async () => {
    await fijarLimites({ maxReservasMes: 1 });
    await prisma.salida.update({ where: { id: esc.agA.salida.id }, data: { cupoTotal: 1 } });
    expect((await reservar()).status).toBe(201);
    const res = await reservar();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CUPO_INSUFICIENTE');
  });

  it('un límite rechazado no consume código de reserva ni deja filas parciales', async () => {
    await fijarLimites({ maxReservasMes: 1 });
    expect((await reservar()).status).toBe(201);
    const rechazada = await reservar();
    expect(rechazada.status).toBe(409);
    expect(await prisma.pasajero.count({ where: { agenciaId: esc.agA.agencia.id } })).toBe(1);

    await fijarLimites({ maxReservasMes: 5 });
    const siguiente = await reservar();
    expect(siguiente.status).toBe(201);
    const numero = (codigo) => Number(codigo.split('-')[2]);
    expect(numero(siguiente.body.data.codigo)).toBe(2);
  });

  it('bajar el límite por debajo del uso no afecta a las reservas existentes', async () => {
    await fijarLimites({ maxReservasMes: 5 });
    for (let i = 0; i < 3; i += 1) await reservar();
    await fijarLimites({ maxReservasMes: 1 });
    expect((await api.get(`${BASE}/reservas`).set(hAdmin)).body.meta.total).toBe(3);
    expect((await reservar()).status).toBe(409);
  });

  it('concurrencia: con límite 3 y 5 reservas en paralelo nunca se supera el límite', async () => {
    await fijarLimites({ maxReservasMes: 3 });
    const respuestas = await Promise.all(Array.from({ length: 5 }, () => reservar(hAgente)));
    const creadas = respuestas.filter((r) => r.status === 201);
    const rechazadas = respuestas.filter((r) => r.status !== 201);
    expect(creadas.length).toBeGreaterThanOrEqual(1);
    expect(creadas.length).toBeLessThanOrEqual(3);
    rechazadas.forEach((r) => {
      expect(r.status).toBe(409);
      expect(['LIMITE_PLAN', 'CONFLICTO_CONCURRENCIA']).toContain(r.body.error.code);
    });
    expect(await reservasA()).toBe(creadas.length);
    expect(new Set(creadas.map((r) => r.body.data.codigo)).size).toBe(creadas.length);
  });
});

// ---------------------------------------------------------------------------------------------
describe('RN-05: el límite depende del plan vigente', () => {
  it('cambiar la agencia a un plan con límites más bajos se aplica en la siguiente alta', async () => {
    const basico = await prisma.plan.findUnique({ where: { nombre: 'Básico' } });
    await prisma.plan.update({ where: { id: basico.id }, data: { maxPaquetes: 1 } });
    expect((await crearPaquete(1)).status).toBe(201);

    const hSuper = headersDe(esc.superAdmin);
    const renovacion = await api
      .post(`${BASE}/agencias/${esc.agA.agencia.id}/suscripciones`)
      .set(hSuper)
      .send({ planId: basico.id });
    expect(renovacion.status).toBe(201);

    const res = await crearPaquete(2);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('LIMITE_PLAN');
    expect(res.body.error.details).toEqual({ recurso: 'paquetes', limite: 1, usados: 2 });
  });

  it('sin suscripción vigente las altas responden 403 SUSCRIPCION_NO_VIGENTE (no LIMITE_PLAN)', async () => {
    await prisma.suscripcion.updateMany({ where: { agenciaId: esc.agA.agencia.id }, data: { estado: 'SUSPENDIDA' } });
    const paquete = await crearPaquete(1);
    expect(paquete.status).toBe(403);
    expect(paquete.body.error.code).toBe('SUSCRIPCION_NO_VIGENTE');
    const reserva = await reservar();
    expect(reserva.status).toBe(403);
    expect(reserva.body.error.code).toBe('SUSCRIPCION_NO_VIGENTE');
  });
});
