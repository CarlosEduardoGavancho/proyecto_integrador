// Pruebas de integración de reservas: creación, cupos, código, precio fijo, edición, eliminación y visibilidad.
// Cubre RN-09, RN-10, RN-11, RN-12, RN-16, RN-17, RN-18 y RN-19.
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const { anioActual } = require('../../src/utils/fechas');

let esc;
let hAdmin;
let hAgente;
let hAgente2;
let contadorDoc = 0;

const pasajeros = (n) =>
  Array.from({ length: n }, (_, i) => {
    contadorDoc += 1;
    return { documento: String(20000000 + contadorDoc), nombres: `Pasajero${i}`, apellidos: 'Prueba' };
  });

const cuerpoReserva = (n = 2, extra = {}) => ({
  clienteId: esc.agA.cliente.id,
  salidaId: esc.agA.salida.id,
  pasajeros: pasajeros(n),
  ...extra,
});

const crearReserva = (headers, n = 2, extra = {}) =>
  api.post('/api/v1/reservas').set(headers).send(cuerpoReserva(n, extra));

const pagar = (headers, reservaId, monto) =>
  api.post(`/api/v1/reservas/${reservaId}/pagos`).set(headers).send({ monto, metodo: 'EFECTIVO' });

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

describe('POST /reservas', () => {
  test('crea la reserva con 201, código, total y pasajeros', async () => {
    const res = await crearReserva(hAgente, 2, { observaciones: 'Ventana' });
    expect(res.status).toBe(201);
    const r = res.body.data;
    expect(r.codigo).toMatch(/^RES-\d{4}-\d{4}$/);
    expect(r.codigo).toBe(`RES-${anioActual()}-0001`);
    expect(r.estado).toBe('PENDIENTE');
    expect(r.precioPersona).toBe('500.00');
    expect(r.total).toBe('1000.00');
    expect(r.pagado).toBe('0.00');
    expect(r.saldo).toBe('1000.00');
    expect(r.adelantoMinimo).toBe('300.00');
    expect(r.cantidadPasajeros).toBe(2);
    expect(r.pasajeros).toHaveLength(2);
    expect(r.pagos).toEqual([]);
    expect(r.observaciones).toBe('Ventana');
    expect(r.creadaPor.id).toBe(esc.agA.agente.id);
    expect(r.cliente.id).toBe(esc.agA.cliente.id);
    expect(r.salida.id).toBe(esc.agA.salida.id);
  });

  test('el código es correlativo por agencia (RN-19)', async () => {
    const r1 = await crearReserva(hAgente, 1);
    const r2 = await crearReserva(hAgente, 1);
    expect(r1.body.data.codigo).toBe(`RES-${anioActual()}-0001`);
    expect(r2.body.data.codigo).toBe(`RES-${anioActual()}-0002`);

    // La agencia B tiene su propia numeración.
    const rb = await api.post('/api/v1/reservas').set(headersDe(esc.agB.admin)).send({
      clienteId: esc.agB.cliente.id,
      salidaId: esc.agB.salida.id,
      pasajeros: pasajeros(1),
    });
    expect(rb.status).toBe(201);
    expect(rb.body.data.codigo).toBe(`RES-${anioActual()}-0001`);
  });

  test('documento repetido dentro de la misma reserva -> 422', async () => {
    const body = cuerpoReserva(2);
    body.pasajeros[1].documento = body.pasajeros[0].documento;
    const res = await api.post('/api/v1/reservas').set(hAgente).send(body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('sin pasajeros, DNI inválido o campos extra -> 422', async () => {
    const sinPasajeros = await api.post('/api/v1/reservas').set(hAgente).send(cuerpoReserva(0));
    expect(sinPasajeros.status).toBe(422);

    const dniMalo = cuerpoReserva(1);
    dniMalo.pasajeros[0].documento = '123';
    const r2 = await api.post('/api/v1/reservas').set(hAgente).send(dniMalo);
    expect(r2.status).toBe(422);

    const extra = await api.post('/api/v1/reservas').set(hAgente).send({ ...cuerpoReserva(1), agenciaId: 99 });
    expect(extra.status).toBe(422);
  });

  test('cliente o salida inexistentes -> 404', async () => {
    const c = await api.post('/api/v1/reservas').set(hAgente).send({ ...cuerpoReserva(1), clienteId: 999999 });
    expect(c.status).toBe(404);
    const s = await api.post('/api/v1/reservas').set(hAgente).send({ ...cuerpoReserva(1), salidaId: 999999 });
    expect(s.status).toBe(404);
  });

  test('cliente inactivo -> 409 CLIENTE_INACTIVO', async () => {
    await prisma.cliente.update({ where: { id: esc.agA.cliente.id }, data: { activo: false } });
    const res = await crearReserva(hAgente, 1);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CLIENTE_INACTIVO');
  });

  test('salida CERRADA o paquete inactivo -> 409 SALIDA_NO_DISPONIBLE (RN-09)', async () => {
    await prisma.salida.update({ where: { id: esc.agA.salida.id }, data: { estado: 'CERRADA' } });
    const cerrada = await crearReserva(hAgente, 1);
    expect(cerrada.status).toBe(409);
    expect(cerrada.body.error.code).toBe('SALIDA_NO_DISPONIBLE');

    await prisma.salida.update({ where: { id: esc.agA.salida.id }, data: { estado: 'ABIERTA' } });
    await prisma.paquete.update({ where: { id: esc.agA.paquete.id }, data: { activo: false } });
    const inactivo = await crearReserva(hAgente, 1);
    expect(inactivo.status).toBe(409);
    expect(inactivo.body.error.code).toBe('SALIDA_NO_DISPONIBLE');
  });

  test('más pasajeros que cupo -> 409 CUPO_INSUFICIENTE con disponibles y solicitados (RN-10)', async () => {
    const res = await crearReserva(hAgente, 6);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CUPO_INSUFICIENTE');
    expect(res.body.error.details).toEqual({ disponibles: 5, solicitados: 6 });
  });

  test('el cupo se agota y cancelar la reserva libera los cupos', async () => {
    const llena = await crearReserva(hAgente, 5);
    expect(llena.status).toBe(201);

    const salida = await api.get(`/api/v1/salidas/${esc.agA.salida.id}`).set(hAdmin);
    expect(salida.body.data.cupoOcupado).toBe(5);
    expect(salida.body.data.cupoDisponible).toBe(0);

    const rechazada = await crearReserva(hAgente, 1);
    expect(rechazada.status).toBe(409);
    expect(rechazada.body.error.code).toBe('CUPO_INSUFICIENTE');

    const cancelada = await cambiarEstado(hAgente, llena.body.data.id, 'CANCELADA');
    expect(cancelada.status).toBe(200);
    expect(cancelada.body.data.estado).toBe('CANCELADA');

    const salida2 = await api.get(`/api/v1/salidas/${esc.agA.salida.id}`).set(hAdmin);
    expect(salida2.body.data.cupoOcupado).toBe(0);
    expect(salida2.body.data.cupoDisponible).toBe(5);

    const aceptada = await crearReserva(hAgente, 5);
    expect(aceptada.status).toBe(201);
  });

  test('el precio queda fijo aunque cambie el paquete (RN-11)', async () => {
    const r = await crearReserva(hAgente, 2);
    const id = r.body.data.id;

    const cambio = await api.put(`/api/v1/paquetes/${esc.agA.paquete.id}`).set(hAdmin).send({ precioPersona: '800.00' });
    expect(cambio.status).toBe(200);

    const detalle = await api.get(`/api/v1/reservas/${id}`).set(hAgente);
    expect(detalle.body.data.precioPersona).toBe('500.00');
    expect(detalle.body.data.total).toBe('1000.00');

    // Editar pasajeros recalcula con el precio guardado, no con el nuevo.
    const edit = await api.put(`/api/v1/reservas/${id}`).set(hAgente).send({ pasajeros: pasajeros(3) });
    expect(edit.status).toBe(200);
    expect(edit.body.data.total).toBe('1500.00');

    // Una reserva nueva sí toma el precio vigente.
    const nueva = await crearReserva(hAgente, 1);
    expect(nueva.body.data.precioPersona).toBe('800.00');
    expect(nueva.body.data.total).toBe('800.00');
  });
});

describe('GET /reservas', () => {
  test('lista paginada con pagado y saldo, y filtros', async () => {
    const r1 = await crearReserva(hAgente, 1);
    const r2 = await crearReserva(hAgente, 2);
    await pagar(hAgente, r2.body.data.id, '300.00');
    await cambiarEstado(hAgente, r2.body.data.id, 'CONFIRMADA');

    const todas = await api.get('/api/v1/reservas').set(hAdmin);
    expect(todas.status).toBe(200);
    expect(todas.body.meta).toEqual({ page: 1, limit: 10, total: 2, totalPages: 1 });
    // Orden createdAt desc: la más reciente primero.
    expect(todas.body.data.map((r) => r.id)).toEqual([r2.body.data.id, r1.body.data.id]);
    const item = todas.body.data[0];
    expect(item.pagado).toBe('300.00');
    expect(item.saldo).toBe('700.00');
    expect(item.cantidadPasajeros).toBe(2);
    expect(item.cliente.documento).toBe(esc.agA.cliente.documento);
    expect(item.salida.paquete.destino).toBe('Cusco');

    const conf = await api.get('/api/v1/reservas?estado=CONFIRMADA').set(hAdmin);
    expect(conf.body.data).toHaveLength(1);
    expect(conf.body.data[0].id).toBe(r2.body.data.id);

    const porCodigo = await api.get(`/api/v1/reservas?q=${r1.body.data.codigo}`).set(hAdmin);
    expect(porCodigo.body.data).toHaveLength(1);
    expect(porCodigo.body.data[0].id).toBe(r1.body.data.id);

    const pag = await api.get('/api/v1/reservas?page=2&limit=1').set(hAdmin);
    expect(pag.body.data).toHaveLength(1);
    expect(pag.body.meta).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
  });

  test('parámetros inválidos -> 422', async () => {
    const res = await api.get('/api/v1/reservas?estado=XXX').set(hAdmin);
    expect(res.status).toBe(422);
    const res2 = await api.get('/api/v1/reservas?desde=2030-02-01&hasta=2030-01-01').set(hAdmin);
    expect(res2.status).toBe(422);
  });
});

describe('RN-18: visibilidad por rol', () => {
  test('el agente solo ve sus reservas; el admin ve todas', async () => {
    const delAgente = await crearReserva(hAgente, 1);
    const delAgente2 = await crearReserva(hAgente2, 1);
    expect(delAgente.status).toBe(201);
    expect(delAgente2.status).toBe(201);

    const lista1 = await api.get('/api/v1/reservas').set(hAgente);
    expect(lista1.body.data.map((r) => r.id)).toEqual([delAgente.body.data.id]);

    const lista2 = await api.get('/api/v1/reservas').set(hAgente2);
    expect(lista2.body.data.map((r) => r.id)).toEqual([delAgente2.body.data.id]);

    const listaAdmin = await api.get('/api/v1/reservas').set(hAdmin);
    expect(listaAdmin.body.meta.total).toBe(2);
  });

  test('la reserva de otro agente responde 404 en lectura, edición, borrado y estado', async () => {
    const r = await crearReserva(hAgente, 1);
    const id = r.body.data.id;

    expect((await api.get(`/api/v1/reservas/${id}`).set(hAgente2)).status).toBe(404);
    expect((await api.put(`/api/v1/reservas/${id}`).set(hAgente2).send({ observaciones: 'x' })).status).toBe(404);
    expect((await api.delete(`/api/v1/reservas/${id}`).set(hAgente2)).status).toBe(404);
    expect((await cambiarEstado(hAgente2, id, 'CANCELADA')).status).toBe(404);
    // 404 antes que 403: aun pidiendo COMPLETADA, el otro agente recibe 404.
    expect((await cambiarEstado(hAgente2, id, 'COMPLETADA')).status).toBe(404);

    expect((await api.get(`/api/v1/reservas/${id}`).set(hAdmin)).status).toBe(200);
  });
});

describe('PATCH /reservas/:id/estado (transiciones, RN-12)', () => {
  test('PENDIENTE -> COMPLETADA -> 409 TRANSICION_INVALIDA', async () => {
    const r = await crearReserva(hAgente, 1);
    const res = await cambiarEstado(hAdmin, r.body.data.id, 'COMPLETADA');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TRANSICION_INVALIDA');
  });

  test('una reserva CANCELADA no cambia de estado', async () => {
    const r = await crearReserva(hAgente, 1);
    await cambiarEstado(hAgente, r.body.data.id, 'CANCELADA');
    const res = await cambiarEstado(hAdmin, r.body.data.id, 'CONFIRMADA');
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TRANSICION_INVALIDA');
  });

  test('estado inválido -> 422 e id inválido -> 400', async () => {
    const r = await crearReserva(hAgente, 1);
    expect((await cambiarEstado(hAdmin, r.body.data.id, 'ARCHIVADA')).status).toBe(422);
    const res = await api.patch('/api/v1/reservas/abc/estado').set(hAdmin).send({ estado: 'CANCELADA' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_ID');
  });

  test('cancelar conserva los pagos (RN-16)', async () => {
    const r = await crearReserva(hAgente, 2);
    await pagar(hAgente, r.body.data.id, '300.00');
    const cancelada = await cambiarEstado(hAgente, r.body.data.id, 'CANCELADA');
    expect(cancelada.status).toBe(200);
    expect(cancelada.body.data.pagos).toHaveLength(1);
    expect(cancelada.body.data.pagado).toBe('300.00');
  });
});

describe('PUT /reservas/:id', () => {
  test('actualiza observaciones y reemplaza pasajeros recalculando el total', async () => {
    const r = await crearReserva(hAgente, 2);
    const id = r.body.data.id;

    const obs = await api.put(`/api/v1/reservas/${id}`).set(hAgente).send({ observaciones: 'Nueva nota' });
    expect(obs.status).toBe(200);
    expect(obs.body.data.observaciones).toBe('Nueva nota');
    expect(obs.body.data.total).toBe('1000.00');

    const nuevos = pasajeros(3);
    const pas = await api.put(`/api/v1/reservas/${id}`).set(hAgente).send({ pasajeros: nuevos });
    expect(pas.status).toBe(200);
    expect(pas.body.data.cantidadPasajeros).toBe(3);
    expect(pas.body.data.total).toBe('1500.00');
    expect(pas.body.data.pasajeros.map((p) => p.documento).sort()).toEqual(nuevos.map((p) => p.documento).sort());
  });

  test('cuerpo vacío o con campos no permitidos -> 422', async () => {
    const r = await crearReserva(hAgente, 1);
    expect((await api.put(`/api/v1/reservas/${r.body.data.id}`).set(hAgente).send({})).status).toBe(422);
    const extra = await api.put(`/api/v1/reservas/${r.body.data.id}`).set(hAgente).send({ estado: 'CONFIRMADA' });
    expect(extra.status).toBe(422);
  });

  test('ampliar pasajeros por encima del cupo -> 409 CUPO_INSUFICIENTE', async () => {
    const r = await crearReserva(hAgente, 2);
    await crearReserva(hAgente, 3); // salida llena
    const res = await api.put(`/api/v1/reservas/${r.body.data.id}`).set(hAgente).send({ pasajeros: pasajeros(3) });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CUPO_INSUFICIENTE');
    expect(res.body.error.details).toEqual({ disponibles: 2, solicitados: 3 });

    // Mantener la cantidad sí es posible.
    const igual = await api.put(`/api/v1/reservas/${r.body.data.id}`).set(hAgente).send({ pasajeros: pasajeros(2) });
    expect(igual.status).toBe(200);
  });

  test('nuevo total menor que lo pagado -> 409 TOTAL_MENOR_PAGADO', async () => {
    const r = await crearReserva(hAgente, 2);
    await pagar(hAgente, r.body.data.id, '600.00');
    const res = await api.put(`/api/v1/reservas/${r.body.data.id}`).set(hAgente).send({ pasajeros: pasajeros(1) });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TOTAL_MENOR_PAGADO');
  });

  test('reserva no PENDIENTE -> 409 RESERVA_NO_EDITABLE (RN-17)', async () => {
    const r = await crearReserva(hAgente, 2);
    await pagar(hAgente, r.body.data.id, '300.00');
    expect((await cambiarEstado(hAgente, r.body.data.id, 'CONFIRMADA')).status).toBe(200);
    const res = await api.put(`/api/v1/reservas/${r.body.data.id}`).set(hAgente).send({ observaciones: 'x' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('RESERVA_NO_EDITABLE');
  });
});

describe('DELETE /reservas/:id', () => {
  test('elimina una reserva PENDIENTE sin pagos con 204', async () => {
    const r = await crearReserva(hAgente, 2);
    const del = await api.delete(`/api/v1/reservas/${r.body.data.id}`).set(hAgente);
    expect(del.status).toBe(204);
    expect((await api.get(`/api/v1/reservas/${r.body.data.id}`).set(hAdmin)).status).toBe(404);
    expect(await prisma.pasajero.count({ where: { reservaId: r.body.data.id } })).toBe(0);
  });

  test('con pagos o no PENDIENTE -> 409 RESERVA_NO_EDITABLE', async () => {
    const conPago = await crearReserva(hAgente, 1);
    await pagar(hAgente, conPago.body.data.id, '100.00');
    const r1 = await api.delete(`/api/v1/reservas/${conPago.body.data.id}`).set(hAgente);
    expect(r1.status).toBe(409);
    expect(r1.body.error.code).toBe('RESERVA_NO_EDITABLE');

    const cancelada = await crearReserva(hAgente, 1);
    await cambiarEstado(hAgente, cancelada.body.data.id, 'CANCELADA');
    const r2 = await api.delete(`/api/v1/reservas/${cancelada.body.data.id}`).set(hAgente);
    expect(r2.status).toBe(409);
    expect(r2.body.error.code).toBe('RESERVA_NO_EDITABLE');
  });
});
