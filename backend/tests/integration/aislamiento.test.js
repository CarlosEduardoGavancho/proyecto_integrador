// Aislamiento entre agencias (RN-01, RNF-03): ningún recurso de la agencia B es visible ni modificable
// desde la agencia A (siempre 404), los datos de B quedan intactos y un body con agenciaId se rechaza (422).
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const { hoyISO, rangoMesActual } = require('../../src/utils/fechas');
const matriz = require('../helpers/matriz');

const BASE = '/api/v1';
let esc;
let reservaB; // reserva de B con un pago de 100.00

const sumarDias = (iso, dias) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

const pasajeros = (n) =>
  Array.from({ length: n }, (_, i) => ({ documento: String(40000000 + i), nombres: 'Pas', apellidos: `Num${i}` }));

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();

  const r = await api.post(`${BASE}/reservas`).set(headersDe(esc.agB.admin)).send({
    clienteId: esc.agB.cliente.id,
    salidaId: esc.agB.salida.id,
    pasajeros: pasajeros(2),
  });
  expect(r.status).toBe(201);
  reservaB = r.body.data;
  const p = await api
    .post(`${BASE}/reservas/${reservaB.id}/pagos`)
    .set(headersDe(esc.agB.admin))
    .send({ monto: '100.00', metodo: 'EFECTIVO' });
  expect(p.status).toBe(201);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('recursos de B desde A responden 404 (o 403 si el rol no tiene permiso)', () => {
  const casos = () => {
    const { cliente, paquete, salida } = esc.agB;
    const futura = sumarDias(hoyISO(), 90);
    const futuraRegreso = sumarDias(hoyISO(), 97);
    return [
      ['GET /clientes/:id', 'get', `/clientes/${cliente.id}`],
      ['PUT /clientes/:id', 'put', `/clientes/${cliente.id}`, { nombres: 'Hackeado' }],
      ['DELETE /clientes/:id', 'delete', `/clientes/${cliente.id}`],
      ['GET /paquetes/:id', 'get', `/paquetes/${paquete.id}`],
      ['PUT /paquetes/:id', 'put', `/paquetes/${paquete.id}`, { nombre: 'Hackeado' }],
      ['DELETE /paquetes/:id', 'delete', `/paquetes/${paquete.id}`],
      ['GET /paquetes/:id/salidas', 'get', `/paquetes/${paquete.id}/salidas`],
      [
        'POST /paquetes/:id/salidas (crear salida en paquete de B)',
        'post',
        `/paquetes/${paquete.id}/salidas`,
        { fechaSalida: futura, fechaRegreso: futuraRegreso, cupoTotal: 10 },
      ],
      ['GET /salidas/:id', 'get', `/salidas/${salida.id}`],
      ['PUT /salidas/:id', 'put', `/salidas/${salida.id}`, { cupoTotal: 99 }],
      ['DELETE /salidas/:id', 'delete', `/salidas/${salida.id}`],
      ['GET /reservas/:id', 'get', `/reservas/${reservaB.id}`],
      ['PUT /reservas/:id', 'put', `/reservas/${reservaB.id}`, { observaciones: 'Hackeado' }],
      ['DELETE /reservas/:id', 'delete', `/reservas/${reservaB.id}`],
      ['PATCH /reservas/:id/estado', 'patch', `/reservas/${reservaB.id}/estado`, { estado: 'CANCELADA' }],
      ['GET /reservas/:id/pagos', 'get', `/reservas/${reservaB.id}/pagos`],
      [
        'POST /reservas/:id/pagos',
        'post',
        `/reservas/${reservaB.id}/pagos`,
        { monto: '10.00', metodo: 'EFECTIVO' },
      ],
    ];
  };

  it.each([['admin', 'admin'], ['agente', 'agente']])('como %s de A, todas las rutas devuelven 404', async (_n, quien) => {
    const usuario = esc.agA[quien];
    for (const [nombre, metodo, ruta, body] of casos()) {
      const peticion = api[metodo](`${BASE}${ruta}`).set(headersDe(usuario));
      const res = body ? await peticion.send(body) : await peticion;
      // Si el rol del usuario no está permitido en la ruta (matriz), authorize responde 403 antes de buscar
      // el recurso; en cualquier caso nada de B se revela ni se modifica.
      const [m, patron] = nombre.split(' ');
      const fila = matriz.find((f) => f.metodo === m.toLowerCase() && f.ruta === patron);
      const rolUsuario = quien === 'admin' ? 'ADMIN_AGENCIA' : 'AGENTE';
      const permitido = !fila || fila.roles.includes(rolUsuario);
      const esperado = permitido ? 404 : 403;
      expect({ ruta: nombre, status: res.status }).toEqual({ ruta: nombre, status: esperado });
      expect(res.body.error.code).toBe(permitido ? 'NOT_FOUND' : 'FORBIDDEN');
    }
  });

  it('crear reserva con cliente de B (salida de A) responde 404', async () => {
    const res = await api.post(`${BASE}/reservas`).set(headersDe(esc.agA.admin)).send({
      clienteId: esc.agB.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: pasajeros(1),
    });
    expect(res.status).toBe(404);
  });

  it('crear reserva con salida de B (cliente de A) responde 404', async () => {
    const res = await api.post(`${BASE}/reservas`).set(headersDe(esc.agA.admin)).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agB.salida.id,
      pasajeros: pasajeros(1),
    });
    expect(res.status).toBe(404);
  });
});

describe('los datos de B quedan intactos tras los intentos de A', () => {
  it('no se modificó ni borró nada de B', async () => {
    const h = headersDe(esc.agA.admin);
    const { cliente, paquete, salida } = esc.agB;
    await api.put(`${BASE}/clientes/${cliente.id}`).set(h).send({ nombres: 'Hackeado' });
    await api.delete(`${BASE}/clientes/${cliente.id}`).set(h);
    await api.put(`${BASE}/paquetes/${paquete.id}`).set(h).send({ nombre: 'Hackeado' });
    await api.delete(`${BASE}/paquetes/${paquete.id}`).set(h);
    await api.put(`${BASE}/salidas/${salida.id}`).set(h).send({ cupoTotal: 99 });
    await api.delete(`${BASE}/salidas/${salida.id}`).set(h);
    await api.put(`${BASE}/reservas/${reservaB.id}`).set(h).send({ observaciones: 'Hackeado' });
    await api.patch(`${BASE}/reservas/${reservaB.id}/estado`).set(h).send({ estado: 'CANCELADA' });
    await api.delete(`${BASE}/reservas/${reservaB.id}`).set(h);
    await api.post(`${BASE}/reservas/${reservaB.id}/pagos`).set(h).send({ monto: '10.00', metodo: 'EFECTIVO' });
    await api
      .post(`${BASE}/paquetes/${paquete.id}/salidas`)
      .set(h)
      .send({ fechaSalida: sumarDias(hoyISO(), 90), fechaRegreso: sumarDias(hoyISO(), 97), cupoTotal: 10 });

    const clienteDb = await prisma.cliente.findUnique({ where: { id: cliente.id } });
    expect(clienteDb.nombres).toBe('Ana');
    expect(clienteDb.activo).toBe(true);

    const paqueteDb = await prisma.paquete.findUnique({ where: { id: paquete.id } });
    expect(paqueteDb.nombre).toBe('Cusco Clásico');

    const salidasB = await prisma.salida.findMany({ where: { agenciaId: esc.agB.agencia.id } });
    expect(salidasB).toHaveLength(1);
    expect(salidasB[0].cupoTotal).toBe(5);

    const reservaDb = await prisma.reserva.findUnique({ where: { id: reservaB.id } });
    expect(reservaDb.estado).toBe('PENDIENTE');
    expect(reservaDb.observaciones).toBeNull();
    expect(await prisma.pasajero.count({ where: { reservaId: reservaB.id } })).toBe(2);

    const pagos = await prisma.pago.findMany({ where: { reservaId: reservaB.id } });
    expect(pagos).toHaveLength(1);
    expect(pagos[0].monto.toFixed(2)).toBe('100.00');
  });
});

describe('los listados de A no incluyen datos de B', () => {
  it('clientes, paquetes, salidas y reservas solo de A', async () => {
    const h = headersDe(esc.agA.admin);

    const clientes = await api.get(`${BASE}/clientes`).set(h);
    expect(clientes.body.data.map((c) => c.id)).toEqual([esc.agA.cliente.id]);

    const paquetes = await api.get(`${BASE}/paquetes`).set(h);
    expect(paquetes.body.data.map((p) => p.id)).toEqual([esc.agA.paquete.id]);

    const salidas = await api.get(`${BASE}/salidas`).set(h);
    expect(salidas.body.data.map((s) => s.id)).toEqual([esc.agA.salida.id]);

    const reservas = await api.get(`${BASE}/reservas`).set(h);
    expect(reservas.status).toBe(200);
    expect(reservas.body.data).toEqual([]);
    expect(reservas.body.meta.total).toBe(0);
  });

  it('filtrar por ids de B no devuelve nada', async () => {
    const h = headersDe(esc.agA.admin);
    const porCliente = await api.get(`${BASE}/reservas?clienteId=${esc.agB.cliente.id}`).set(h);
    expect(porCliente.body.meta.total).toBe(0);
    const porSalida = await api.get(`${BASE}/reservas?salidaId=${esc.agB.salida.id}`).set(h);
    expect(porSalida.body.meta.total).toBe(0);
    const salidasPaquete = await api.get(`${BASE}/salidas?paqueteId=${esc.agB.paquete.id}`).set(h);
    expect(salidasPaquete.body.meta.total).toBe(0);
  });

  it('B sí ve su reserva y el panel de A no suma los pagos de B', async () => {
    const lista = await api.get(`${BASE}/reservas`).set(headersDe(esc.agB.admin));
    expect(lista.body.data.map((r) => r.id)).toEqual([reservaB.id]);

    // A no tiene pagos: su ingreso del mes es 0.00 sin importar la fecha (no depende del cambio de mes).
    const panelA = await api.get(`${BASE}/panel/resumen`).set(headersDe(esc.agA.admin));
    expect(panelA.status).toBe(200);
    expect(panelA.body.data.ingresosMes).toBe('0.00');
    expect(panelA.body.data.reservasPorEstado.PENDIENTE).toBe(0);

    // Para B, lo esperado se deriva de la fecha real del pago frente al mes en curso, de modo que la
    // prueba no falle si el beforeEach y esta consulta caen en meses distintos (medianoche de fin de mes).
    const pagoB = await prisma.pago.findFirst({ where: { reservaId: reservaB.id } });
    const antes = rangoMesActual();
    const panelB = await api.get(`${BASE}/panel/resumen`).set(headersDe(esc.agB.admin));
    const despues = rangoMesActual();
    expect(panelB.status).toBe(200);
    expect(panelB.body.data.reservasPorEstado.PENDIENTE).toBe(1);
    if (antes.desde.getTime() === despues.desde.getTime()) {
      const enMes = pagoB.fechaPago >= antes.desde && pagoB.fechaPago < antes.hasta;
      expect(panelB.body.data.ingresosMes).toBe(enMes ? '100.00' : '0.00');
    }
  });

  it('el mismo documento de cliente existe en ambas agencias sin conflicto (RN-03)', async () => {
    expect(esc.agA.cliente.documento).toBe(esc.agB.cliente.documento);
    const a = await api
      .post(`${BASE}/clientes`)
      .set(headersDe(esc.agA.admin))
      .send({ documento: '87654321', nombres: 'Luis', apellidos: 'Rojas' });
    const b = await api
      .post(`${BASE}/clientes`)
      .set(headersDe(esc.agB.admin))
      .send({ documento: '87654321', nombres: 'Luis', apellidos: 'Rojas' });
    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
    expect(a.body.data.agenciaId).toBe(esc.agA.agencia.id);
    expect(b.body.data.agenciaId).toBe(esc.agB.agencia.id);
  });
});

describe('agenciaId en el body se rechaza con 422', () => {
  const h = () => headersDe(esc.agA.admin);
  const otraAgencia = () => esc.agB.agencia.id;

  it('POST /clientes', async () => {
    const res = await api
      .post(`${BASE}/clientes`)
      .set(h())
      .send({ documento: '87654321', nombres: 'Luis', apellidos: 'Rojas', agenciaId: otraAgencia() });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(await prisma.cliente.count({ where: { documento: '87654321' } })).toBe(0);
  });

  it('PUT /clientes/:id no permite mover un cliente a otra agencia', async () => {
    const res = await api
      .put(`${BASE}/clientes/${esc.agA.cliente.id}`)
      .set(h())
      .send({ nombres: 'Otro', agenciaId: otraAgencia() });
    expect(res.status).toBe(422);
    const db = await prisma.cliente.findUnique({ where: { id: esc.agA.cliente.id } });
    expect(db.agenciaId).toBe(esc.agA.agencia.id);
    expect(db.nombres).toBe('Ana');
  });

  it('POST /paquetes', async () => {
    const res = await api.post(`${BASE}/paquetes`).set(h()).send({
      nombre: 'X', destino: 'Y', tipo: 'NACIONAL', duracionDias: 2, precioPersona: '100.00', agenciaId: otraAgencia(),
    });
    expect(res.status).toBe(422);
  });

  it('PUT /paquetes/:id', async () => {
    const res = await api
      .put(`${BASE}/paquetes/${esc.agA.paquete.id}`)
      .set(h())
      .send({ nombre: 'X', agenciaId: otraAgencia() });
    expect(res.status).toBe(422);
  });

  it('POST /paquetes/:id/salidas', async () => {
    const res = await api
      .post(`${BASE}/paquetes/${esc.agA.paquete.id}/salidas`)
      .set(h())
      .send({
        fechaSalida: sumarDias(hoyISO(), 90),
        fechaRegreso: sumarDias(hoyISO(), 97),
        cupoTotal: 10,
        agenciaId: otraAgencia(),
      });
    expect(res.status).toBe(422);
  });

  it('PUT /salidas/:id', async () => {
    const res = await api
      .put(`${BASE}/salidas/${esc.agA.salida.id}`)
      .set(h())
      .send({ cupoTotal: 6, agenciaId: otraAgencia() });
    expect(res.status).toBe(422);
  });

  it('POST /reservas', async () => {
    const res = await api.post(`${BASE}/reservas`).set(h()).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: pasajeros(1),
      agenciaId: otraAgencia(),
    });
    expect(res.status).toBe(422);
    expect(await prisma.reserva.count({ where: { agenciaId: esc.agA.agencia.id } })).toBe(0);
  });

  it('POST /reservas/:id/pagos', async () => {
    const res = await api
      .post(`${BASE}/reservas/${reservaB.id}/pagos`)
      .set(headersDe(esc.agB.admin))
      .send({ monto: '10.00', metodo: 'EFECTIVO', agenciaId: esc.agA.agencia.id });
    expect(res.status).toBe(422);
    expect(await prisma.pago.count({ where: { reservaId: reservaB.id } })).toBe(1);
  });
});
