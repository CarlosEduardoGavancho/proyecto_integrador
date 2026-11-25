// Pruebas de concurrencia: cupos (RN-10), códigos únicos (RN-19) y pagos simultáneos (RN-14).
// Dependen del bloqueo FOR UPDATE de la salida/reserva y del bloqueo de la fila de la agencia al generar el código.
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');

let esc;
let hAdmin;
let hAgente;
let contadorDoc = 0;

const pasajeros = (n) =>
  Array.from({ length: n }, (_, i) => {
    contadorDoc += 1;
    return { documento: String(40000000 + contadorDoc), nombres: `Pasajero${i}`, apellidos: 'Concurrente' };
  });

const postReserva = (headers, n = 1) =>
  api.post('/api/v1/reservas').set(headers).send({
    clienteId: esc.agA.cliente.id,
    salidaId: esc.agA.salida.id,
    pasajeros: pasajeros(n),
  });

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
  hAdmin = headersDe(esc.agA.admin);
  hAgente = headersDe(esc.agA.agente);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Concurrencia', () => {
  test('cupo 3 y 5 reservas paralelas de 1 pasajero -> 3 creadas y 2 con CUPO_INSUFICIENTE', async () => {
    await prisma.salida.update({ where: { id: esc.agA.salida.id }, data: { cupoTotal: 3 } });

    const respuestas = await Promise.all(Array.from({ length: 5 }, () => postReserva(hAgente, 1)));

    const creadas = respuestas.filter((r) => r.status === 201);
    const rechazadas = respuestas.filter((r) => r.status === 409);
    expect(creadas).toHaveLength(3);
    expect(rechazadas).toHaveLength(2);
    rechazadas.forEach((r) => expect(r.body.error.code).toBe('CUPO_INSUFICIENTE'));

    // Códigos distintos entre las creadas.
    const codigos = creadas.map((r) => r.body.data.codigo);
    expect(new Set(codigos).size).toBe(3);

    const salida = await api.get(`/api/v1/salidas/${esc.agA.salida.id}`).set(hAdmin);
    expect(salida.body.data.cupoOcupado).toBe(3);
    expect(salida.body.data.cupoDisponible).toBe(0);
    expect(await prisma.reserva.count()).toBe(3);
    expect(await prisma.pasajero.count()).toBe(3);
  });

  test('10 reservas paralelas generan 10 códigos únicos y correlativos', async () => {
    await prisma.salida.update({ where: { id: esc.agA.salida.id }, data: { cupoTotal: 20 } });

    const respuestas = await Promise.all(Array.from({ length: 10 }, () => postReserva(hAgente, 1)));
    respuestas.forEach((r) => expect(r.status).toBe(201));

    const codigos = respuestas.map((r) => r.body.data.codigo);
    expect(new Set(codigos).size).toBe(10);
    const numeros = codigos.map((c) => Number(c.split('-')[2])).sort((a, b) => a - b);
    expect(numeros).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });

  test('solicitudes paralelas que no caben juntas: solo una de 3 pasajeros con cupo 5 se suma a otra de 2', async () => {
    // cupo 5: dos de 3 pasajeros no caben juntas; una de 3 y una de 2 sí.
    const respuestas = await Promise.all([postReserva(hAgente, 3), postReserva(hAgente, 3)]);
    const estados = respuestas.map((r) => r.status).sort();
    expect(estados).toEqual([201, 409]);
    const rechazada = respuestas.find((r) => r.status === 409);
    expect(rechazada.body.error.code).toBe('CUPO_INSUFICIENTE');
    expect(rechazada.body.error.details).toEqual({ disponibles: 2, solicitados: 3 });
  });

  test('2 pagos paralelos que juntos exceden el total -> uno 201 y otro 409 PAGO_EXCEDE_TOTAL', async () => {
    const reserva = (await postReserva(hAgente, 2)).body.data; // total 1000.00
    const pagar = () =>
      api.post(`/api/v1/reservas/${reserva.id}/pagos`).set(hAgente).send({ monto: '600.00', metodo: 'EFECTIVO' });

    const respuestas = await Promise.all([pagar(), pagar()]);
    const estados = respuestas.map((r) => r.status).sort();
    expect(estados).toEqual([201, 409]);
    const rechazada = respuestas.find((r) => r.status === 409);
    expect(rechazada.body.error.code).toBe('PAGO_EXCEDE_TOTAL');
    expect(rechazada.body.error.details).toEqual({ saldo: '400.00' });

    const lista = await api.get(`/api/v1/reservas/${reserva.id}/pagos`).set(hAdmin);
    expect(lista.body.data.pagos).toHaveLength(1);
    expect(lista.body.data.pagado).toBe('600.00');
    expect(lista.body.data.saldo).toBe('400.00');
  });

  test('pagos paralelos que caben todos se registran sin pérdidas', async () => {
    const reserva = (await postReserva(hAgente, 2)).body.data;
    const pagar = () =>
      api.post(`/api/v1/reservas/${reserva.id}/pagos`).set(hAgente).send({ monto: '100.00', metodo: 'TARJETA' });

    const respuestas = await Promise.all(Array.from({ length: 5 }, pagar));
    respuestas.forEach((r) => expect(r.status).toBe(201));

    const lista = await api.get(`/api/v1/reservas/${reserva.id}/pagos`).set(hAdmin);
    expect(lista.body.data.pagado).toBe('500.00');
    expect(lista.body.data.saldo).toBe('500.00');
  });
});
