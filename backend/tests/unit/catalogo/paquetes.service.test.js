// Paquetes: RN-05 (límite de paquetes activos del plan) al crear y al reactivar; RN-17 al eliminar.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/catalogo/paquetes.service');
const { reiniciar, consultasSql, capturar } = require('../mocks/utilesPrisma');

const CTX = { agenciaId: 1, usuarioId: 10, rol: 'ADMIN_AGENCIA' };
const DATOS = { nombre: 'Cusco', destino: 'Cusco', tipo: 'NACIONAL', duracionDias: 4, precioPersona: '500.00' };
const PAQUETE = { id: 8, agenciaId: 1, ...DATOS, activo: true };
const SUSCRIPCION = { id: 1, plan: { nombre: 'Básico', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 } };

beforeEach(() => {
  reiniciar(prisma);
  prisma.suscripcion.findFirst.mockResolvedValue(SUSCRIPCION);
  prisma.paquete.count.mockResolvedValue(0);
  prisma.paquete.create.mockImplementation(async ({ data }) => ({ id: 8, ...data }));
  prisma.paquete.update.mockImplementation(async ({ data }) => ({ ...PAQUETE, ...data }));
});

describe('crear (RN-05)', () => {
  it('bloquea la agencia (FOR UPDATE) y verifica el límite antes de crear', async () => {
    await service.crear(CTX, DATOS);
    expect(consultasSql(prisma)).toHaveLength(1);
    expect(consultasSql(prisma)[0]).toMatch(/FROM agencias.*FOR UPDATE/s);
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.paquete.count.mock.invocationCallOrder[0]);
    expect(prisma.paquete.count.mock.invocationCallOrder[0]).toBeLessThan(prisma.paquete.create.mock.invocationCallOrder[0]);
    expect(prisma.paquete.count).toHaveBeenCalledWith({ where: { agenciaId: 1, activo: true } });
    expect(prisma.paquete.create).toHaveBeenCalledWith({ data: DATOS });
  });

  it('con el límite alcanzado -> 409 LIMITE_PLAN y no crea', async () => {
    prisma.paquete.count.mockResolvedValue(10);
    const err = await capturar(() => service.crear(CTX, DATOS));
    expect(err.status).toBe(409);
    expect(err.code).toBe('LIMITE_PLAN');
    expect(err.details).toEqual({ recurso: 'paquetes', limite: 10, usados: 10 });
    expect(prisma.paquete.create).not.toHaveBeenCalled();
  });

  it('un paquete que nace inactivo no consume cupo: ni bloquea ni verifica', async () => {
    prisma.paquete.count.mockResolvedValue(10);
    await service.crear(CTX, { ...DATOS, activo: false });
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(prisma.paquete.count).not.toHaveBeenCalled();
    expect(prisma.paquete.create).toHaveBeenCalledWith({ data: { ...DATOS, activo: false } });
  });

  it('activo: true explícito sí verifica', async () => {
    prisma.paquete.count.mockResolvedValue(10);
    expect((await capturar(() => service.crear(CTX, { ...DATOS, activo: true }))).code).toBe('LIMITE_PLAN');
  });

  it('plan con maxPaquetes null (ilimitado) -> crea sin contar', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue({ id: 1, plan: { ...SUSCRIPCION.plan, maxPaquetes: null } });
    await service.crear(CTX, DATOS);
    expect(prisma.paquete.count).not.toHaveBeenCalled();
    expect(prisma.paquete.create).toHaveBeenCalled();
  });

  it('sin suscripción vigente -> 403 SUSCRIPCION_NO_VIGENTE (defensivo)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    const err = await capturar(() => service.crear(CTX, DATOS));
    expect(err.status).toBe(403);
    expect(err.code).toBe('SUSCRIPCION_NO_VIGENTE');
  });
});

describe('actualizar (RN-05 solo en la reactivación)', () => {
  it('reactivar un paquete inactivo con el límite alcanzado -> 409 LIMITE_PLAN', async () => {
    prisma.paquete.findFirst.mockResolvedValue({ ...PAQUETE, activo: false });
    prisma.paquete.count.mockResolvedValue(10);
    const err = await capturar(() => service.actualizar(CTX, 8, { activo: true }));
    expect(err.code).toBe('LIMITE_PLAN');
    expect(prisma.paquete.update).not.toHaveBeenCalled();
  });

  it('reactivar con cupo disponible -> actualiza, con la agencia bloqueada antes de leer el paquete', async () => {
    prisma.paquete.findFirst.mockResolvedValue({ ...PAQUETE, activo: false });
    prisma.paquete.count.mockResolvedValue(9);
    const r = await service.actualizar(CTX, 8, { activo: true });
    expect(r.activo).toBe(true);
    expect(prisma.paquete.update).toHaveBeenCalledWith({ where: { id: 8 }, data: { activo: true } });
    expect(prisma.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(prisma.paquete.findFirst.mock.invocationCallOrder[0]);
  });

  it('activo: true sobre un paquete que ya estaba activo no cuenta contra el límite', async () => {
    prisma.paquete.findFirst.mockResolvedValue(PAQUETE);
    prisma.paquete.count.mockResolvedValue(10);
    await expect(service.actualizar(CTX, 8, { activo: true, nombre: 'X' })).resolves.toBeDefined();
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('paquete inexistente al reactivar -> 404 antes de verificar el límite', async () => {
    prisma.paquete.findFirst.mockResolvedValue(null);
    prisma.paquete.count.mockResolvedValue(10);
    const err = await capturar(() => service.actualizar(CTX, 99, { activo: true }));
    expect(err.status).toBe(404);
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('desactivar o editar otros campos: sin transacción, sin bloqueo y sin verificar el límite', async () => {
    prisma.paquete.findFirst.mockResolvedValue(PAQUETE);
    prisma.paquete.count.mockResolvedValue(10);
    await service.actualizar(CTX, 8, { activo: false });
    await service.actualizar(CTX, 8, { nombre: 'Nuevo' });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(prisma.paquete.count).not.toHaveBeenCalled();
    expect(prisma.paquete.update).toHaveBeenCalledTimes(2);
  });

  it('editar un paquete inexistente -> 404', async () => {
    prisma.paquete.findFirst.mockResolvedValue(null);
    expect((await capturar(() => service.actualizar(CTX, 99, { nombre: 'X' }))).status).toBe(404);
    expect(prisma.paquete.update).not.toHaveBeenCalled();
  });
});

describe('eliminar (RN-17)', () => {
  it('con salidas que tienen reservas -> 409 TIENE_RESERVAS', async () => {
    prisma.paquete.findFirst.mockResolvedValue(PAQUETE);
    prisma.reserva.count.mockResolvedValue(2);
    const err = await capturar(() => service.eliminar(CTX, 8));
    expect(err.status).toBe(409);
    expect(err.code).toBe('TIENE_RESERVAS');
    expect(err.details).toEqual({ reservas: 2 });
    expect(prisma.paquete.delete).not.toHaveBeenCalled();
  });

  it('sin reservas borra salidas y paquete', async () => {
    prisma.paquete.findFirst.mockResolvedValue(PAQUETE);
    prisma.reserva.count.mockResolvedValue(0);
    await service.eliminar(CTX, 8);
    expect(prisma.salida.deleteMany).toHaveBeenCalledWith({ where: { paqueteId: 8 } });
    expect(prisma.paquete.delete).toHaveBeenCalledWith({ where: { id: 8 } });
  });
});

describe('listar y obtener', () => {
  it('listar aplica filtros y orden', async () => {
    prisma.paquete.findMany.mockResolvedValue([PAQUETE]);
    prisma.paquete.count.mockResolvedValue(1);
    const r = await service.listar(CTX, { page: 1, limit: 10, destino: 'Cus', tipo: 'NACIONAL', activo: true, precioMin: 100, q: 'x' });
    const { where, orderBy } = prisma.paquete.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ destino: { contains: 'Cus' }, tipo: 'NACIONAL', activo: true, precioPersona: { gte: 100 } });
    expect(where.OR).toHaveLength(3);
    expect(orderBy).toEqual([{ nombre: 'asc' }, { id: 'asc' }]);
    expect(r.total).toBe(1);
  });

  it('obtener inexistente -> 404', async () => {
    prisma.paquete.findFirst.mockResolvedValue(null);
    expect((await capturar(() => service.obtener(CTX, 5))).status).toBe(404);
  });
});
