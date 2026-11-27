// Servicio de agencias (RF-06, RN-01, RN-02, RN-04): alta atómica con admin y suscripción, listado y edición.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const bcrypt = require('bcryptjs');
const { prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/plataforma/agencias.service');
const { sumarDias } = require('../../../src/modules/plataforma/suscripciones.service');
const { USUARIO_PUBLICO } = require('../../../src/utils/usuarioPublico');
const { hoyISO, aFechaDB, aISOFecha } = require('../../../src/utils/fechas');
const { reiniciar, capturar } = require('../mocks/utilesPrisma');

const HOY = hoyISO();
const AHORA = new Date('2026-06-01T10:00:00Z');
const PLAN = {
  id: 2, nombre: 'Básico', precioMensual: '49.00', activo: true, maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10,
};
const AGENCIA = {
  id: 1, nombre: 'Agencia A', ruc: '20111111111', email: 'a@a.test', telefono: null, activa: true, createdAt: AHORA, updatedAt: AHORA,
};
const sub = (extra = {}) => ({
  id: 5, agenciaId: 1, planId: 2, estado: 'ACTIVA', createdAt: AHORA,
  fechaInicio: aFechaDB(HOY), fechaFin: aFechaDB(sumarDias(HOY, 30)), plan: PLAN, ...extra,
});
const DATOS = {
  agencia: { nombre: 'Nueva SAC', ruc: '20999999999', email: 'n@n.test', telefono: '999' },
  admin: { nombre: 'Admin', email: '  Admin@N.test ', password: 'Prueba1234!' },
};
const USUARIO = {
  id: 21, agenciaId: 1, nombre: 'Admin', email: 'admin@n.test', rol: 'ADMIN_AGENCIA', activo: true, createdAt: AHORA, updatedAt: AHORA,
};

beforeEach(() => {
  reiniciar(prisma);
  prisma.plan.findUnique.mockResolvedValue(PLAN);
  prisma.agencia.findUnique.mockResolvedValue(null);
  prisma.usuario.findUnique.mockResolvedValue(null);
  prisma.agencia.create.mockImplementation(async ({ data }) => ({ ...AGENCIA, ...data, id: 1 }));
  prisma.suscripcion.create.mockImplementation(async ({ data }) => ({ id: 5, createdAt: AHORA, ...data, plan: PLAN }));
  prisma.usuario.create.mockResolvedValue(USUARIO);
});

const nadaCreado = () => {
  expect(prisma.agencia.create).not.toHaveBeenCalled();
  expect(prisma.suscripcion.create).not.toHaveBeenCalled();
  expect(prisma.usuario.create).not.toHaveBeenCalled();
};

describe('crearConAdmin: argumentos', () => {
  it('exige exactamente uno de planId o planNombre', async () => {
    await expect(service.crearConAdmin({ ...DATOS })).rejects.toThrow(/exactamente uno/);
    await expect(service.crearConAdmin({ ...DATOS, planId: 2, planNombre: 'Básico' })).rejects.toThrow(/exactamente uno/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each([0, 367, 1.5, '30', -1])('dias inválido (%p) -> lanza', async (dias) => {
    await expect(service.crearConAdmin({ ...DATOS, planId: 2, dias })).rejects.toThrow(/dias/);
  });
});

describe('crearConAdmin: plan', () => {
  it('planId inexistente -> 404', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    const err = await capturar(() => service.crearConAdmin({ ...DATOS, planId: 9 }));
    expect(err.status).toBe(404);
    nadaCreado();
  });

  it('planId inactivo -> 409 PLAN_INACTIVO', async () => {
    prisma.plan.findUnique.mockResolvedValue({ ...PLAN, activo: false });
    const err = await capturar(() => service.crearConAdmin({ ...DATOS, planId: 2 }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('PLAN_INACTIVO');
    nadaCreado();
  });

  it('planNombre inexistente -> 409 PLAN_NO_DISPONIBLE', async () => {
    prisma.plan.findUnique.mockResolvedValue(null);
    const err = await capturar(() => service.crearConAdmin({ ...DATOS, planNombre: 'Básico' }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('PLAN_NO_DISPONIBLE');
    expect(prisma.plan.findUnique).toHaveBeenCalledWith({ where: { nombre: 'Básico' } });
    nadaCreado();
  });

  it('planNombre inactivo -> 409 PLAN_NO_DISPONIBLE', async () => {
    prisma.plan.findUnique.mockResolvedValue({ ...PLAN, activo: false });
    expect((await capturar(() => service.crearConAdmin({ ...DATOS, planNombre: 'Básico' }))).code).toBe('PLAN_NO_DISPONIBLE');
    nadaCreado();
  });
});

describe('crearConAdmin: unicidad (RN-02)', () => {
  it('RUC repetido -> 409 RUC_DUPLICADO y no crea nada', async () => {
    prisma.agencia.findUnique.mockResolvedValue({ id: 3 });
    const err = await capturar(() => service.crearConAdmin({ ...DATOS, planId: 2 }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('RUC_DUPLICADO');
    expect(prisma.agencia.findUnique).toHaveBeenCalledWith({ where: { ruc: '20999999999' }, select: { id: true } });
    nadaCreado();
  });

  it('email repetido en cualquier agencia -> 409 EMAIL_DUPLICADO (normalizado) y no crea nada', async () => {
    prisma.usuario.findUnique.mockResolvedValue({ id: 8 });
    const err = await capturar(() => service.crearConAdmin({ ...DATOS, planId: 2 }));
    expect(err.status).toBe(409);
    expect(err.code).toBe('EMAIL_DUPLICADO');
    expect(prisma.usuario.findUnique).toHaveBeenCalledWith({ where: { email: 'admin@n.test' }, select: { id: true } });
    nadaCreado();
  });

  it('el RUC se comprueba antes que el email', async () => {
    prisma.agencia.findUnique.mockResolvedValue({ id: 3 });
    prisma.usuario.findUnique.mockResolvedValue({ id: 8 });
    expect((await capturar(() => service.crearConAdmin({ ...DATOS, planId: 2 }))).code).toBe('RUC_DUPLICADO');
  });
});

describe('crearConAdmin: éxito', () => {
  it('crea agencia, suscripción ACTIVA (hoy .. hoy + dias) y ADMIN_AGENCIA en una sola transacción', async () => {
    const r = await service.crearConAdmin({ ...DATOS, planId: 2, dias: 45 });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(prisma.agencia.create).toHaveBeenCalledWith({
      data: { nombre: 'Nueva SAC', ruc: '20999999999', email: 'n@n.test', telefono: '999' },
    });
    const sdata = prisma.suscripcion.create.mock.calls[0][0].data;
    expect(sdata).toMatchObject({ agenciaId: 1, planId: 2, estado: 'ACTIVA' });
    expect(aISOFecha(sdata.fechaInicio)).toBe(HOY);
    expect(aISOFecha(sdata.fechaFin)).toBe(sumarDias(HOY, 45));

    const u = prisma.usuario.create.mock.calls[0][0];
    expect(u.data).toMatchObject({ agenciaId: 1, nombre: 'Admin', email: 'admin@n.test', rol: 'ADMIN_AGENCIA' });
    expect(u.select).toBe(USUARIO_PUBLICO);

    expect(r.admin).toBe(USUARIO);
    expect(r.suscripcion).toMatchObject({ estado: 'ACTIVA', fechaInicio: HOY, fechaFin: sumarDias(HOY, 45), vigente: true });
    expect(r.agencia).toMatchObject({ id: 1, ruc: '20999999999' });
    expect(r.agencia.suscripcionActual.vigente).toBe(true);
  });

  it('guarda el hash de la contraseña (no la contraseña) y calculado antes de la transacción', async () => {
    const espia = jest.spyOn(bcrypt, 'hash');
    await service.crearConAdmin({ ...DATOS, planId: 2 });
    const { passwordHash } = prisma.usuario.create.mock.calls[0][0].data;
    expect(passwordHash).not.toBe('Prueba1234!');
    expect(await bcrypt.compare('Prueba1234!', passwordHash)).toBe(true);
    expect(prisma.usuario.create.mock.calls[0][0].data).not.toHaveProperty('password');
    expect(espia.mock.invocationCallOrder[0]).toBeLessThan(prisma.$transaction.mock.invocationCallOrder[0]);
    espia.mockRestore();
  });

  it('dias por defecto = 30; teléfono ausente se guarda como null', async () => {
    const { telefono, ...sinTelefono } = DATOS.agencia; // eslint-disable-line no-unused-vars
    await service.crearConAdmin({ ...DATOS, agencia: sinTelefono, planNombre: 'Básico' });
    expect(aISOFecha(prisma.suscripcion.create.mock.calls[0][0].data.fechaFin)).toBe(sumarDias(HOY, 30));
    expect(prisma.agencia.create.mock.calls[0][0].data.telefono).toBeNull();
  });
});

describe('listar', () => {
  it('sin agencias devuelve la página vacía sin consultar suscripciones', async () => {
    prisma.agencia.count.mockResolvedValue(0);
    prisma.agencia.findMany.mockResolvedValue([]);
    expect(await service.listar({ page: 1, limit: 10 })).toEqual({ items: [], page: 1, limit: 10, total: 0 });
    expect(prisma.suscripcion.findMany).not.toHaveBeenCalled();
  });

  it('arma suscripcionActual (la ACTIVA, aunque esté vencida por fecha) y usuariosActivos por agencia, sin N+1', async () => {
    prisma.agencia.count.mockResolvedValue(2);
    prisma.agencia.findMany.mockResolvedValue([AGENCIA, { ...AGENCIA, id: 2, nombre: 'B' }]);
    prisma.suscripcion.findMany.mockResolvedValue([
      sub({ id: 9, agenciaId: 1, estado: 'VENCIDA', createdAt: new Date('2026-05-01') }),
      sub({ id: 10, agenciaId: 1, estado: 'ACTIVA', createdAt: new Date('2026-04-01'), fechaFin: aFechaDB(sumarDias(HOY, -2)) }),
    ]);
    prisma.usuario.groupBy.mockResolvedValue([{ agenciaId: 1, _count: { _all: 3 } }]);

    const r = await service.listar({ page: 1, limit: 10, q: 'a', activa: true });

    expect(prisma.suscripcion.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.usuario.groupBy).toHaveBeenCalledTimes(1);
    expect(r.items[0].suscripcionActual).toMatchObject({ id: 10, estado: 'ACTIVA', vigente: false });
    expect(r.items[0].usuariosActivos).toBe(3);
    expect(r.items[1].suscripcionActual).toBeNull();
    expect(r.items[1].usuariosActivos).toBe(0);
    expect(prisma.agencia.findMany.mock.calls[0][0].where).toEqual({
      OR: [{ nombre: { contains: 'a' } }, { ruc: { contains: 'a' } }, { email: { contains: 'a' } }],
      activa: true,
    });
    expect(prisma.agencia.findMany.mock.calls[0][0].orderBy).toEqual([{ nombre: 'asc' }, { id: 'asc' }]);
  });

  it('el listado no expone datos de usuarios, solo el conteo', async () => {
    prisma.agencia.count.mockResolvedValue(1);
    prisma.agencia.findMany.mockResolvedValue([AGENCIA]);
    prisma.suscripcion.findMany.mockResolvedValue([]);
    prisma.usuario.groupBy.mockResolvedValue([]);
    const [a] = (await service.listar({})).items;
    expect(Object.keys(a).sort()).toEqual([
      'activa', 'createdAt', 'email', 'id', 'nombre', 'ruc', 'suscripcionActual', 'telefono', 'updatedAt', 'usuariosActivos',
    ]);
  });
});

describe('obtener', () => {
  it('inexistente -> 404', async () => {
    prisma.agencia.findUnique.mockResolvedValue(null);
    expect((await capturar(() => service.obtener(9))).status).toBe(404);
  });

  it('devuelve agencia con suscripciones (DTO) y consumo', async () => {
    prisma.agencia.findUnique.mockResolvedValue(AGENCIA);
    prisma.suscripcion.findMany.mockResolvedValue([sub()]);
    prisma.suscripcion.findFirst.mockResolvedValue(sub());
    prisma.usuario.count.mockResolvedValue(2);
    prisma.reserva.count.mockResolvedValue(5);
    prisma.paquete.count.mockResolvedValue(1);
    const r = await service.obtener(1);
    expect(r.suscripciones).toHaveLength(1);
    expect(r.suscripciones[0].fechaInicio).toBe(HOY);
    expect(r.suscripcionActual.id).toBe(5);
    expect(r.consumo).toEqual({
      usuarios: { usados: 2, limite: 3 }, reservasMes: { usados: 5, limite: 50 }, paquetes: { usados: 1, limite: 10 },
    });
  });
});

describe('actualizar', () => {
  it('inexistente -> 404 sin escribir', async () => {
    prisma.agencia.findUnique.mockResolvedValue(null);
    expect((await capturar(() => service.actualizar(9, { activa: false }))).status).toBe(404);
    expect(prisma.agencia.update).not.toHaveBeenCalled();
  });

  it('actualiza y devuelve la agencia con su suscripción actual', async () => {
    prisma.agencia.findUnique.mockResolvedValue(AGENCIA);
    prisma.agencia.update.mockResolvedValue({ ...AGENCIA, activa: false });
    prisma.suscripcion.findFirst.mockResolvedValue(sub());
    const r = await service.actualizar(1, { activa: false });
    expect(prisma.agencia.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { activa: false } });
    expect(r.activa).toBe(false);
    expect(r.suscripcionActual.id).toBe(5);
  });
});
