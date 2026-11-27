// Servicio de suscripciones (RF-07, RN-04, D9): renovación conservando días y tabla de transiciones de PATCH.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/plataforma/suscripciones.service');
const { hoyISO, aFechaDB, aISOFecha } = require('../../../src/utils/fechas');
const { reiniciar, consultasSql, capturar } = require('../mocks/utilesPrisma');

const { sumarDias, renovar, cambiarEstado, TRANSICIONES } = service;
const HOY = hoyISO();
const PLAN = {
  id: 2, nombre: 'Profesional', precioMensual: '99.00', activo: true, maxUsuarios: 10, maxReservasMes: 300, maxPaquetes: 50,
};
const sub = (extra = {}) => ({
  id: 5,
  agenciaId: 1,
  planId: 2,
  estado: 'ACTIVA',
  fechaInicio: aFechaDB(sumarDias(HOY, -20)),
  fechaFin: aFechaDB(sumarDias(HOY, 10)),
  createdAt: new Date('2026-01-01T00:00:00Z'),
  plan: PLAN,
  ...extra,
});

beforeEach(() => {
  reiniciar(prisma);
  prisma.agencia.findUnique.mockResolvedValue({ id: 1 });
  prisma.plan.findUnique.mockResolvedValue(PLAN);
  prisma.suscripcion.findFirst.mockResolvedValue(null);
  prisma.suscripcion.update.mockResolvedValue({});
  prisma.suscripcion.create.mockImplementation(async ({ data }) => ({
    id: 99, createdAt: new Date(), ...data, plan: PLAN,
  }));
});

describe('sumarDias', () => {
  it('suma días en UTC a una fecha ISO', () => {
    expect(sumarDias('2026-06-15', 30)).toBe('2026-07-15');
    expect(sumarDias('2026-12-20', 20)).toBe('2027-01-09');
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
    expect(sumarDias('2026-06-15', 0)).toBe('2026-06-15');
  });
});

describe('renovar (POST /agencias/:id/suscripciones)', () => {
  it('con una vigente que vence en 10 días + 30 -> fechaFin = hoy + 40 y la anterior pasa a VENCIDA', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(sub({ fechaFin: aFechaDB(sumarDias(HOY, 10)) }));
    const r = await renovar(1, { planId: 2, dias: 30 });

    expect(prisma.suscripcion.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { estado: 'VENCIDA' } });
    const { data } = prisma.suscripcion.create.mock.calls[0][0];
    expect(aISOFecha(data.fechaInicio)).toBe(HOY);
    expect(aISOFecha(data.fechaFin)).toBe(sumarDias(HOY, 40));
    expect(data).toMatchObject({ agenciaId: 1, planId: 2, estado: 'ACTIVA' });
    expect(r.fechaFin).toBe(sumarDias(HOY, 40));
    expect(r.fechaInicio).toBe(HOY);
    expect(r.estado).toBe('ACTIVA');
    expect(r.vigente).toBe(true);
  });

  it('con una ACTIVA vencida por fecha -> fechaFin = hoy + 30 y la anterior pasa a VENCIDA', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(sub({
      fechaInicio: aFechaDB(sumarDias(HOY, -60)), fechaFin: aFechaDB(sumarDias(HOY, -5)),
    }));
    const r = await renovar(1, { planId: 2, dias: 30 });
    expect(prisma.suscripcion.update).toHaveBeenCalledWith({ where: { id: 5 }, data: { estado: 'VENCIDA' } });
    expect(r.fechaFin).toBe(sumarDias(HOY, 30));
  });

  it('vigente que vence hoy (extremo inclusive) -> base es la fechaFin (hoy) + dias', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(sub({ fechaFin: aFechaDB(HOY) }));
    const r = await renovar(1, { planId: 2, dias: 15 });
    expect(r.fechaFin).toBe(sumarDias(HOY, 15));
  });

  it('sin suscripción ACTIVA previa -> hoy + dias y no actualiza nada', async () => {
    const r = await renovar(1, { planId: 2, dias: 7 });
    expect(prisma.suscripcion.update).not.toHaveBeenCalled();
    expect(r.fechaFin).toBe(sumarDias(HOY, 7));
  });

  it('dias por defecto = 30', async () => {
    const r = await renovar(1, { planId: 2 });
    expect(r.fechaFin).toBe(sumarDias(HOY, 30));
  });

  it('bloquea la fila de la agencia con FOR UPDATE antes de leer la suscripción', async () => {
    await renovar(1, { planId: 2 });
    expect(consultasSql(prisma)[0]).toMatch(/FROM agencias WHERE id = \?\s+FOR UPDATE/);
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.suscripcion.findFirst.mock.invocationCallOrder[0]);
  });

  it('cierra la anterior antes de crear la nueva (una sola ACTIVA)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(sub());
    await renovar(1, { planId: 2 });
    expect(prisma.suscripcion.update.mock.invocationCallOrder[0]).toBeLessThan(prisma.suscripcion.create.mock.invocationCallOrder[0]);
  });

  it('agencia inexistente -> 404 sin crear', async () => {
    prisma.agencia.findUnique.mockResolvedValue(null);
    const err = await capturar(() => renovar(99, { planId: 2 }));
    expect(err.status).toBe(404);
    expect(prisma.suscripcion.create).not.toHaveBeenCalled();
  });

  it('plan inexistente -> 404', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    const err = await capturar(() => renovar(1, { planId: 77 }));
    expect(err.status).toBe(404);
    expect(err.code).toBe('NOT_FOUND');
  });

  it('plan inactivo -> 409 PLAN_INACTIVO sin modificar nada', async () => {
    prisma.plan.findUnique.mockResolvedValue({ ...PLAN, activo: false });
    prisma.suscripcion.findFirst.mockResolvedValue(sub());
    const err = await capturar(() => renovar(1, { planId: 2 }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('PLAN_INACTIVO');
    expect(prisma.suscripcion.update).not.toHaveBeenCalled();
    expect(prisma.suscripcion.create).not.toHaveBeenCalled();
  });

  it('cambiar de plan = renovar con otro planId (la nueva toma el plan elegido)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(sub({ planId: 1 }));
    await renovar(1, { planId: 2 });
    expect(prisma.suscripcion.create.mock.calls[0][0].data.planId).toBe(2);
  });

  it('el DTO devuelto no incluye datos de usuarios y trae el plan con sus límites', async () => {
    const r = await renovar(1, { planId: 2 });
    expect(r.plan).toEqual({
      id: 2, nombre: 'Profesional', precioMensual: '99.00', maxUsuarios: 10, maxReservasMes: 300, maxPaquetes: 50,
    });
  });
});

describe('cambiarEstado (PATCH /suscripciones/:id): tabla de transiciones', () => {
  const ESTADOS = ['ACTIVA', 'SUSPENDIDA', 'VENCIDA'];
  const PERMITIDAS = [['ACTIVA', 'SUSPENDIDA'], ['SUSPENDIDA', 'ACTIVA']];

  it('TRANSICIONES expone exactamente ACTIVA->SUSPENDIDA y SUSPENDIDA->ACTIVA', () => {
    expect(TRANSICIONES).toEqual({ ACTIVA: ['SUSPENDIDA'], SUSPENDIDA: ['ACTIVA'], VENCIDA: [] });
  });

  const combinaciones = ESTADOS.flatMap((actual) => ESTADOS.map((nuevo) => [actual, nuevo]));

  it.each(combinaciones)('%s -> %s', async (actual, nuevo) => {
    // Para SUSPENDIDA -> ACTIVA el escenario es válido: sin otra activa y con fechaFin futura.
    prisma.suscripcion.findUnique
      .mockResolvedValueOnce({ agenciaId: 1 })
      .mockResolvedValueOnce(sub({ estado: actual }));
    prisma.suscripcion.update.mockImplementation(async ({ data }) => sub({ estado: data.estado }));

    const permitida = PERMITIDAS.some(([a, n]) => a === actual && n === nuevo);
    if (permitida) {
      const r = await cambiarEstado(5, { estado: nuevo });
      expect(r.estado).toBe(nuevo);
      expect(prisma.suscripcion.update).toHaveBeenCalledWith({
        where: { id: 5 }, data: { estado: nuevo }, include: { plan: true },
      });
    } else {
      const err = await capturar(() => cambiarEstado(5, { estado: nuevo }));
      expect(err.status).toBe(409);
      expect(err.code).toBe('TRANSICION_INVALIDA');
      expect(err.details).toEqual({ actual, nuevo });
      expect(prisma.suscripcion.update).not.toHaveBeenCalled();
    }
  });

  it('un estado actual desconocido -> 409 TRANSICION_INVALIDA', async () => {
    prisma.suscripcion.findUnique.mockResolvedValueOnce({ agenciaId: 1 }).mockResolvedValueOnce(sub({ estado: 'RARO' }));
    expect((await capturar(() => cambiarEstado(5, { estado: 'ACTIVA' }))).code).toBe('TRANSICION_INVALIDA');
  });
});

describe('cambiarEstado: reactivación y bloqueos', () => {
  const suspendida = (extra = {}) => sub({ estado: 'SUSPENDIDA', ...extra });
  const preparar = (s) => {
    prisma.suscripcion.findUnique.mockResolvedValueOnce({ agenciaId: 1 }).mockResolvedValueOnce(s);
    prisma.suscripcion.update.mockImplementation(async ({ data }) => ({ ...s, ...data }));
  };

  it('SUSPENDIDA -> ACTIVA con otra ACTIVA en la agencia -> 409 SUSCRIPCION_ACTIVA_EXISTENTE', async () => {
    preparar(suspendida());
    prisma.suscripcion.findFirst.mockResolvedValue(sub({ id: 6 }));
    const err = await capturar(() => cambiarEstado(5, { estado: 'ACTIVA' }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('SUSCRIPCION_ACTIVA_EXISTENTE');
    expect(prisma.suscripcion.findFirst).toHaveBeenCalledWith({
      where: { agenciaId: 1, estado: 'ACTIVA', id: { not: 5 } },
    });
    expect(prisma.suscripcion.update).not.toHaveBeenCalled();
  });

  it('SUSPENDIDA -> ACTIVA con fechaFin pasada -> 409 SUSCRIPCION_EXPIRADA', async () => {
    preparar(suspendida({ fechaFin: aFechaDB(sumarDias(HOY, -1)) }));
    const err = await capturar(() => cambiarEstado(5, { estado: 'ACTIVA' }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('SUSCRIPCION_EXPIRADA');
    expect(prisma.suscripcion.update).not.toHaveBeenCalled();
  });

  it('SUSPENDIDA -> ACTIVA con fechaFin = hoy -> permitido (extremo inclusive)', async () => {
    preparar(suspendida({ fechaFin: aFechaDB(HOY) }));
    const r = await cambiarEstado(5, { estado: 'ACTIVA' });
    expect(r.estado).toBe('ACTIVA');
  });

  it('ACTIVA -> SUSPENDIDA no consulta otras activas ni la fecha (incluso si ya expiró)', async () => {
    preparar(sub({ fechaFin: aFechaDB(sumarDias(HOY, -3)) }));
    const r = await cambiarEstado(5, { estado: 'SUSPENDIDA' });
    expect(r.estado).toBe('SUSPENDIDA');
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('suscripción inexistente -> 404 (sin bloquear nada)', async () => {
    prisma.suscripcion.findUnique.mockResolvedValue(null);
    const err = await capturar(() => cambiarEstado(404, { estado: 'ACTIVA' }));
    expect(err.status).toBe(404);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('desaparece entre la lectura previa y el bloqueo -> 404', async () => {
    prisma.suscripcion.findUnique.mockResolvedValueOnce({ agenciaId: 1 }).mockResolvedValueOnce(null);
    expect((await capturar(() => cambiarEstado(5, { estado: 'ACTIVA' }))).status).toBe(404);
  });

  it('bloquea la agencia dueña (FOR UPDATE) y relee la suscripción después', async () => {
    preparar(suspendida());
    await cambiarEstado(5, { estado: 'ACTIVA' });
    expect(prisma.$queryRaw.mock.calls[0][0].values).toEqual([1]);
    expect(prisma.$queryRaw.mock.invocationCallOrder[0])
      .toBeLessThan(prisma.suscripcion.findUnique.mock.invocationCallOrder[1]);
  });
});
