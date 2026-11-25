// Pruebas de integración del panel (GET /panel/resumen): reservas por estado e ingresos del mes según el
// alcance del rol (RN-18) y salidas próximas con cupo bajo (RN-10). Robustas frente al cambio de mes.
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const { hoyISO, aFechaDB, rangoMesActual } = require('../../src/utils/fechas');

const URL = '/api/v1/panel/resumen';
let esc;
let contadorDoc = 0;

const enDias = (n) => {
  const d = aFechaDB(hoyISO());
  d.setUTCDate(d.getUTCDate() + n);
  return d;
};

const pasajeros = (n) =>
  Array.from({ length: n }, () => {
    contadorDoc += 1;
    return { documento: String(50000000 + contadorDoc), nombres: 'Pas', apellidos: 'Panel' };
  });

const reservar = async (usuario, n) => {
  const res = await api.post('/api/v1/reservas').set(headersDe(usuario)).send({
    clienteId: esc.agA.cliente.id, salidaId: esc.agA.salida.id, pasajeros: pasajeros(n),
  });
  expect(res.status).toBe(201);
  return res.body.data;
};

const pagar = async (usuario, reservaId, monto) => {
  const res = await api.post(`/api/v1/reservas/${reservaId}/pagos`).set(headersDe(usuario))
    .send({ monto, metodo: 'EFECTIVO' });
  expect(res.status).toBe(201);
};

// Suma esperada de pagos de la agencia A dentro del mes, opcionalmente solo de reservas de un agente.
const esperadoMes = async ({ desde, hasta }, creadaPorId) => {
  const r = await prisma.pago.aggregate({
    where: {
      agenciaId: esc.agA.agencia.id,
      fechaPago: { gte: desde, lt: hasta },
      ...(creadaPorId ? { reserva: { creadaPorId } } : {}),
    },
    _sum: { monto: true },
  });
  return r._sum.monto ? r._sum.monto.toFixed(2) : '0.00';
};

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('GET /panel/resumen', () => {
  test('reservas por estado e ingresos del mes según el rol (RN-18)', async () => {
    const delAgente = await reservar(esc.agA.agente, 1); // total 500.00
    const delAgente2 = await reservar(esc.agA.agente2, 1);
    await pagar(esc.agA.agente, delAgente.id, '300.00');
    await pagar(esc.agA.agente2, delAgente2.id, '100.00');
    await api.patch(`/api/v1/reservas/${delAgente.id}/estado`).set(headersDe(esc.agA.agente))
      .send({ estado: 'CONFIRMADA' });

    const antes = rangoMesActual();
    const admin = await api.get(URL).set(headersDe(esc.agA.admin));
    const agente = await api.get(URL).set(headersDe(esc.agA.agente));
    const despues = rangoMesActual();

    expect(admin.status).toBe(200);
    expect(admin.body.data.reservasPorEstado).toEqual({ PENDIENTE: 1, CONFIRMADA: 1, COMPLETADA: 0, CANCELADA: 0 });
    expect(agente.body.data.reservasPorEstado).toEqual({ PENDIENTE: 0, CONFIRMADA: 1, COMPLETADA: 0, CANCELADA: 0 });

    // Solo se compara si el mes no cambió durante la prueba.
    if (antes.desde.getTime() === despues.desde.getTime()) {
      expect(admin.body.data.ingresosMes).toBe(await esperadoMes(antes));
      expect(agente.body.data.ingresosMes).toBe(await esperadoMes(antes, esc.agA.agente.id));
    }
    expect(typeof admin.body.data.ingresosMes).toBe('string');
  });

  test('salidas próximas: ABIERTAS en 30 días con cupo disponible <= 5', async () => {
    const base = { agenciaId: esc.agA.agencia.id, paqueteId: esc.agA.paquete.id };
    const baja = await prisma.salida.create({
      data: { ...base, fechaSalida: enDias(10), fechaRegreso: enDias(12), cupoTotal: 3 },
    });
    await prisma.salida.create({ data: { ...base, fechaSalida: enDias(5), fechaRegreso: enDias(7), cupoTotal: 20 } });
    await prisma.salida.create({
      data: { ...base, fechaSalida: enDias(8), fechaRegreso: enDias(9), cupoTotal: 2, estado: 'CERRADA' },
    });
    // La salida del fixture (+60 d, cupo 5) queda fuera de la ventana de 30 días.

    const res = await api.get(URL).set(headersDe(esc.agA.agente));
    expect(res.status).toBe(200);
    expect(res.body.data.salidasProximas.map((s) => s.id)).toEqual([baja.id]);
    expect(res.body.data.salidasProximas[0]).toEqual(
      expect.objectContaining({ cupoTotal: 3, cupoOcupado: 0, cupoDisponible: 3 }),
    );
  });
});
