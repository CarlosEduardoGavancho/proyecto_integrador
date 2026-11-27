// subscription (RN-04, D8): las lecturas pasan siempre; las escrituras exigen agencia activa y suscripción vigente.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma } = require('../../../src/config/prisma');
const subscription = require('../../../src/middlewares/subscription');
const { whereVigente } = require('../../../src/utils/vigencia');
const { reiniciar } = require('../mocks/utilesPrisma');

const authDe = (extra = {}) => ({ usuarioId: 7, rol: 'ADMIN_AGENCIA', agenciaId: 3, agenciaActiva: true, ...extra });
const ejecutar = async (metodo, auth) => {
  const next = jest.fn();
  await subscription({ method: metodo, auth }, {}, next);
  return next;
};
const errorDe = (next) => next.mock.calls[0][0];

const VIGENTE = { id: 1, agenciaId: 3, estado: 'ACTIVA', plan: { nombre: 'Básico' } };

beforeEach(() => {
  reiniciar(prisma);
  prisma.suscripcion.findFirst.mockResolvedValue(VIGENTE);
});

describe('subscription: lecturas', () => {
  it.each(['GET', 'HEAD', 'OPTIONS'])('%s con agencia inactiva y sin suscripción -> next() sin consultar la BD', async (metodo) => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    const next = await ejecutar(metodo, authDe({ agenciaActiva: false }));
    expect(next).toHaveBeenCalledWith();
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });
});

describe('subscription: escrituras', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s con agencia inactiva -> 403 AGENCIA_INACTIVA', async (metodo) => {
    const next = await ejecutar(metodo, authDe({ agenciaActiva: false }));
    const err = errorDe(next);
    expect(err.status).toBe(403);
    expect(err.code).toBe('AGENCIA_INACTIVA');
    expect(err.message).toMatch(/solo se permiten consultas/);
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('POST sin suscripción vigente -> 403 SUSCRIPCION_NO_VIGENTE', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    const next = await ejecutar('POST', authDe());
    const err = errorDe(next);
    expect(err.status).toBe(403);
    expect(err.code).toBe('SUSCRIPCION_NO_VIGENTE');
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])('%s con suscripción vigente -> next() sin error', async (metodo) => {
    const next = await ejecutar(metodo, authDe());
    expect(next).toHaveBeenCalledWith();
  });

  it('consulta la suscripción de la agencia del token con whereVigente() y su plan', async () => {
    await ejecutar('POST', authDe({ agenciaId: 3 }));
    expect(prisma.suscripcion.findFirst).toHaveBeenCalledTimes(1);
    expect(prisma.suscripcion.findFirst).toHaveBeenCalledWith({
      where: { agenciaId: 3, ...whereVigente() },
      include: { plan: true },
    });
  });

  it('la vigencia pedida es ACTIVA con fechaInicio <= hoy <= fechaFin (ambos extremos inclusive)', async () => {
    await ejecutar('PUT', authDe());
    const { where } = prisma.suscripcion.findFirst.mock.calls[0][0];
    expect(where.estado).toBe('ACTIVA');
    expect(where.fechaInicio.lte).toBeInstanceOf(Date);
    expect(where.fechaFin.gte).toBeInstanceOf(Date);
    expect(where.fechaInicio.lte.getTime()).toBe(where.fechaFin.gte.getTime());
  });

  it('agenciaActiva null en una escritura de usuario de agencia -> AGENCIA_INACTIVA (falla cerrado)', async () => {
    const next = await ejecutar('POST', authDe({ agenciaActiva: null }));
    expect(errorDe(next).code).toBe('AGENCIA_INACTIVA');
  });

  it('SUPER_ADMIN (agenciaId null) en una escritura -> 403 FORBIDDEN (nunca llega aquí, falla cerrado)', async () => {
    const next = await ejecutar('POST', authDe({ rol: 'SUPER_ADMIN', agenciaId: null, agenciaActiva: null }));
    const err = errorDe(next);
    expect(err.status).toBe(403);
    expect(err.code).toBe('FORBIDDEN');
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('un fallo de la BD se propaga a next(err)', async () => {
    const fallo = new Error('BD caída');
    prisma.suscripcion.findFirst.mockRejectedValue(fallo);
    const next = await ejecutar('POST', authDe());
    expect(errorDe(next)).toBe(fallo);
  });

  it('una escritura sin req.auth es un error de programación', async () => {
    const next = jest.fn();
    await subscription({ method: 'POST' }, {}, next);
    expect(next.mock.calls[0][0].message).toMatch(/subscription sin authenticate/);
  });
});
