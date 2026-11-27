// Servicio de planes (RF-06, RN-05): nombre único, PLAN_EN_USO y límites null = ilimitado.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma, Prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/plataforma/planes.service');
const { reiniciar, capturar } = require('../mocks/utilesPrisma');

const PLAN = {
  id: 2, nombre: 'Profesional', precioMensual: '99.00', activo: true, maxUsuarios: 10, maxReservasMes: null, maxPaquetes: 50,
};

beforeEach(() => reiniciar(prisma));

describe('listar', () => {
  it('orden precioMensual asc, id asc; paginación y filtro activo', async () => {
    prisma.plan.count.mockResolvedValue(11);
    prisma.plan.findMany.mockResolvedValue([PLAN]);
    const r = await service.listar({ page: 2, limit: 5, activo: true });
    expect(prisma.plan.findMany).toHaveBeenCalledWith({
      where: { activo: true }, orderBy: [{ precioMensual: 'asc' }, { id: 'asc' }], skip: 5, take: 5,
    });
    expect(r).toEqual({ items: [PLAN], page: 2, limit: 5, total: 11 });
  });

  it('sin filtro no añade where', async () => {
    prisma.plan.count.mockResolvedValue(0);
    prisma.plan.findMany.mockResolvedValue([]);
    await service.listar({});
    expect(prisma.plan.findMany.mock.calls[0][0].where).toEqual({});
  });
});

describe('obtener', () => {
  it('devuelve el plan con agenciasConSuscripcionActiva', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.suscripcion.count.mockResolvedValue(4);
    expect(await service.obtener(2)).toEqual({ ...PLAN, agenciasConSuscripcionActiva: 4 });
    expect(prisma.suscripcion.count).toHaveBeenCalledWith({ where: { planId: 2, estado: 'ACTIVA' } });
  });

  it('inexistente -> 404', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    expect((await capturar(() => service.obtener(9))).status).toBe(404);
  });
});

describe('crear', () => {
  const datos = { nombre: 'Nuevo', precioMensual: '10.00', maxUsuarios: null, maxReservasMes: null, maxPaquetes: null };

  it('nombre repetido -> 409 PLAN_DUPLICADO sin crear', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    const err = await capturar(() => service.crear({ ...datos, nombre: 'Profesional' }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('PLAN_DUPLICADO');
    expect(prisma.plan.create).not.toHaveBeenCalled();
  });

  it('crea con los datos tal cual (límites null = ilimitado)', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    prisma.plan.create.mockResolvedValue({ id: 3, ...datos, activo: true });
    const r = await service.crear(datos);
    expect(prisma.plan.create).toHaveBeenCalledWith({ data: datos });
    expect(r.maxUsuarios).toBeNull();
  });
});

describe('actualizar', () => {
  it('inexistente -> 404', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    expect((await capturar(() => service.actualizar(9, { activo: false }))).status).toBe(404);
    expect(prisma.plan.update).not.toHaveBeenCalled();
  });

  it('nombre de OTRO plan -> 409 PLAN_DUPLICADO', async () => {
    prisma.plan.findUnique
      .mockResolvedValueOnce(PLAN) // buscar(id)
      .mockResolvedValueOnce({ ...PLAN, id: 7 }); // otro con ese nombre
    const err = await capturar(() => service.actualizar(2, { nombre: 'Básico' }));
    expect(err.code).toBe('PLAN_DUPLICADO');
    expect(prisma.plan.update).not.toHaveBeenCalled();
  });

  it('el mismo nombre del propio plan no es duplicado', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.plan.update.mockResolvedValue(PLAN);
    await expect(service.actualizar(2, { nombre: 'Profesional', maxPaquetes: 5 })).resolves.toBe(PLAN);
    expect(prisma.plan.update).toHaveBeenCalledWith({ where: { id: 2 }, data: { nombre: 'Profesional', maxPaquetes: 5 } });
  });

  it('bajar un límite por debajo del uso actual está permitido (no consulta el uso)', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.plan.update.mockResolvedValue({ ...PLAN, maxUsuarios: 1 });
    await expect(service.actualizar(2, { maxUsuarios: 1 })).resolves.toMatchObject({ maxUsuarios: 1 });
    expect(prisma.usuario.count).not.toHaveBeenCalled();
  });

  it('sin cambiar el nombre no consulta duplicados', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.plan.update.mockResolvedValue(PLAN);
    await service.actualizar(2, { activo: false });
    expect(prisma.plan.findUnique).toHaveBeenCalledTimes(1);
  });
});

describe('eliminar', () => {
  it('inexistente -> 404', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    expect((await capturar(() => service.eliminar(9))).status).toBe(404);
  });

  it('con suscripciones (de cualquier estado) -> 409 PLAN_EN_USO y no borra', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.suscripcion.count.mockResolvedValue(1);
    const err = await capturar(() => service.eliminar(2));
    expect(err.status).toBe(409);
    expect(err.code).toBe('PLAN_EN_USO');
    expect(prisma.suscripcion.count).toHaveBeenCalledWith({ where: { planId: 2 } });
    expect(prisma.plan.delete).not.toHaveBeenCalled();
  });

  it('sin suscripciones -> borra', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.suscripcion.count.mockResolvedValue(0);
    await expect(service.eliminar(2)).resolves.toBeUndefined();
    expect(prisma.plan.delete).toHaveBeenCalledWith({ where: { id: 2 } });
  });

  it('carrera: la clave foránea (P2003) al borrar se traduce a PLAN_EN_USO', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.suscripcion.count.mockResolvedValue(0);
    prisma.plan.delete.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('fk', { code: 'P2003' }));
    expect((await capturar(() => service.eliminar(2))).code).toBe('PLAN_EN_USO');
  });

  it('otros errores al borrar se propagan', async () => {
    prisma.plan.findUnique.mockResolvedValue(PLAN);
    prisma.suscripcion.count.mockResolvedValue(0);
    const fallo = new Error('conexión perdida');
    prisma.plan.delete.mockRejectedValue(fallo);
    expect(await capturar(() => service.eliminar(2))).toBe(fallo);
  });
});
