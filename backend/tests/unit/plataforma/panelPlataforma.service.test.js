// Panel de plataforma (D14, RN-01): solo cifras de agencias, suscripciones, planes y usuarios; ingreso en Decimal.
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/panel/plataforma.service');
const { reiniciar } = require('../mocks/utilesPrisma');

beforeEach(() => reiniciar(prisma));

describe('panel de plataforma', () => {
  it('calcula totales, vigentes por plan e ingreso mensual estimado con Decimal', async () => {
    prisma.agencia.count.mockResolvedValueOnce(5).mockResolvedValueOnce(4);
    prisma.suscripcion.groupBy.mockResolvedValue([
      { planId: 1, _count: { _all: 2 } }, { planId: 2, _count: { _all: 1 } },
    ]);
    prisma.suscripcion.count.mockResolvedValueOnce(1).mockResolvedValueOnce(2).mockResolvedValueOnce(3);
    prisma.plan.findMany.mockResolvedValue([
      { id: 1, nombre: 'Básico', precioMensual: '49.10' },
      { id: 2, nombre: 'Pro', precioMensual: '99.00' },
      { id: 3, nombre: 'Sin uso', precioMensual: '10.00' },
    ]);
    prisma.usuario.count.mockResolvedValue(12);

    const r = await service.obtener();

    expect(r.agencias).toEqual({ total: 5, activas: 4, inactivas: 1 });
    expect(r.suscripciones).toEqual({ vigentes: 3, activasVencidasPorFecha: 1, suspendidas: 2, vencidas: 3 });
    expect(r.planes.map((p) => [p.id, p.agenciasVigentes])).toEqual([[1, 2], [2, 1], [3, 0]]);
    expect(r.usuariosActivos).toBe(12);
    expect(r.ingresoMensualEstimado).toBe('197.20'); // 2 x 49.10 + 99.00
  });

  it('no cuenta SUPER_ADMIN y no consulta clientes, reservas ni pagos (RN-01)', async () => {
    prisma.agencia.count.mockResolvedValue(0);
    prisma.suscripcion.groupBy.mockResolvedValue([]);
    prisma.suscripcion.count.mockResolvedValue(0);
    prisma.plan.findMany.mockResolvedValue([]);
    prisma.usuario.count.mockResolvedValue(0);

    const r = await service.obtener();

    expect(prisma.usuario.count).toHaveBeenCalledWith({ where: { activo: true, rol: { not: 'SUPER_ADMIN' } } });
    for (const modelo of ['cliente', 'reserva', 'pago']) {
      for (const op of Object.values(prisma[modelo])) expect(op).not.toHaveBeenCalled();
    }
    expect(r.ingresoMensualEstimado).toBe('0.00');
    expect(Object.keys(r).sort()).toEqual(['agencias', 'ingresoMensualEstimado', 'planes', 'suscripciones', 'usuariosActivos']);
  });
});
