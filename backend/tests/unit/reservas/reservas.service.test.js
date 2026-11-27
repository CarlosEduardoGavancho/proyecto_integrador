// Reservas: RN-05 (límite mensual) en su sitio exacto del flujo de crear (después de bloquear la salida y de
// validar el cupo, antes de generar el código) y reglas de estado (RN-12/13, RN-18).
jest.mock('@prisma/client', () => require('../mocks/prismaClient'));
const { prisma } = require('../../../src/config/prisma');
const service = require('../../../src/modules/reservas/reservas.service');
const { rangoMesActual, anioActual } = require('../../../src/utils/fechas');
const { reiniciar, textoSql, capturar } = require('../mocks/utilesPrisma');

const CTX = { agenciaId: 1, usuarioId: 10, rol: 'ADMIN_AGENCIA' };
const SUSCRIPCION = { id: 1, plan: { nombre: 'Básico', maxUsuarios: 3, maxReservasMes: 50, maxPaquetes: 10 } };
const PASAJERO = { tipoDocumento: 'DNI', documento: '12345678', nombres: 'Ana', apellidos: 'Quispe' };
const BODY = { clienteId: 4, salidaId: 6, pasajeros: [PASAJERO, { ...PASAJERO, documento: '87654321' }] };
const AHORA = new Date('2026-06-01T10:00:00Z');

const FILA_SALIDA = { id: 6, cupoTotal: 5, estado: 'ABIERTA', fechaSalida: AHORA, paqueteId: 3 };
const DETALLE = {
  id: 99, codigo: 'RES-X', estado: 'PENDIENTE', total: '1000.00', precioPersona: '500.00', observaciones: null, createdAt: AHORA,
  cliente: { id: 4, nombres: 'Ana', apellidos: 'Quispe', documento: '1' },
  salida: { id: 6, fechaSalida: AHORA, paquete: { id: 3, nombre: 'Cusco', destino: 'Cusco' } },
  creadaPor: { id: 10, nombre: 'Admin' },
  _count: { pasajeros: 2 },
  pasajeros: [{ id: 1, ...PASAJERO, fechaNacimiento: null }],
  pagos: [],
};

// $queryRaw reconoce la consulta por su texto SQL y deja el registro del orden.
let log;
const instalarQueryRaw = ({ salida = [FILA_SALIDA], siguiente = 1 } = {}) => {
  prisma.$queryRaw.mockImplementation(async (q) => {
    const t = textoSql(q);
    if (/FROM salidas/.test(t)) { log.push('bloquear-salida'); return salida; }
    if (/MAX\(/.test(t)) { log.push('codigo-max'); return [{ siguiente }]; }
    if (/FROM agencias/.test(t)) { log.push('bloquear-agencia'); return [{ id: 1 }]; }
    return [];
  });
};

beforeEach(() => {
  reiniciar(prisma);
  log = [];
  instalarQueryRaw();
  prisma.cliente.findFirst.mockResolvedValue({ id: 4, activo: true });
  prisma.paquete.findFirst.mockResolvedValue({ activo: true, precioPersona: '500.00' });
  prisma.reserva.findMany.mockResolvedValue([]); // ocupados
  prisma.suscripcion.findFirst.mockImplementation(async () => { log.push('vigente'); return SUSCRIPCION; });
  prisma.reserva.count.mockImplementation(async () => { log.push('contar-mes'); return 0; });
  prisma.reserva.create.mockImplementation(async () => { log.push('crear'); return { id: 99 }; });
  prisma.pasajero.createMany.mockResolvedValue({ count: 2 });
  prisma.reserva.findFirst.mockResolvedValue(DETALLE);
});

describe('crear: RN-05 maxReservasMes', () => {
  it('orden: bloquear salida -> bloquear agencia -> límite -> código -> create', async () => {
    await service.crear(CTX, BODY);
    expect(log).toEqual([
      'bloquear-salida', 'bloquear-agencia', 'vigente', 'contar-mes', 'bloquear-agencia', 'codigo-max', 'crear',
    ]);
  });

  it('cuenta las reservas del mes calendario actual de la agencia, sin filtrar por estado', async () => {
    await service.crear(CTX, BODY);
    const { desde, hasta } = rangoMesActual();
    expect(prisma.reserva.count).toHaveBeenCalledWith({ where: { agenciaId: 1, createdAt: { gte: desde, lt: hasta } } });
  });

  it('con el límite mensual alcanzado -> 409 LIMITE_PLAN: no genera código ni crea reserva ni pasajeros', async () => {
    prisma.reserva.count.mockImplementation(async () => { log.push('contar-mes'); return 50; });
    const err = await capturar(() => service.crear(CTX, BODY));
    expect(err.status).toBe(409);
    expect(err.code).toBe('LIMITE_PLAN');
    expect(err.details).toEqual({ recurso: 'reservasMes', limite: 50, usados: 50 });
    expect(log).not.toContain('codigo-max');
    expect(log).not.toContain('crear');
    expect(prisma.reserva.create).not.toHaveBeenCalled();
    expect(prisma.pasajero.createMany).not.toHaveBeenCalled();
  });

  it('con 49 de 50 todavía permite crear', async () => {
    prisma.reserva.count.mockResolvedValue(49);
    await expect(service.crear(CTX, BODY)).resolves.toMatchObject({ id: 99 });
  });

  it('plan con maxReservasMes null (ilimitado) no cuenta', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue({ id: 1, plan: { ...SUSCRIPCION.plan, maxReservasMes: null } });
    await service.crear(CTX, BODY);
    expect(prisma.reserva.count).not.toHaveBeenCalled();
  });

  it('CUPO_INSUFICIENTE se valida antes que el límite del plan (no llega a consultar la suscripción)', async () => {
    instalarQueryRaw({ salida: [{ ...FILA_SALIDA, cupoTotal: 1 }] });
    const err = await capturar(() => service.crear(CTX, BODY));
    expect(err.code).toBe('CUPO_INSUFICIENTE');
    expect(err.details).toEqual({ disponibles: 1, solicitados: 2 });
    expect(log).toEqual(['bloquear-salida']);
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('salida inexistente -> 404 sin verificar el límite', async () => {
    instalarQueryRaw({ salida: [] });
    expect((await capturar(() => service.crear(CTX, BODY))).status).toBe(404);
    expect(prisma.suscripcion.findFirst).not.toHaveBeenCalled();
  });

  it('cliente inactivo -> 409 CLIENTE_INACTIVO antes de bloquear nada', async () => {
    prisma.cliente.findFirst.mockResolvedValue({ id: 4, activo: false });
    const err = await capturar(() => service.crear(CTX, BODY));
    expect(err.code).toBe('CLIENTE_INACTIVO');
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('salida cerrada o paquete inactivo -> 409 SALIDA_NO_DISPONIBLE', async () => {
    instalarQueryRaw({ salida: [{ ...FILA_SALIDA, estado: 'CERRADA' }] });
    expect((await capturar(() => service.crear(CTX, BODY))).code).toBe('SALIDA_NO_DISPONIBLE');
    prisma.paquete.findFirst.mockResolvedValue({ activo: false, precioPersona: '500.00' });
    instalarQueryRaw();
    expect((await capturar(() => service.crear(CTX, BODY))).code).toBe('SALIDA_NO_DISPONIBLE');
  });

  it('sin suscripción vigente -> 403 SUSCRIPCION_NO_VIGENTE (defensivo)', async () => {
    prisma.suscripcion.findFirst.mockResolvedValue(null);
    const err = await capturar(() => service.crear(CTX, BODY));
    expect(err.status).toBe(403);
    expect(err.code).toBe('SUSCRIPCION_NO_VIGENTE');
  });

  it('éxito: código RES-AAAA-NNNN, precio de la salida y total = precio x pasajeros (RN-11)', async () => {
    instalarQueryRaw({ siguiente: 7 });
    await service.crear(CTX, BODY);
    const { data } = prisma.reserva.create.mock.calls[0][0];
    expect(data.codigo).toBe(`RES-${anioActual()}-0007`);
    expect(data).toMatchObject({ clienteId: 4, salidaId: 6, creadaPorId: 10 });
    expect(String(data.precioPersona)).toBe('500');
    expect(data.total.toFixed(2)).toBe('1000.00');
    const filas = prisma.pasajero.createMany.mock.calls[0][0].data;
    expect(filas).toHaveLength(2);
    expect(filas[0]).toMatchObject({ agenciaId: 1, reservaId: 99, documento: '12345678', fechaNacimiento: null });
  });
});

describe('cambiarEstado: RN-12, RN-13 y RN-18', () => {
  const FILA_RESERVA = { id: 99, salidaId: 6, clienteId: 4, creadaPorId: 10, estado: 'PENDIENTE', precioPersona: '500.00', total: '1000.00' };
  beforeEach(() => {
    prisma.$queryRaw.mockResolvedValue([FILA_RESERVA]);
    prisma.pago.aggregate.mockResolvedValue({ _sum: { monto: '0' } });
    prisma.reserva.update.mockResolvedValue({});
  });

  it('el AGENTE no puede completar (403) aun con la reserva visible; el 404 tiene prioridad', async () => {
    const agente = { ...CTX, rol: 'AGENTE' };
    expect((await capturar(() => service.cambiarEstado(agente, 99, { estado: 'COMPLETADA' }))).status).toBe(403);
    prisma.$queryRaw.mockResolvedValue([]);
    expect((await capturar(() => service.cambiarEstado(agente, 99, { estado: 'COMPLETADA' }))).status).toBe(404);
  });

  it('confirmar sin adelanto mínimo -> 409; transición inválida -> 409 sin actualizar', async () => {
    const e1 = await capturar(() => service.cambiarEstado(CTX, 99, { estado: 'CONFIRMADA' }));
    expect(e1.status).toBe(409);
    const e2 = await capturar(() => service.cambiarEstado(CTX, 99, { estado: 'COMPLETADA' }));
    expect(e2.status).toBe(409);
    expect(prisma.reserva.update).not.toHaveBeenCalled();
  });

  it('con el adelanto cubierto confirma', async () => {
    prisma.pago.aggregate.mockResolvedValue({ _sum: { monto: '300.00' } });
    await service.cambiarEstado(CTX, 99, { estado: 'CONFIRMADA' });
    expect(prisma.reserva.update).toHaveBeenCalledWith({ where: { id: 99 }, data: { estado: 'CONFIRMADA' } });
  });
});

describe('eliminar y actualizar: RN-17', () => {
  const FILA_RESERVA = { id: 99, salidaId: 6, clienteId: 4, creadaPorId: 10, estado: 'PENDIENTE', precioPersona: '500.00', total: '1000.00' };
  beforeEach(() => prisma.$queryRaw.mockResolvedValue([FILA_RESERVA]));

  it('eliminar con pagos -> 409 RESERVA_NO_EDITABLE', async () => {
    prisma.pago.count.mockResolvedValue(1);
    const err = await capturar(() => service.eliminar(CTX, 99));
    expect(err.code).toBe('RESERVA_NO_EDITABLE');
    expect(prisma.reserva.delete).not.toHaveBeenCalled();
  });

  it('eliminar una pendiente sin pagos -> borra', async () => {
    prisma.pago.count.mockResolvedValue(0);
    await service.eliminar(CTX, 99);
    expect(prisma.reserva.delete).toHaveBeenCalledWith({ where: { id: 99 } });
  });

  it('actualizar una reserva no pendiente -> 409 RESERVA_NO_EDITABLE', async () => {
    prisma.$queryRaw.mockResolvedValue([{ ...FILA_RESERVA, estado: 'CONFIRMADA' }]);
    expect((await capturar(() => service.actualizar(CTX, 99, { observaciones: 'x' }))).code).toBe('RESERVA_NO_EDITABLE');
  });
});

describe('listar y obtener: RN-18 (el AGENTE solo ve las suyas)', () => {
  beforeEach(() => {
    prisma.reserva.count.mockResolvedValue(1);
    prisma.reserva.findMany.mockResolvedValue([DETALLE]);
    prisma.pago.groupBy.mockResolvedValue([{ reservaId: 99, _sum: { monto: '300.00' } }]);
  });

  it('el AGENTE filtra por creadaPorId; el ADMIN_AGENCIA no', async () => {
    await service.listar({ ...CTX, rol: 'AGENTE' }, { page: 1, limit: 10 });
    expect(prisma.reserva.findMany.mock.calls[0][0].where).toEqual({ creadaPorId: 10 });
    await service.listar(CTX, { page: 1, limit: 10 });
    expect(prisma.reserva.findMany.mock.calls[1][0].where).toEqual({});
  });

  it('aplica filtros y calcula pagado y saldo por reserva', async () => {
    const r = await service.listar(CTX, {
      page: 1, limit: 10, estado: 'PENDIENTE', clienteId: 4, salidaId: 6, q: 'RES', desde: '2026-06-01', hasta: '2026-06-30',
    });
    const { where } = prisma.reserva.findMany.mock.calls[0][0];
    expect(where).toMatchObject({ estado: 'PENDIENTE', clienteId: 4, salidaId: 6, codigo: { contains: 'RES' } });
    expect(where.createdAt.gte).toBeInstanceOf(Date);
    expect(where.createdAt.lt).toBeInstanceOf(Date);
    expect(r.total).toBe(1);
    expect(r.items[0].pagado.toFixed(2)).toBe('300.00');
    expect(r.items[0].saldo.toFixed(2)).toBe('700.00');
    expect(r.items[0].cantidadPasajeros).toBe(2);
  });

  it('obtener: reserva ajena o inexistente -> 404', async () => {
    prisma.reserva.findFirst.mockResolvedValue(null);
    const err = await capturar(() => service.obtener({ ...CTX, rol: 'AGENTE' }, 99));
    expect(err.status).toBe(404);
    expect(prisma.reserva.findFirst.mock.calls[0][0].where).toEqual({ id: 99, creadaPorId: 10 });
  });

  it('obtener devuelve el detalle con pasajeros y adelanto mínimo', async () => {
    const r = await service.obtener(CTX, 99);
    expect(r.codigo).toBe('RES-X');
    expect(r.pasajeros).toHaveLength(1);
    expect(r.adelantoMinimo.toFixed(2)).toBe('300.00');
  });
});

describe('actualizar con pasajeros (cupo y total)', () => {
  const FILA_RESERVA = { id: 99, salidaId: 6, clienteId: 4, creadaPorId: 10, estado: 'PENDIENTE', precioPersona: '500.00', total: '1000.00' };
  beforeEach(() => {
    prisma.$queryRaw.mockImplementation(async (q) => (/FROM salidas/.test(textoSql(q)) ? [FILA_SALIDA] : [FILA_RESERVA]));
    prisma.pasajero.count.mockResolvedValue(2);
    prisma.reserva.findMany.mockResolvedValue([{ salidaId: 6, _count: { pasajeros: 2 } }]); // ocupados: los 2 propios
    prisma.pago.aggregate.mockResolvedValue({ _sum: { monto: '0' } });
    prisma.reserva.update.mockResolvedValue({});
    prisma.pasajero.deleteMany.mockResolvedValue({ count: 2 });
  });

  it('más pasajeros que el cupo disponible (descontando los propios) -> 409 CUPO_INSUFICIENTE', async () => {
    const pasajeros = Array.from({ length: 6 }, () => PASAJERO);
    const err = await capturar(() => service.actualizar(CTX, 99, { pasajeros }));
    expect(err.code).toBe('CUPO_INSUFICIENTE');
    expect(err.details).toEqual({ disponibles: 5, solicitados: 6 });
    expect(prisma.pasajero.deleteMany).not.toHaveBeenCalled();
  });

  it('un total menor que lo ya pagado -> 409 TOTAL_MENOR_PAGADO', async () => {
    prisma.pago.aggregate.mockResolvedValue({ _sum: { monto: '900.00' } });
    const err = await capturar(() => service.actualizar(CTX, 99, { pasajeros: [PASAJERO] }));
    expect(err.code).toBe('TOTAL_MENOR_PAGADO');
    expect(prisma.reserva.update).not.toHaveBeenCalled();
  });

  it('reemplaza los pasajeros y recalcula el total con el precio guardado (RN-11)', async () => {
    await service.actualizar(CTX, 99, { pasajeros: [PASAJERO, PASAJERO, PASAJERO], observaciones: 'nota' });
    const { data } = prisma.reserva.update.mock.calls[0][0];
    expect(data.total.toFixed(2)).toBe('1500.00');
    expect(data.observaciones).toBe('nota');
    expect(prisma.pasajero.deleteMany).toHaveBeenCalledWith({ where: { reservaId: 99 } });
    expect(prisma.pasajero.createMany.mock.calls[0][0].data).toHaveLength(3);
  });

  it('solo observaciones: no toca pasajeros ni la salida', async () => {
    await service.actualizar(CTX, 99, { observaciones: 'x' });
    expect(prisma.pasajero.deleteMany).not.toHaveBeenCalled();
    expect(prisma.reserva.update).toHaveBeenCalledWith({ where: { id: 99 }, data: { observaciones: 'x' } });
  });
});
