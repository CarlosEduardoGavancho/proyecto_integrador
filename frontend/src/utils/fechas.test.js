import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  hoyLima,
  mananaLima,
  formatearFecha,
  formatearFechaHora,
  diasHasta,
} from './fechas.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('hoyLima', () => {
  it('usa la fecha de Lima, no la de UTC (03:00Z aún es el día anterior)', () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-12-01T03:00:00Z'));
    expect(hoyLima()).toBe('2026-11-30');
  });
});

describe('mananaLima', () => {
  it('devuelve el día siguiente en Lima, cruzando mes y año', () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-12-31T15:00:00Z'));
    expect(mananaLima()).toBe('2027-01-01');
  });
});

describe('formatearFecha', () => {
  it('formatea YYYY-MM-DD sin desfase de zona horaria', () => {
    expect(formatearFecha('2026-12-01')).toBe('1 dic 2026');
    expect(formatearFecha('2026-03-09')).toBe('9 mar 2026');
  });

  it('devuelve guion para vacíos o fechas inexistentes', () => {
    expect(formatearFecha(null)).toBe('—');
    expect(formatearFecha('')).toBe('—');
    expect(formatearFecha('2026-02-30')).toBe('—');
    expect(formatearFecha('01/12/2026')).toBe('—');
  });
});

describe('formatearFechaHora', () => {
  it('muestra la hora en Lima (10:00Z → 05:00)', () => {
    expect(formatearFechaHora('2026-12-01T10:00:00Z')).toBe('1 dic 2026, 05:00');
  });

  it('devuelve guion para vacíos o inválidos', () => {
    expect(formatearFechaHora(null)).toBe('—');
    expect(formatearFechaHora('no-es-fecha')).toBe('—');
  });
});

describe('diasHasta', () => {
  it('cuenta días desde hoy en Lima (negativo si ya pasó)', () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-12-01T03:00:00Z'));
    expect(diasHasta('2026-11-30')).toBe(0);
    expect(diasHasta('2026-12-10')).toBe(10);
    expect(diasHasta('2026-11-20')).toBe(-10);
  });

  it('devuelve null para fechas no válidas', () => {
    expect(diasHasta('2026-13-01')).toBeNull();
    expect(diasHasta(undefined)).toBeNull();
  });
});
