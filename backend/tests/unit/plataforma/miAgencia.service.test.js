// Mi agencia (RF-08, RN-04, RN-05): datos propios, suscripción actual, consumo y soloLectura.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/plataforma/miAgencia.service');
const { sumarDias } = require('../../../src/modules/plataforma/suscripciones.service');
const { hoyISO, aFechaDB } = require('../../../src/utils/fechas');
const { reiniciar, capturar } = require('../mocks/utilesPrisma');

const HOY = hoyISO();
const CTX = { agenciaId: 1, usuarioId: 10, rol: 'ADMIN_AGENCIA' };
const PLAN = { id: 2, nombre: 'Básico', precioMensual: '49.00', activo: true, maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: null };
const AGENCIA = { id: 1, nombre: 'A', ruc: '20111111111', email: 'a@a.test', telefono: '1', activa: true, createdAt: new Date(), updatedAt: new Date() };
const sub = (extra = {}) => ({
  id: 5, agenciaId: 1, planId: 2, estado: 'ACTIVA', createdAt: new Date(),
  fechaInicio: aFechaDB(sumarDias(HOY, -5)), fechaFin: aFechaDB(sumarDias(HOY, 25)), plan: PLAN, ...extra,
});

beforeEach(() => {
  reiniciar(prisma);
  prisma.agencia.findUnique.mockResolvedValue(AGENCIA);
  prisma.suscripcion.findFirst.mockResolvedValue(sub());
  prisma.usuario.count.mockResolvedValue(2);
  prisma.reserva.count.mockResolvedValue(7);
  prisma.paquete.count.mockResolvedValue(4);
});

describe('mi-agencia', () => {
  it('usa SIEMPRE la agencia del contexto', async () => {
    await service.obtener(CTX);
    expect(prisma.agencia.findUnique).toHaveBeenCalledWith({ where: { id: 1 } });
    expect(prisma.usuario.count).toHaveBeenCalledWith({ where: { agenciaId: 1, activo: true } });
  });

  it('devuelve agencia, suscripción, consumo y soloLectura=false con todo en regla', async () => {
    const r = await service.obtener(CTX);
    expect(r.agencia).toEqual({
      id: 1, nombre: 'A', ruc: '20111111111', email: 'a@a.test', telefono: '1', activa: true,
    });
    expect(r.suscripcion).toMatchObject({ id: 5, vigente: true });
    expect(r.consumo).toEqual({
      usuarios: { usados: 2, limite: 3 }, reservasMes: { usados: 7, limite: 50 }, paquetes: { usados: 4, limite: null },
    });
    expect(r.soloLectura).toBe(false);
  });

  it('agencia inactiva -> soloLectura true', async () => {
    prisma.agencia.findUnique.mockResolvedValue({ ...AGENCIA, activa: false });
    expect((await service.obtener(CTX)).soloLectura).toBe(true);
  });

  it('suscripción vencida por fecha -> soloLectura true y límites null en el consumo', async () => {
    prisma.suscripcion.findFirst.mockImplementation(async ({ where }) => (
      where.fechaFin ? null : sub({ fechaFin: aFechaDB(sumarDias(HOY, -1)) })
    ));
    const r = await service.obtener(CTX);
    expect(r.suscripcion.vigente).toBe(false);
    expect(r.soloLectura).toBe(true);
    expect(r.consumo.usuarios.limite).toBeNull();
  });

  it('sin ninguna suscripción -> suscripcion null y soloLectura true', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    const r = await service.obtener(CTX);
    expect(r.suscripcion).toBeNull();
    expect(r.soloLectura).toBe(true);
  });

  it('agencia inexistente -> 404', async () => {
    prisma.agencia.findUnique.mockResolvedValue(null);
    expect((await capturar(() => service.obtener(CTX))).status).toBe(404);
  });
});
