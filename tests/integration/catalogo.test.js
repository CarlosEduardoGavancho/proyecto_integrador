// Pruebas de integración del Catálogo: paquetes (RN-06, RN-17) y salidas (RN-07, RN-08, RN-17),
// con filtros, paginación y cálculo de cupos (RN-10, RN-16).
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');
const { hoyISO, aFechaDB } = require('../../src/utils/fechas');

const BASE = '/api/v1';
let esc;
let h;

const sumarDias = (iso, dias) => {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const enDias = (n) => sumarDias(hoyISO(), n);

const paqueteBody = (extra = {}) => ({
  nombre: 'Cancún Todo Incluido',
  destino: 'Cancún',
  tipo: 'INTERNACIONAL',
  duracionDias: 6,
  precioPersona: '1800.00',
  ...extra,
});
const salidaBody = (extra = {}) => ({ fechaSalida: enDias(30), fechaRegreso: enDias(35), cupoTotal: 10, ...extra });
const pasajeros = (n) =>
  Array.from({ length: n }, (_, i) => ({ documento: String(30000000 + i), nombres: 'Pas', apellidos: `Num${i}` }));

const crearPaquete = (extra) => api.post(`${BASE}/paquetes`).set(h).send(paqueteBody(extra));
const crearSalida = (paqueteId, extra) => api.post(`${BASE}/paquetes/${paqueteId}/salidas`).set(h).send(salidaBody(extra));
const reservar = (salidaId, n) =>
  api.post(`${BASE}/reservas`).set(h).send({ clienteId: esc.agA.cliente.id, salidaId, pasajeros: pasajeros(n) });

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
  h = headersDe(esc.agA.admin);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /paquetes', () => {
  it('crea un paquete con precio como string de 2 decimales y activo por defecto', async () => {
    const res = await crearPaquete({ precioPersona: 1800.5, descripcion: 'Playa y cultura' });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        agenciaId: esc.agA.agencia.id,
        nombre: 'Cancún Todo Incluido',
        destino: 'Cancún',
        descripcion: 'Playa y cultura',
        tipo: 'INTERNACIONAL',
        duracionDias: 6,
        precioPersona: '1800.50',
        activo: true,
      }),
    );
  });

  it('acepta activo=false y descripción nula', async () => {
    const res = await crearPaquete({ activo: false });
    expect(res.status).toBe(201);
    expect(res.body.data.activo).toBe(false);
    expect(res.body.data.descripcion).toBeNull();
  });

  it.each([
    ['precio 0 (RN-06)', { precioPersona: '0' }, 'precioPersona'],
    ['precio negativo', { precioPersona: '-5.00' }, 'precioPersona'],
    ['precio con 3 decimales', { precioPersona: '10.999' }, 'precioPersona'],
    ['precio no numérico', { precioPersona: 'barato' }, 'precioPersona'],
    ['precio sobre el máximo', { precioPersona: '100000000.00' }, 'precioPersona'],
    ['duración 0 (RN-06)', { duracionDias: 0 }, 'duracionDias'],
    ['duración decimal', { duracionDias: 2.5 }, 'duracionDias'],
    ['tipo inválido', { tipo: 'REGIONAL' }, 'tipo'],
    ['nombre vacío', { nombre: '' }, 'nombre'],
    ['destino vacío', { destino: '  ' }, 'destino'],
  ])('rechaza con 422: %s', async (_n, extra, campo) => {
    const res = await crearPaquete(extra);
    expect(res.status).toBe(422);
    expect(res.body.error.details.map((d) => d.campo)).toContain(campo);
  });

  it('rechaza campos desconocidos y faltantes', async () => {
    expect((await crearPaquete({ foo: 'x' })).status).toBe(422);
    const sinTipo = await api.post(`${BASE}/paquetes`).set(h).send({ nombre: 'A', destino: 'B' });
    expect(sinTipo.status).toBe(422);
  });
});

describe('GET /paquetes', () => {
  beforeEach(async () => {
    // Con el fixture (Cusco Clásico, NACIONAL, 500.00): Arequipa 300 (inactivo), Cancún 1800 internacional.
    await crearPaquete();
    await crearPaquete({
      nombre: 'Arequipa Colonial',
      destino: 'Arequipa',
      tipo: 'NACIONAL',
      duracionDias: 3,
      precioPersona: '300.00',
      activo: false,
      descripcion: 'Ciudad blanca',
    });
  });

  const nombres = (res) => res.body.data.map((p) => p.nombre);

  it('ordena por nombre y entrega meta', async () => {
    const res = await api.get(`${BASE}/paquetes`).set(h);
    expect(res.status).toBe(200);
    expect(nombres(res)).toEqual(['Arequipa Colonial', 'Cancún Todo Incluido', 'Cusco Clásico']);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 3, totalPages: 1 });
    expect(res.body.data[0].precioPersona).toBe('300.00');
  });

  it('pagina', async () => {
    const res = await api.get(`${BASE}/paquetes?page=2&limit=2`).set(h);
    expect(nombres(res)).toEqual(['Cusco Clásico']);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('filtra por destino, tipo y activo', async () => {
    expect(nombres(await api.get(`${BASE}/paquetes?destino=cus`).set(h))).toEqual(['Cusco Clásico']);
    expect(nombres(await api.get(`${BASE}/paquetes?tipo=INTERNACIONAL`).set(h))).toEqual(['Cancún Todo Incluido']);
    expect(nombres(await api.get(`${BASE}/paquetes?activo=false`).set(h))).toEqual(['Arequipa Colonial']);
    expect(await api.get(`${BASE}/paquetes?activo=true`).set(h).then((r) => r.body.meta.total)).toBe(2);
  });

  it('filtra por rango de precio (límites inclusivos)', async () => {
    expect(nombres(await api.get(`${BASE}/paquetes?precioMin=500`).set(h))).toEqual(['Cancún Todo Incluido', 'Cusco Clásico']);
    expect(nombres(await api.get(`${BASE}/paquetes?precioMax=500`).set(h))).toEqual(['Arequipa Colonial', 'Cusco Clásico']);
    expect(nombres(await api.get(`${BASE}/paquetes?precioMin=400&precioMax=600`).set(h))).toEqual(['Cusco Clásico']);
  });

  it('filtra por q en nombre, destino y descripción', async () => {
    expect(nombres(await api.get(`${BASE}/paquetes?q=BLANCA`).set(h))).toEqual(['Arequipa Colonial']);
    expect(nombres(await api.get(`${BASE}/paquetes?q=canc`).set(h))).toEqual(['Cancún Todo Incluido']);
  });

  it('precioMin mayor que precioMax o valores inválidos responden 422', async () => {
    expect((await api.get(`${BASE}/paquetes?precioMin=600&precioMax=100`).set(h)).status).toBe(422);
    expect((await api.get(`${BASE}/paquetes?precioMin=abc`).set(h)).status).toBe(422);
    expect((await api.get(`${BASE}/paquetes?tipo=OTRO`).set(h)).status).toBe(422);
  });
});

describe('GET /paquetes/:id', () => {
  it('devuelve el paquete', async () => {
    const res = await api.get(`${BASE}/paquetes/${esc.agA.paquete.id}`).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ id: esc.agA.paquete.id, nombre: 'Cusco Clásico', precioPersona: '500.00' }),
    );
  });

  it('404 si no existe y 400 si el id es inválido', async () => {
    expect((await api.get(`${BASE}/paquetes/99999`).set(h)).status).toBe(404);
    expect((await api.get(`${BASE}/paquetes/abc`).set(h)).body.error.code).toBe('INVALID_ID');
  });
});

describe('PUT /paquetes/:id', () => {
  const url = () => `${BASE}/paquetes/${esc.agA.paquete.id}`;

  it('actualiza parcialmente', async () => {
    const res = await api.put(url()).set(h).send({ precioPersona: '650.00', activo: false });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ precioPersona: '650.00', activo: false, nombre: 'Cusco Clásico', destino: 'Cusco' }),
    );
  });

  it('valida RN-06 y rechaza body vacío o con campos extra', async () => {
    expect((await api.put(url()).set(h).send({ precioPersona: '0' })).status).toBe(422);
    expect((await api.put(url()).set(h).send({ duracionDias: 0 })).status).toBe(422);
    expect((await api.put(url()).set(h).send({})).status).toBe(422);
    expect((await api.put(url()).set(h).send({ foo: 1 })).status).toBe(422);
  });

  it('404 si no existe', async () => {
    expect((await api.put(`${BASE}/paquetes/99999`).set(h).send({ nombre: 'X' })).status).toBe(404);
  });
});

describe('DELETE /paquetes/:id', () => {
  it('elimina un paquete sin reservas junto con sus salidas (204)', async () => {
    const res = await api.delete(`${BASE}/paquetes/${esc.agA.paquete.id}`).set(h);
    expect(res.status).toBe(204);
    expect((await api.get(`${BASE}/paquetes/${esc.agA.paquete.id}`).set(h)).status).toBe(404);
    expect((await api.get(`${BASE}/salidas/${esc.agA.salida.id}`).set(h)).status).toBe(404);
    expect(await prisma.salida.count({ where: { paqueteId: esc.agA.paquete.id } })).toBe(0);
  });

  it('con salidas que tienen reservas responde 409 TIENE_RESERVAS y no borra nada (RN-17)', async () => {
    expect((await reservar(esc.agA.salida.id, 1)).status).toBe(201);
    const res = await api.delete(`${BASE}/paquetes/${esc.agA.paquete.id}`).set(h);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TIENE_RESERVAS');
    expect(res.body.error.details).toEqual({ reservas: 1 });
    expect(await prisma.paquete.count({ where: { id: esc.agA.paquete.id } })).toBe(1);
    expect(await prisma.salida.count({ where: { id: esc.agA.salida.id } })).toBe(1);

    // Alternativa prevista: desactivarlo.
    const off = await api.put(`${BASE}/paquetes/${esc.agA.paquete.id}`).set(h).send({ activo: false });
    expect(off.status).toBe(200);
  });

  it('404 si no existe', async () => {
    expect((await api.delete(`${BASE}/paquetes/99999`).set(h)).status).toBe(404);
  });
});

describe('POST /paquetes/:id/salidas', () => {
  const paqueteId = () => esc.agA.paquete.id;

  it('crea una salida ABIERTA con cupos calculados y datos del paquete', async () => {
    const res = await crearSalida(paqueteId(), { cupoTotal: 12 });
    expect(res.status).toBe(201);
    const s = res.body.data;
    expect(s).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        agenciaId: esc.agA.agencia.id,
        paqueteId: paqueteId(),
        cupoTotal: 12,
        estado: 'ABIERTA',
        cupoOcupado: 0,
        cupoDisponible: 12,
      }),
    );
    expect(s.fechaSalida).toBe(enDias(30)); // @db.Date como 'YYYY-MM-DD'
    expect(s.fechaRegreso).toBe(enDias(35));
    expect(s.paquete).toEqual({
      id: paqueteId(),
      nombre: 'Cusco Clásico',
      destino: 'Cusco',
      precioPersona: '500.00',
    });
  });

  it('acepta estado CERRADA y regreso igual a la salida', async () => {
    const res = await crearSalida(paqueteId(), { estado: 'CERRADA', fechaRegreso: enDias(30) });
    expect(res.status).toBe(201);
    expect(res.body.data.estado).toBe('CERRADA');
  });

  it.each([
    ['fecha de salida pasada (RN-07)', () => ({ fechaSalida: enDias(-1), fechaRegreso: enDias(3) }), 'fechaSalida'],
    ['fecha de salida hoy (debe ser futura)', () => ({ fechaSalida: hoyISO(), fechaRegreso: enDias(3) }), 'fechaSalida'],
    ['regreso anterior a la salida (RN-07)', () => ({ fechaSalida: enDias(30), fechaRegreso: enDias(29) }), 'fechaRegreso'],
  ])('rechaza con 422: %s', async (_n, extra, campo) => {
    const res = await crearSalida(paqueteId(), extra());
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.campo)).toContain(campo);
  });

  it.each([
    ['cupo 0', { cupoTotal: 0 }],
    ['cupo decimal', { cupoTotal: 2.5 }],
    ['cupo como string', { cupoTotal: '5' }],
    ['fecha inexistente', { fechaSalida: '2099-02-30' }],
    ['fecha con formato inválido', { fechaSalida: '30/12/2099' }],
    ['estado inválido', { estado: 'LLENA' }],
    ['campo desconocido', { foo: 1 }],
  ])('rechaza con 422: %s', async (_n, extra) => {
    const res = await crearSalida(paqueteId(), extra);
    expect(res.status).toBe(422);
  });

  it('404 si el paquete no existe y 400 si el id es inválido', async () => {
    expect((await crearSalida(99999)).status).toBe(404);
    expect((await crearSalida('abc')).body.error.code).toBe('INVALID_ID');
  });
});

describe('GET /salidas y /paquetes/:id/salidas', () => {
  let paquete2;
  let sCorta;
  let sLejana;

  beforeEach(async () => {
    // Fixture: salida +60 d (cupo 5, paquete 1). Se agregan: paquete 2 con +20 d y +90 d (cerrada).
    paquete2 = (await crearPaquete()).body.data;
    sCorta = (await crearSalida(paquete2.id, { fechaSalida: enDias(20), fechaRegreso: enDias(25), cupoTotal: 3 })).body.data;
    sLejana = (
      await crearSalida(paquete2.id, { fechaSalida: enDias(90), fechaRegreso: enDias(95), cupoTotal: 8, estado: 'CERRADA' })
    ).body.data;
  });

  const ids = (res) => res.body.data.map((s) => s.id);

  it('lista ordenada por fecha de salida con cupos y paquete', async () => {
    const res = await api.get(`${BASE}/salidas`).set(h);
    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([sCorta.id, esc.agA.salida.id, sLejana.id]);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 3, totalPages: 1 });
    expect(res.body.data[0]).toEqual(
      expect.objectContaining({ cupoOcupado: 0, cupoDisponible: 3, paquete: expect.objectContaining({ id: paquete2.id }) }),
    );
  });

  it('pagina', async () => {
    const res = await api.get(`${BASE}/salidas?page=2&limit=2`).set(h);
    expect(ids(res)).toEqual([sLejana.id]);
    expect(res.body.meta).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('filtra por estado, paqueteId y rango de fechas', async () => {
    expect(ids(await api.get(`${BASE}/salidas?estado=CERRADA`).set(h))).toEqual([sLejana.id]);
    expect(ids(await api.get(`${BASE}/salidas?paqueteId=${paquete2.id}`).set(h))).toEqual([sCorta.id, sLejana.id]);
    expect(ids(await api.get(`${BASE}/salidas?desde=${enDias(60)}&hasta=${enDias(60)}`).set(h))).toEqual([esc.agA.salida.id]);
    expect(ids(await api.get(`${BASE}/salidas?desde=${enDias(61)}`).set(h))).toEqual([sLejana.id]);
    expect(ids(await api.get(`${BASE}/salidas?hasta=${enDias(20)}`).set(h))).toEqual([sCorta.id]);
  });

  it('filtra por conCupo según la disponibilidad calculada', async () => {
    expect((await reservar(sCorta.id, 3)).status).toBe(201); // llena la salida de cupo 3

    const conCupo = await api.get(`${BASE}/salidas?conCupo=true`).set(h);
    expect(ids(conCupo)).toEqual([esc.agA.salida.id, sLejana.id]);
    expect(conCupo.body.meta.total).toBe(2);

    const sinCupo = await api.get(`${BASE}/salidas?conCupo=false`).set(h);
    expect(ids(sinCupo)).toEqual([sCorta.id]);
    expect(sinCupo.body.data[0]).toEqual(expect.objectContaining({ cupoOcupado: 3, cupoDisponible: 0 }));
    expect(sinCupo.body.meta.total).toBe(1);

    const pagina = await api.get(`${BASE}/salidas?conCupo=true&limit=1&page=2`).set(h);
    expect(ids(pagina)).toEqual([sLejana.id]);
    expect(pagina.body.meta).toEqual({ page: 2, limit: 1, total: 2, totalPages: 2 });
  });

  it('cancelar la reserva libera los cupos (RN-16)', async () => {
    const r = await reservar(sCorta.id, 2);
    expect(r.status).toBe(201);
    expect((await api.get(`${BASE}/salidas/${sCorta.id}`).set(h)).body.data.cupoDisponible).toBe(1);

    const cancelada = await api.patch(`${BASE}/reservas/${r.body.data.id}/estado`).set(h).send({ estado: 'CANCELADA' });
    expect(cancelada.status).toBe(200);
    const salida = await api.get(`${BASE}/salidas/${sCorta.id}`).set(h);
    expect(salida.body.data).toEqual(expect.objectContaining({ cupoOcupado: 0, cupoDisponible: 3 }));
  });

  it('GET /paquetes/:id/salidas lista solo las del paquete y acepta filtros', async () => {
    const res = await api.get(`${BASE}/paquetes/${paquete2.id}/salidas`).set(h);
    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([sCorta.id, sLejana.id]);
    const filtrada = await api.get(`${BASE}/paquetes/${paquete2.id}/salidas?estado=ABIERTA`).set(h);
    expect(ids(filtrada)).toEqual([sCorta.id]);
    expect((await api.get(`${BASE}/paquetes/99999/salidas`).set(h)).status).toBe(404);
  });

  it('rechaza con 422 filtros inválidos', async () => {
    expect((await api.get(`${BASE}/salidas?desde=${enDias(10)}&hasta=${enDias(5)}`).set(h)).status).toBe(422);
    expect((await api.get(`${BASE}/salidas?conCupo=quizas`).set(h)).status).toBe(422);
    expect((await api.get(`${BASE}/salidas?estado=LLENA`).set(h)).status).toBe(422);
    expect((await api.get(`${BASE}/salidas?desde=ayer`).set(h)).status).toBe(422);
    expect((await api.get(`${BASE}/salidas?paqueteId=abc`).set(h)).status).toBe(422);
  });
});

describe('GET /salidas/:id', () => {
  it('devuelve la salida con cupos y paquete', async () => {
    const res = await api.get(`${BASE}/salidas/${esc.agA.salida.id}`).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ id: esc.agA.salida.id, cupoTotal: 5, cupoOcupado: 0, cupoDisponible: 5 }),
    );
    expect(res.body.data.paquete.id).toBe(esc.agA.paquete.id);
  });

  it('404 si no existe y 400 si el id es inválido', async () => {
    expect((await api.get(`${BASE}/salidas/99999`).set(h)).status).toBe(404);
    expect((await api.get(`${BASE}/salidas/abc`).set(h)).body.error.code).toBe('INVALID_ID');
  });
});

describe('PUT /salidas/:id', () => {
  const url = () => `${BASE}/salidas/${esc.agA.salida.id}`;

  it('actualiza cupo, estado y fechas', async () => {
    const res = await api.put(url()).set(h).send({ cupoTotal: 8, estado: 'CERRADA' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ cupoTotal: 8, estado: 'CERRADA', cupoDisponible: 8 }),
    );

    const fechas = await api.put(url()).set(h).send({ fechaSalida: enDias(70), fechaRegreso: enDias(75) });
    expect(fechas.status).toBe(200);
    expect(fechas.body.data.fechaSalida).toBe(enDias(70));
    expect(fechas.body.data.fechaRegreso).toBe(enDias(75));
  });

  it('valida RN-07 combinando con los valores actuales', async () => {
    // Regreso anterior a la salida actual (+60 d).
    const regreso = await api.put(url()).set(h).send({ fechaRegreso: enDias(50) });
    expect(regreso.status).toBe(422);
    expect(regreso.body.error.details.map((d) => d.campo)).toContain('fechaRegreso');

    // Nueva salida posterior al regreso actual (+67 d).
    const salida = await api.put(url()).set(h).send({ fechaSalida: enDias(80) });
    expect(salida.status).toBe(422);

    // Nueva salida en el pasado.
    const pasada = await api.put(url()).set(h).send({ fechaSalida: enDias(-2) });
    expect(pasada.status).toBe(422);
    expect(pasada.body.error.details.map((d) => d.campo)).toContain('fechaSalida');
  });

  it('no exige fecha futura si no cambia fechaSalida (salida ya pasada)', async () => {
    const pasada = await prisma.salida.create({
      data: {
        agenciaId: esc.agA.agencia.id,
        paqueteId: esc.agA.paquete.id,
        fechaSalida: aFechaDB(enDias(-10)),
        fechaRegreso: aFechaDB(enDias(-5)),
        cupoTotal: 4,
      },
    });
    const urlPasada = `${BASE}/salidas/${pasada.id}`;

    const cupo = await api.put(urlPasada).set(h).send({ cupoTotal: 7 });
    expect(cupo.status).toBe(200);
    expect(cupo.body.data.cupoTotal).toBe(7);

    const mismaFecha = await api.put(urlPasada).set(h).send({ fechaSalida: enDias(-10), estado: 'CERRADA' });
    expect(mismaFecha.status).toBe(200);

    const otraPasada = await api.put(urlPasada).set(h).send({ fechaSalida: enDias(-9) });
    expect(otraPasada.status).toBe(422);
  });

  it('cupoTotal menor que los ocupados responde 409 CUPO_MENOR_OCUPADOS (RN-08)', async () => {
    expect((await reservar(esc.agA.salida.id, 3)).status).toBe(201);

    const menor = await api.put(url()).set(h).send({ cupoTotal: 2 });
    expect(menor.status).toBe(409);
    expect(menor.body.error.code).toBe('CUPO_MENOR_OCUPADOS');
    expect(menor.body.error.details).toEqual({ ocupados: 3 });
    expect((await prisma.salida.findUnique({ where: { id: esc.agA.salida.id } })).cupoTotal).toBe(5);

    const igual = await api.put(url()).set(h).send({ cupoTotal: 3 });
    expect(igual.status).toBe(200);
    expect(igual.body.data).toEqual(expect.objectContaining({ cupoTotal: 3, cupoOcupado: 3, cupoDisponible: 0 }));
  });

  it('body vacío, inválido o con campos extra responde 422', async () => {
    expect((await api.put(url()).set(h).send({})).status).toBe(422);
    expect((await api.put(url()).set(h).send({ cupoTotal: 0 })).status).toBe(422);
    expect((await api.put(url()).set(h).send({ estado: 'LLENA' })).status).toBe(422);
    expect((await api.put(url()).set(h).send({ paqueteId: 1 })).status).toBe(422);
  });

  it('404 si no existe', async () => {
    expect((await api.put(`${BASE}/salidas/99999`).set(h).send({ cupoTotal: 3 })).status).toBe(404);
  });
});

describe('DELETE /salidas/:id', () => {
  it('elimina una salida sin reservas (204)', async () => {
    const res = await api.delete(`${BASE}/salidas/${esc.agA.salida.id}`).set(h);
    expect(res.status).toBe(204);
    expect((await api.get(`${BASE}/salidas/${esc.agA.salida.id}`).set(h)).status).toBe(404);
    expect(await prisma.paquete.count({ where: { id: esc.agA.paquete.id } })).toBe(1);
  });

  it('con reservas responde 409 TIENE_RESERVAS (RN-17)', async () => {
    expect((await reservar(esc.agA.salida.id, 1)).status).toBe(201);
    const res = await api.delete(`${BASE}/salidas/${esc.agA.salida.id}`).set(h);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TIENE_RESERVAS');
    expect(res.body.error.details).toEqual({ reservas: 1 });
    expect(await prisma.salida.count({ where: { id: esc.agA.salida.id } })).toBe(1);
  });

  it('404 si no existe', async () => {
    expect((await api.delete(`${BASE}/salidas/99999`).set(h)).status).toBe(404);
  });
});
