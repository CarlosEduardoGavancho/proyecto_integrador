// Pruebas de integración de pagos y de los cambios de estado que dependen de ellos.
// Cubre RN-13 (adelanto), RN-14 (pagos), RN-15 (saldo), RN-16 (cancelación) y RN-18 (completar solo ADMIN).
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const { hoyISO } = require('../../src/utils/fechas');

let esc;
let hAdmin;
let hAgente;
let hAgente2;
let contadorDoc = 0;

const pasajeros = (n) =>
  Array.from({ length: n }, (_, i) => {
    contadorDoc += 1;
    return { documento: String(30000000 + contadorDoc), nombres: `Pasajero${i}`, apellidos: 'Pago' };
  });

// Reserva de 2 pasajeros: total 1000.00 y adelanto mínimo 300.00.
const crearReserva = async (headers, n = 2) => {
  const res = await api.post('/api/v1/reservas').set(headers).send({
    clienteId: esc.agA.cliente.id,
    salidaId: esc.agA.salida.id,
    pasajeros: pasajeros(n),
  });
  expect(res.status).toBe(201);
  return res.body.data;
};

const pagar = (headers, reservaId, cuerpo) =>
  api.post(`/api/v1/reservas/${reservaId}/pagos`).set(headers).send({ metodo: 'EFECTIVO', ...cuerpo });

const cambiarEstado = (headers, id, estado) =>
  api.patch(`/api/v1/reservas/${id}/estado`).set(headers).send({ estado });

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
  hAdmin = headersDe(esc.agA.admin);
  hAgente = headersDe(esc.agA.agente);
  hAgente2 = headersDe(esc.agA.agente2);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /reservas/:id/pagos', () => {
  test('registra el pago con 201 y devuelve totales actualizados', async () => {
    const r = await crearReserva(hAgente);
    const res = await pagar(hAgente, r.id, { monto: '300.00', metodo: 'TRANSFERENCIA', referencia: 'OP-123' });
    expect(res.status).toBe(201);
    const d = res.body.data;
    expect(d.pago.monto).toBe('300.00');
    expect(d.pago.metodo).toBe('TRANSFERENCIA');
    expect(d.pago.referencia).toBe('OP-123');
    expect(d.pago.reservaId).toBe(r.id);
    expect(d.pago.registradoPorId).toBe(esc.agA.agente.id);
    expect(d.total).toBe('1000.00');
    expect(d.pagado).toBe('300.00');
    expect(d.saldo).toBe('700.00');
    expect(d.estadoReserva).toBe('PENDIENTE');
  });

  test('suma exacta de decimales: 0.10 + 0.20 = 0.30', async () => {
    const r = await crearReserva(hAgente);
    expect((await pagar(hAgente, r.id, { monto: '0.10' })).status).toBe(201);
    const res = await pagar(hAgente, r.id, { monto: 0.2 }); // también se acepta number
    expect(res.status).toBe(201);
    expect(res.body.data.pagado).toBe('0.30');
    expect(res.body.data.saldo).toBe('999.70');
  });

  test('acepta una fecha de pago pasada o de hoy', async () => {
    const r = await crearReserva(hAgente);
    const res = await pagar(hAgente, r.id, { monto: '50.00', fechaPago: hoyISO() });
    expect(res.status).toBe(201);
    const ant = await pagar(hAgente, r.id, { monto: '50.00', fechaPago: '2020-01-15' });
    expect(ant.status).toBe(201);
    expect(ant.body.data.pago.fechaPago.startsWith('2020-01-15')).toBe(true);
  });

  test('validaciones de cuerpo -> 422', async () => {
    const r = await crearReserva(hAgente);
    const casos = [
      { monto: '0' },
      { monto: '-5.00' },
      { monto: '10.123' },
      { monto: 'abc' },
      { metodo: 'CHEQUE', monto: '10.00' },
      { monto: '10.00', fechaPago: '2999-01-01' },
      { monto: '10.00', fechaPago: '2025-02-30' },
      { monto: '10.00', agenciaId: 2 },
      { monto: '10.00', referencia: 'x'.repeat(81) },
    ];
    for (const caso of casos) {
      const res = await pagar(hAgente, r.id, caso);
      expect(res.status).toBe(422);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    const sinMonto = await api.post(`/api/v1/reservas/${r.id}/pagos`).set(hAgente).send({ metodo: 'EFECTIVO' });
    expect(sinMonto.status).toBe(422);
    expect(await prisma.pago.count()).toBe(0);
  });

  test('id inválido -> 400 y reserva inexistente -> 404', async () => {
    const mal = await api.post('/api/v1/reservas/abc/pagos').set(hAdmin).send({ monto: '10.00', metodo: 'EFECTIVO' });
    expect(mal.status).toBe(400);
    expect(mal.body.error.code).toBe('INVALID_ID');
    expect((await pagar(hAdmin, 999999, { monto: '10.00' })).status).toBe(404);
  });

  test('un pago que excede el saldo -> 409 PAGO_EXCEDE_TOTAL; el pago exacto del saldo se acepta', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '900.00' });

    const exceso = await pagar(hAgente, r.id, { monto: '100.01' });
    expect(exceso.status).toBe(409);
    expect(exceso.body.error.code).toBe('PAGO_EXCEDE_TOTAL');
    expect(exceso.body.error.details).toEqual({ saldo: '100.00' });

    const exacto = await pagar(hAgente, r.id, { monto: '100.00' });
    expect(exacto.status).toBe(201);
    expect(exacto.body.data.saldo).toBe('0.00');
    expect(await prisma.pago.count({ where: { reservaId: r.id } })).toBe(2);
  });

  test('reserva CANCELADA -> 409 RESERVA_CANCELADA', async () => {
    const r = await crearReserva(hAgente);
    await cambiarEstado(hAgente, r.id, 'CANCELADA');
    const res = await pagar(hAgente, r.id, { monto: '10.00' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESERVA_CANCELADA');
  });

  test('los pagos son inmutables: no hay PUT ni DELETE', async () => {
    const r = await crearReserva(hAgente);
    const pago = (await pagar(hAgente, r.id, { monto: '10.00' })).body.data.pago;
    const put = await api.put(`/api/v1/reservas/${r.id}/pagos/${pago.id}`).set(hAdmin).send({ monto: '20.00' });
    expect(put.status).toBe(404);
    const del = await api.delete(`/api/v1/reservas/${r.id}/pagos/${pago.id}`).set(hAdmin);
    expect(del.status).toBe(404);
    expect(await prisma.pago.count({ where: { reservaId: r.id } })).toBe(1);
  });

  test('RN-18: el otro agente no puede pagar ni ver pagos (404); el admin sí', async () => {
    const r = await crearReserva(hAgente);
    expect((await pagar(hAgente2, r.id, { monto: '10.00' })).status).toBe(404);
    expect((await api.get(`/api/v1/reservas/${r.id}/pagos`).set(hAgente2)).status).toBe(404);
    expect((await pagar(hAdmin, r.id, { monto: '10.00' })).status).toBe(201);
    expect(await prisma.pago.count({ where: { reservaId: r.id } })).toBe(1);
  });
});

describe('GET /reservas/:id/pagos', () => {
  test('devuelve pagos en orden cronológico con total, pagado y saldo', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '200.00', fechaPago: '2024-03-02' });
    await pagar(hAgente, r.id, { monto: '100.00', fechaPago: '2024-03-01' });

    const res = await api.get(`/api/v1/reservas/${r.id}/pagos`).set(hAgente);
    expect(res.status).toBe(200);
    expect(res.body.data.pagos.map((p) => p.monto)).toEqual(['100.00', '200.00']);
    expect(res.body.data.total).toBe('1000.00');
    expect(res.body.data.pagado).toBe('300.00');
    expect(res.body.data.saldo).toBe('700.00');
  });

  test('reserva sin pagos devuelve lista vacía y pagado 0.00', async () => {
    const r = await crearReserva(hAgente);
    const res = await api.get(`/api/v1/reservas/${r.id}/pagos`).set(hAgente);
    expect(res.body.data.pagos).toEqual([]);
    expect(res.body.data.pagado).toBe('0.00');
    expect(res.body.data.saldo).toBe('1000.00');
  });

  test('los pagos se conservan al cancelar (RN-16)', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '400.00' });
    await cambiarEstado(hAgente, r.id, 'CANCELADA');
    const res = await api.get(`/api/v1/reservas/${r.id}/pagos`).set(hAdmin);
    expect(res.body.data.pagos).toHaveLength(1);
    expect(res.body.data.pagado).toBe('400.00');
  });
});

describe('Confirmar con adelanto mínimo (RN-13)', () => {
  test('sin pagos -> 409 ADELANTO_INSUFICIENTE', async () => {
    const r = await crearReserva(hAgente);
    const res = await cambiarEstado(hAgente, r.id, 'CONFIRMADA');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ADELANTO_INSUFICIENTE');
    expect(res.body.error.details.adelantoMinimo).toBe('300.00');
  });

  test('29.99 % del total (299.90 de 1000) -> 409', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '299.90' });
    const res = await cambiarEstado(hAgente, r.id, 'CONFIRMADA');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ADELANTO_INSUFICIENTE');
    expect(res.body.error.details.pagado).toBe('299.90');
    const bd = await prisma.reserva.findUnique({ where: { id: r.id } });
    expect(bd.estado).toBe('PENDIENTE');
  });

  test('30 % exacto (300.00) -> 200 CONFIRMADA', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '300.00' });
    const res = await cambiarEstado(hAgente, r.id, 'CONFIRMADA');
    expect(res.status).toBe(200);
    expect(res.body.data.estado).toBe('CONFIRMADA');
    expect(res.body.data.pagado).toBe('300.00');
  });

  test('el adelanto puede reunirse con varios pagos pequeños', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '150.00' });
    expect((await cambiarEstado(hAgente, r.id, 'CONFIRMADA')).status).toBe(409);
    await pagar(hAgente, r.id, { monto: '150.00' });
    expect((await cambiarEstado(hAgente, r.id, 'CONFIRMADA')).status).toBe(200);
  });

  test('una reserva CONFIRMADA admite más pagos', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '300.00' });
    await cambiarEstado(hAgente, r.id, 'CONFIRMADA');
    const res = await pagar(hAgente, r.id, { monto: '200.00' });
    expect(res.status).toBe(201);
    expect(res.body.data.estadoReserva).toBe('CONFIRMADA');
    expect(res.body.data.pagado).toBe('500.00');
  });
});

describe('Completar (RN-15, RN-18)', () => {
  const dejarConfirmada = async (headersCreador) => {
    const r = await crearReserva(headersCreador);
    await pagar(headersCreador, r.id, { monto: '300.00' });
    expect((await cambiarEstado(headersCreador, r.id, 'CONFIRMADA')).status).toBe(200);
    return r;
  };

  test('con saldo pendiente -> 409 SALDO_PENDIENTE', async () => {
    const r = await dejarConfirmada(hAgente);
    const res = await cambiarEstado(hAdmin, r.id, 'COMPLETADA');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SALDO_PENDIENTE');
    expect(res.body.error.details).toEqual({ saldo: '700.00' });
  });

  test('con saldo cero el ADMIN_AGENCIA completa con 200', async () => {
    const r = await dejarConfirmada(hAgente);
    await pagar(hAdmin, r.id, { monto: '700.00' });
    const res = await cambiarEstado(hAdmin, r.id, 'COMPLETADA');
    expect(res.status).toBe(200);
    expect(res.body.data.estado).toBe('COMPLETADA');
    expect(res.body.data.saldo).toBe('0.00');
  });

  test('un AGENTE que intenta completar -> 403 FORBIDDEN, aunque el saldo sea cero', async () => {
    const r = await dejarConfirmada(hAgente);
    await pagar(hAgente, r.id, { monto: '700.00' });
    const res = await cambiarEstado(hAgente, r.id, 'COMPLETADA');
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    const bd = await prisma.reserva.findUnique({ where: { id: r.id } });
    expect(bd.estado).toBe('CONFIRMADA');
  });

  test('el 403 se evalúa antes que la transición: AGENTE PENDIENTE -> COMPLETADA da 403', async () => {
    const r = await crearReserva(hAgente);
    const res = await cambiarEstado(hAgente, r.id, 'COMPLETADA');
    expect(res.status).toBe(403);
  });

  test('una reserva COMPLETADA ya no cambia de estado', async () => {
    const r = await dejarConfirmada(hAgente);
    await pagar(hAdmin, r.id, { monto: '700.00' });
    await cambiarEstado(hAdmin, r.id, 'COMPLETADA');

    const res = await cambiarEstado(hAdmin, r.id, 'CANCELADA');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TRANSICION_INVALIDA');
  });
});

describe('Cancelar con pagos (RN-16)', () => {
  test('CONFIRMADA con pagos se puede cancelar y conserva los pagos', async () => {
    const r = await crearReserva(hAgente);
    await pagar(hAgente, r.id, { monto: '500.00' });
    await cambiarEstado(hAgente, r.id, 'CONFIRMADA');
    const res = await cambiarEstado(hAgente, r.id, 'CANCELADA');
    expect(res.status).toBe(200);
    expect(res.body.data.estado).toBe('CANCELADA');
    expect(res.body.data.pagos).toHaveLength(1);
    expect(await prisma.pago.count({ where: { reservaId: r.id } })).toBe(1);
  });
});
