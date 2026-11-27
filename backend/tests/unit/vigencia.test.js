// Vigencia de suscripciones (RN-04, D9): ACTIVA y fechaInicio <= hoy <= fechaFin, ambos extremos inclusive.
const { whereVigente, esVigente } = require('../../src/utils/vigencia');
const { aFechaDB } = require('../../src/utils/fechas');

const HOY = '2026-06-15';
const sub = (inicio, fin, estado = 'ACTIVA') => ({ estado, fechaInicio: aFechaDB(inicio), fechaFin: aFechaDB(fin) });

describe('esVigente', () => {
  it('fechaFin = hoy -> vigente (extremo inclusive)', () => {
    expect(esVigente(sub('2026-05-16', HOY), HOY)).toBe(true);
  });

  it('fechaFin = ayer -> no vigente', () => {
    expect(esVigente(sub('2026-05-16', '2026-06-14'), HOY)).toBe(false);
  });

  it('fechaInicio = hoy -> vigente (extremo inclusive)', () => {
    expect(esVigente(sub(HOY, '2026-07-15'), HOY)).toBe(true);
  });

  it('fechaInicio = mañana -> no vigente', () => {
    expect(esVigente(sub('2026-06-16', '2026-07-16'), HOY)).toBe(false);
  });

  it('dentro del rango -> vigente', () => {
    expect(esVigente(sub('2026-06-01', '2026-06-30'), HOY)).toBe(true);
  });

  it.each(['SUSPENDIDA', 'VENCIDA'])('estado %s -> no vigente aunque las fechas incluyan hoy', (estado) => {
    expect(esVigente(sub('2026-06-01', '2026-06-30', estado), HOY)).toBe(false);
  });

  it('falla cerrado con null, undefined, fechas ausentes, no Date o inválidas', () => {
    expect(esVigente(null, HOY)).toBe(false);
    expect(esVigente(undefined, HOY)).toBe(false);
    expect(esVigente({ estado: 'ACTIVA' }, HOY)).toBe(false);
    expect(esVigente({ estado: 'ACTIVA', fechaInicio: '2026-06-01', fechaFin: '2026-06-30' }, HOY)).toBe(false);
    expect(esVigente({ estado: 'ACTIVA', fechaInicio: new Date('x'), fechaFin: new Date('x') }, HOY)).toBe(false);
  });

  it('sin "hoy" explícito usa la fecha actual de la zona de negocio', () => {
    const { hoyISO } = require('../../src/utils/fechas');
    const hoy = hoyISO();
    expect(esVigente(sub(hoy, hoy))).toBe(true);
    expect(esVigente(sub('2000-01-01', '2000-12-31'))).toBe(false);
  });
});

describe('whereVigente', () => {
  it('construye el filtro de Prisma con el día dado', () => {
    expect(whereVigente(HOY)).toEqual({
      estado: 'ACTIVA',
      fechaInicio: { lte: aFechaDB(HOY) },
      fechaFin: { gte: aFechaDB(HOY) },
    });
  });

  it('sin argumento usa hoy y devuelve fechas Date', () => {
    const w = whereVigente();
    expect(w.estado).toBe('ACTIVA');
    expect(w.fechaInicio.lte).toBeInstanceOf(Date);
    expect(w.fechaFin.gte).toBeInstanceOf(Date);
  });
});
