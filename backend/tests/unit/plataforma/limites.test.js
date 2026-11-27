// RN-05 (límites del plan) y vigencia (RN-04), D10: con un tx simulado.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma } = require('../../../src/config/prisma');
const { rangoMesActual } = require('../../../src/utils/fechas');
const { whereVigente } = require('../../../src/utils/vigencia');
const limites = require('../../../src/modules/plataforma/limites');
const { reiniciar, textoSql, capturar } = require('../mocks/utilesPrisma');

const tx = prisma; // el mock expone el mismo cliente como tx
const PLAN = {
  nombre: 'Básico', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10,
};
const vigente = (plan = {}) => ({ id: 1, agenciaId: 5, estado: 'ACTIVA', plan: { ...PLAN, ...plan } });

beforeEach(() => {
  reiniciar(prisma);
  prisma.suscripcion.findFirst.mockResolvedValue(vigente());
  prisma.usuario.count.mockResolvedValue(0);
  prisma.reserva.count.mockResolvedValue(0);
  prisma.paquete.count.mockResolvedValue(0);
});

describe('bloquearAgencia', () => {
  it('emite SELECT ... FOR UPDATE sobre la fila de la agencia con el id como parámetro', async () => {
    await limites.bloquearAgencia(tx, 5);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    const consulta = prisma.$queryRaw.mock.calls[0][0];
    expect(textoSql(consulta)).toMatch(/SELECT id FROM agencias WHERE id = \?\s+FOR UPDATE/);
    expect(consulta.values).toEqual([5]);
  });
});

describe('suscripcionVigente', () => {
  it('consulta con la agencia, whereVigente() e include plan', async () => {
    const r = await limites.suscripcionVigente(prisma, 5);
    expect(prisma.suscripcion.findFirst).toHaveBeenCalledWith({
      where: { agenciaId: 5, ...whereVigente() }, include: { plan: true },
    });
    expect(r.plan.nombre).toBe('Básico');
  });

  it('sin fila -> null (también con undefined)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    expect(await limites.suscripcionVigente(prisma, 5)).toBeNull();
    prisma.suscripcion.findFirst.mockResolvedValue(undefined);
    expect(await limites.suscripcionVigente(prisma, 5)).toBeNull();
  });
});

describe('verificarLimite', () => {
  it('límite null (ilimitado) -> no cuenta y no falla', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(vigente({ maxUsuarios: null, maxReservasMes: null, maxPaquetes: null }));
    for (const recurso of ['usuarios', 'reservasMes', 'paquetes']) {
      await expect(limites.verificarLimite(tx, 5, recurso)).resolves.toBeUndefined();
    }
    expect(prisma.usuario.count).not.toHaveBeenCalled();
    expect(prisma.reserva.count).not.toHaveBeenCalled();
    expect(prisma.paquete.count).not.toHaveBeenCalled();
  });

  it('usados < límite -> ok', async () => {
    prisma.usuario.count.mockResolvedValue(2);
    await expect(limites.verificarLimite(tx, 5, 'usuarios')).resolves.toBeUndefined();
  });

  it('usados === límite -> 409 LIMITE_PLAN con details { recurso, limite, usados }', async () => {
    prisma.usuario.count.mockResolvedValue(3);
    const err = await capturar(() => limites.verificarLimite(tx, 5, 'usuarios'));
    expect(err.status).toBe(409);
    expect(err.code).toBe('LIMITE_PLAN');
    expect(err.details).toEqual({ recurso: 'usuarios', limite: 3, usados: 3 });
    expect(err.message).toMatch(/Básico/);
  });

  it('usados > límite (plan reducido) -> 409 LIMITE_PLAN', async () => {
    prisma.paquete.count.mockResolvedValue(12);
    const err = await capturar(() => limites.verificarLimite(tx, 5, 'paquetes'));
    expect(err.code).toBe('LIMITE_PLAN');
    expect(err.details).toEqual({ recurso: 'paquetes', limite: 10, usados: 12 });
  });

  it('sin suscripción vigente -> 403 SUSCRIPCION_NO_VIGENTE (defensivo)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    const err = await capturar(() => limites.verificarLimite(tx, 5, 'usuarios'));
    expect(err.status).toBe(403);
    expect(err.code).toBe('SUSCRIPCION_NO_VIGENTE');
    expect(prisma.usuario.count).not.toHaveBeenCalled();
  });

  it('usuarios cuenta solo los activos de la agencia', async () => {
    await limites.verificarLimite(tx, 5, 'usuarios');
    expect(prisma.usuario.count).toHaveBeenCalledWith({ where: { agenciaId: 5, activo: true } });
  });

  it('paquetes cuenta solo los activos de la agencia', async () => {
    await limites.verificarLimite(tx, 5, 'paquetes');
    expect(prisma.paquete.count).toHaveBeenCalledWith({ where: { agenciaId: 5, activo: true } });
  });

  it('reservasMes cuenta con rangoMesActual() e incluye las canceladas (sin filtro de estado)', async () => {
    await limites.verificarLimite(tx, 5, 'reservasMes');
    const { desde, hasta } = rangoMesActual();
    expect(prisma.reserva.count).toHaveBeenCalledWith({
      where: { agenciaId: 5, createdAt: { gte: desde, lt: hasta } },
    });
    expect(prisma.reserva.count.mock.calls[0][0].where.estado).toBeUndefined();
  });

  it('reservasMes: 50 de 50 -> LIMITE_PLAN con recurso reservasMes', async () => {
    prisma.reserva.count.mockResolvedValue(50);
    const err = await capturar(() => limites.verificarLimite(tx, 5, 'reservasMes'));
    expect(err.details).toEqual({ recurso: 'reservasMes', limite: 50, usados: 50 });
  });

  it('recurso desconocido -> lanza (error de programación)', async () => {
    await expect(limites.verificarLimite(tx, 5, 'clientes')).rejects.toThrow(/desconocido/);
  });
});

describe('contarUso', () => {
  it('recurso desconocido -> lanza', async () => {
    await expect(limites.contarUso(prisma, 5, 'otro')).rejects.toThrow(/desconocido/);
  });
});

describe('consumo', () => {
  it('con suscripción vigente devuelve usados y límites del plan', async () => {
    prisma.usuario.count.mockResolvedValue(2);
    prisma.reserva.count.mockResolvedValue(7);
    prisma.paquete.count.mockResolvedValue(4);
    expect(await limites.consumo(prisma, 5)).toEqual({
      usuarios: { usados: 2, limite: 3 },
      reservasMes: { usados: 7, limite: 50 },
      paquetes: { usados: 4, limite: 10 },
    });
  });

  it('plan con límites null -> limite null (ilimitado)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(vigente({ maxUsuarios: null }));
    expect((await limites.consumo(prisma, 5)).usuarios.limite).toBeNull();
  });

  it('sin suscripción vigente -> limite null en todos, pero cuenta el uso', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    prisma.usuario.count.mockResolvedValue(1);
    expect(await limites.consumo(prisma, 5)).toEqual({
      usuarios: { usados: 1, limite: null },
      reservasMes: { usados: 0, limite: null },
      paquetes: { usados: 0, limite: null },
    });
  });
});
