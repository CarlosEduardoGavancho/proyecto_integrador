// Pruebas de integración de Clientes: alta y validación, RN-03 (documento único por agencia),
// listado con filtros y paginación, edición parcial y RN-17 (no eliminar clientes con reservas).
const { api, headersDe, limpiarBD } = require('../helpers/http');
const { crearEscenario, DOCUMENTO_COMUN } = require('../helpers/fixtures');
const { prisma } = require('../../src/config/prisma');

const URL = '/api/v1/clientes';
let esc;
let h; // cabeceras del admin de A

const crear = (datos) => api.post(URL).set(h).send(datos);
const nuevo = (extra = {}) => ({ documento: '87654321', nombres: 'Luis', apellidos: 'Rojas', ...extra });

beforeEach(async () => {
  await limpiarBD();
  esc = await crearEscenario();
  h = headersDe(esc.agA.admin);
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('POST /clientes', () => {
  it('crea un cliente con valores por defecto y lo asigna a la agencia del contexto', async () => {
    const res = await crear(nuevo());
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        agenciaId: esc.agA.agencia.id,
        tipoDocumento: 'DNI',
        documento: '87654321',
        nombres: 'Luis',
        apellidos: 'Rojas',
        email: null,
        telefono: null,
        activo: true,
      }),
    );
  });

  it('acepta email, teléfono y otro tipo de documento, y recorta espacios', async () => {
    const res = await crear({
      tipoDocumento: 'PASAPORTE',
      documento: '  AB123456 ',
      nombres: ' María ',
      apellidos: ' Gómez ',
      email: 'maria@correo.com',
      telefono: '999888777',
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        tipoDocumento: 'PASAPORTE',
        documento: 'AB123456',
        nombres: 'María',
        apellidos: 'Gómez',
        email: 'maria@correo.com',
        telefono: '999888777',
      }),
    );
  });

  it('un agente también puede crear clientes', async () => {
    const res = await api.post(URL).set(headersDe(esc.agA.agente)).send(nuevo());
    expect(res.status).toBe(201);
  });

  it.each([
    ['DNI con menos de 8 dígitos', nuevo({ documento: '1234567' }), 'documento'],
    ['DNI con letras', nuevo({ documento: '1234567A' }), 'documento'],
    ['sin nombres', { documento: '87654321', apellidos: 'Rojas' }, 'nombres'],
    ['nombres vacíos', nuevo({ nombres: '   ' }), 'nombres'],
    ['sin apellidos', { documento: '87654321', nombres: 'Luis' }, 'apellidos'],
    ['sin documento', { nombres: 'Luis', apellidos: 'Rojas' }, 'documento'],
    ['email inválido', nuevo({ email: 'no-es-correo' }), 'email'],
    ['tipoDocumento inválido', nuevo({ tipoDocumento: 'LICENCIA' }), 'tipoDocumento'],
    ['teléfono de más de 20 caracteres', nuevo({ telefono: '1'.repeat(21) }), 'telefono'],
    ['nombres de más de 80 caracteres', nuevo({ nombres: 'a'.repeat(81) }), 'nombres'],
  ])('rechaza con 422: %s', async (_n, body, campo) => {
    const res = await crear(body);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d) => d.campo)).toContain(campo);
  });

  it('rechaza campos desconocidos con 422 (body estricto)', async () => {
    const res = await crear(nuevo({ rol: 'ADMIN' }));
    expect(res.status).toBe(422);
  });

  it('documento repetido en la misma agencia responde 409 DUPLICADO (RN-03)', async () => {
    const res = await crear(nuevo({ documento: DOCUMENTO_COMUN }));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICADO');
  });
});

describe('GET /clientes', () => {
  beforeEach(async () => {
    // Quedan: Alvarez Beto, Alvarez Zoe, Quispe Ana (fixture), Zapata Carlos (inactivo).
    await crear(nuevo({ documento: '10000001', nombres: 'Zoe', apellidos: 'Alvarez', email: 'zoe@viajes.com' }));
    await crear(nuevo({ documento: '10000002', nombres: 'Beto', apellidos: 'Alvarez' }));
    const z = await crear(nuevo({ documento: '10000003', nombres: 'Carlos', apellidos: 'Zapata' }));
    await api.put(`${URL}/${z.body.data.id}`).set(h).send({ activo: false });
  });

  it('ordena por apellidos y nombres y entrega meta de paginación', async () => {
    const res = await api.get(URL).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data.map((c) => `${c.apellidos} ${c.nombres}`)).toEqual([
      'Alvarez Beto',
      'Alvarez Zoe',
      'Quispe Ana',
      'Zapata Carlos',
    ]);
    expect(res.body.meta).toEqual({ page: 1, limit: 10, total: 4, totalPages: 1 });
  });

  it('pagina con page y limit', async () => {
    const p2 = await api.get(`${URL}?page=2&limit=3`).set(h);
    expect(p2.body.data).toHaveLength(1);
    expect(p2.body.data[0].apellidos).toBe('Zapata');
    expect(p2.body.meta).toEqual({ page: 2, limit: 3, total: 4, totalPages: 2 });

    const fuera = await api.get(`${URL}?page=9&limit=3`).set(h);
    expect(fuera.body.data).toEqual([]);
    expect(fuera.body.meta.total).toBe(4);
  });

  it('filtra por q en nombres, apellidos, documento y email sin distinguir mayúsculas', async () => {
    const porApellido = await api.get(`${URL}?q=QUISPE`).set(h);
    expect(porApellido.body.data.map((c) => c.documento)).toEqual([DOCUMENTO_COMUN]);

    const porNombre = await api.get(`${URL}?q=zoe`).set(h);
    expect(porNombre.body.data).toHaveLength(1);

    const porDocumento = await api.get(`${URL}?q=10000003`).set(h);
    expect(porDocumento.body.data.map((c) => c.apellidos)).toEqual(['Zapata']);

    const porEmail = await api.get(`${URL}?q=viajes.com`).set(h);
    expect(porEmail.body.data.map((c) => c.nombres)).toEqual(['Zoe']);

    const ninguno = await api.get(`${URL}?q=inexistente`).set(h);
    expect(ninguno.body.data).toEqual([]);
    expect(ninguno.body.meta).toEqual({ page: 1, limit: 10, total: 0, totalPages: 0 });
  });

  it('filtra por activo=true y activo=false (no confunde "false" con true)', async () => {
    const inactivos = await api.get(`${URL}?activo=false`).set(h);
    expect(inactivos.body.data.map((c) => c.apellidos)).toEqual(['Zapata']);

    const activos = await api.get(`${URL}?activo=true`).set(h);
    expect(activos.body.data).toHaveLength(3);
    expect(activos.body.data.every((c) => c.activo)).toBe(true);
  });

  it('combina filtros', async () => {
    const res = await api.get(`${URL}?q=alvarez&activo=true&limit=1`).set(h);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.meta.totalPages).toBe(2);
  });
});

describe('GET /clientes/:id', () => {
  it('devuelve el cliente', async () => {
    const res = await api.get(`${URL}/${esc.agA.cliente.id}`).set(h);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ id: esc.agA.cliente.id, nombres: 'Ana', apellidos: 'Quispe' }),
    );
  });

  it('responde 404 si no existe y 400 si el id es inválido', async () => {
    const noExiste = await api.get(`${URL}/99999`).set(h);
    expect(noExiste.status).toBe(404);
    expect(noExiste.body.error.code).toBe('NOT_FOUND');
    const invalido = await api.get(`${URL}/abc`).set(h);
    expect(invalido.status).toBe(400);
    expect(invalido.body.error.code).toBe('INVALID_ID');
  });
});

describe('PUT /clientes/:id', () => {
  const url = () => `${URL}/${esc.agA.cliente.id}`;

  it('actualiza parcialmente sin tocar los demás campos', async () => {
    const res = await api.put(url()).set(h).send({ telefono: '955444333' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({ telefono: '955444333', nombres: 'Ana', apellidos: 'Quispe', documento: DOCUMENTO_COMUN }),
    );
  });

  it('permite desactivar, reactivar y limpiar el email', async () => {
    await api.put(url()).set(h).send({ email: 'ana@correo.com' });
    const limpio = await api.put(url()).set(h).send({ email: null });
    expect(limpio.body.data.email).toBeNull();

    const off = await api.put(url()).set(h).send({ activo: false });
    expect(off.body.data.activo).toBe(false);
    const on = await api.put(url()).set(h).send({ activo: true });
    expect(on.body.data.activo).toBe(true);
  });

  it('body vacío o con campos desconocidos responde 422', async () => {
    expect((await api.put(url()).set(h).send({})).status).toBe(422);
    expect((await api.put(url()).set(h).send({ foo: 1 })).status).toBe(422);
    expect((await api.put(url()).set(h).send({ activo: 'si' })).status).toBe(422);
  });

  it('valida el DNI contra los valores guardados', async () => {
    const malDni = await api.put(url()).set(h).send({ documento: 'abc' });
    expect(malDni.status).toBe(422);
    expect(malDni.body.error.details[0].campo).toBe('documento');

    // El documento actual es un DNI de 8 dígitos: pasar a CE es válido.
    const aCe = await api.put(url()).set(h).send({ tipoDocumento: 'CE' });
    expect(aCe.status).toBe(200);
    expect(aCe.body.data.tipoDocumento).toBe('CE');

    // Con documento alfanumérico no se puede volver a DNI.
    await api.put(url()).set(h).send({ documento: 'CE-9988' });
    const vuelveDni = await api.put(url()).set(h).send({ tipoDocumento: 'DNI' });
    expect(vuelveDni.status).toBe(422);
  });

  it('cambiar a un documento ya usado en la agencia responde 409 DUPLICADO', async () => {
    const otro = await crear(nuevo());
    const res = await api.put(`${URL}/${otro.body.data.id}`).set(h).send({ documento: DOCUMENTO_COMUN });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('DUPLICADO');
  });

  it('responde 404 si el cliente no existe', async () => {
    const res = await api.put(`${URL}/99999`).set(h).send({ nombres: 'X' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /clientes/:id', () => {
  it('elimina un cliente sin reservas (204) y luego responde 404', async () => {
    const c = await crear(nuevo());
    const del = await api.delete(`${URL}/${c.body.data.id}`).set(h);
    expect(del.status).toBe(204);
    expect(del.text).toBe('');
    const get = await api.get(`${URL}/${c.body.data.id}`).set(h);
    expect(get.status).toBe(404);
  });

  it('un cliente con reservas responde 409 TIENE_RESERVAS y puede desactivarse (RN-17)', async () => {
    const reserva = await api.post('/api/v1/reservas').set(h).send({
      clienteId: esc.agA.cliente.id,
      salidaId: esc.agA.salida.id,
      pasajeros: [{ documento: '20000001', nombres: 'Pas', apellidos: 'Uno' }],
    });
    expect(reserva.status).toBe(201);

    const del = await api.delete(`${URL}/${esc.agA.cliente.id}`).set(h);
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe('TIENE_RESERVAS');
    expect(await prisma.cliente.count({ where: { id: esc.agA.cliente.id } })).toBe(1);

    const off = await api.put(`${URL}/${esc.agA.cliente.id}`).set(h).send({ activo: false });
    expect(off.status).toBe(200);
    expect(off.body.data.activo).toBe(false);
  });

  it('responde 404 si no existe', async () => {
    const res = await api.delete(`${URL}/99999`).set(h);
    expect(res.status).toBe(404);
  });
});
