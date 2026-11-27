// DTOs de plataforma (2.2): Suscripcion, Agencia y elección de la suscripción actual.
jest.mock('@prisma/client', () => require('./../mocks/prismaClient'));
const { suscripcionDTO, agenciaDTO, elegirSuscripcionActual } = require('../../../src/modules/plataforma/plataforma.dto');
const { hoyISO, aFechaDB } = require('../../../src/utils/fechas');
const { sumarDias } = require('../../../src/modules/plataforma/suscripciones.service');

const HOY = hoyISO();
const PLAN = { id: 1, nombre: 'Básico', precioMensual: '49.00', activo: true, maxUsuarios: 3, maxReservasMes: null, maxPaquetes: 10 };
const s = (id, estado, creado, extra = {}) => ({
  id, agenciaId: 1, planId: 1, estado, createdAt: new Date(creado),
  fechaInicio: aFechaDB(sumarDias(HOY, -10)), fechaFin: aFechaDB(sumarDias(HOY, 20)), plan: PLAN, ...extra,
});

describe('suscripcionDTO', () => {
  it('fechas YYYY-MM-DD, vigente calculado y plan resumido (sin el campo activo)', () => {
    const dto = suscripcionDTO(s(1, 'ACTIVA', '2026-01-01'));
    expect(dto).toEqual({
      id: 1,
      agenciaId: 1,
      estado: 'ACTIVA',
      fechaInicio: sumarDias(HOY, -10),
      fechaFin: sumarDias(HOY, 20),
      vigente: true,
      plan: { id: 1, nombre: 'Básico', precioMensual: '49.00', maxUsuarios: 3, maxReservasMes: null, maxPaquetes: 10 },
      createdAt: new Date('2026-01-01'),
    });
  });

  it('ACTIVA vencida por fecha -> vigente false; SUSPENDIDA -> vigente false', () => {
    expect(suscripcionDTO(s(1, 'ACTIVA', '2026-01-01', { fechaFin: aFechaDB(sumarDias(HOY, -1)) })).vigente).toBe(false);
    expect(suscripcionDTO(s(1, 'SUSPENDIDA', '2026-01-01')).vigente).toBe(false);
  });
});

describe('elegirSuscripcionActual', () => {
  it('sin suscripciones -> null', () => {
    expect(elegirSuscripcionActual([])).toBeNull();
    expect(elegirSuscripcionActual(null)).toBeNull();
    expect(elegirSuscripcionActual(undefined)).toBeNull();
  });

  it('prefiere la ACTIVA aunque exista otra más reciente', () => {
    const lista = [s(1, 'ACTIVA', '2026-01-01'), s(2, 'VENCIDA', '2026-03-01')];
    expect(elegirSuscripcionActual(lista).id).toBe(1);
  });

  it('sin ACTIVA devuelve la más reciente por createdAt, con desempate por id', () => {
    expect(elegirSuscripcionActual([s(1, 'VENCIDA', '2026-01-01'), s(2, 'SUSPENDIDA', '2026-03-01')]).id).toBe(2);
    expect(elegirSuscripcionActual([s(3, 'VENCIDA', '2026-01-01'), s(4, 'VENCIDA', '2026-01-01')]).id).toBe(4);
  });

  it('no modifica el arreglo recibido', () => {
    const lista = [s(1, 'VENCIDA', '2026-01-01'), s(2, 'VENCIDA', '2026-03-01')];
    elegirSuscripcionActual(lista);
    expect(lista.map((x) => x.id)).toEqual([1, 2]);
  });
});

describe('agenciaDTO', () => {
  const agencia = { id: 1, nombre: 'A', ruc: '20111111111', email: 'a@a.test', activa: true, createdAt: new Date(), updatedAt: new Date() };

  it('telefono ausente -> null y suscripcionActual null por defecto', () => {
    const dto = agenciaDTO(agencia);
    expect(dto.telefono).toBeNull();
    expect(dto.suscripcionActual).toBeNull();
  });

  it('convierte la suscripción de Prisma en DTO', () => {
    expect(agenciaDTO(agencia, s(1, 'ACTIVA', '2026-01-01')).suscripcionActual).toMatchObject({ id: 1, vigente: true });
  });
});
