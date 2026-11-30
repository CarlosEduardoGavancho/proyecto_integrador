import { describe, it, expect } from 'vitest';
import {
  formatearSoles,
  formatearNumero,
  nombreCompleto,
  formatearLimite,
} from './formato.js';

// Intl usa espacios no separables; se normalizan antes de comparar.
const normalizar = (s) => s.replace(/\s/g, ' ');

describe('formatearSoles', () => {
  it('formatea strings decimales y números como soles', () => {
    expect(normalizar(formatearSoles('1500'))).toBe('S/ 1,500.00');
    expect(normalizar(formatearSoles('1500.5'))).toBe('S/ 1,500.50');
    expect(normalizar(formatearSoles('1500.00'))).toBe('S/ 1,500.00');
    expect(normalizar(formatearSoles(1500))).toBe('S/ 1,500.00');
  });

  it('muestra guion para valores vacíos o inválidos', () => {
    expect(formatearSoles(null)).toBe('—');
    expect(formatearSoles(undefined)).toBe('—');
    expect(formatearSoles('')).toBe('—');
    expect(formatearSoles('abc')).toBe('—');
  });
});

describe('formatearNumero', () => {
  it('usa separadores es-PE y guion para vacíos', () => {
    expect(normalizar(formatearNumero(1500))).toBe('1,500');
    expect(formatearNumero(null)).toBe('—');
    expect(formatearNumero('')).toBe('—');
  });
});

describe('nombreCompleto', () => {
  it('une nombres y apellidos ignorando partes vacías', () => {
    expect(nombreCompleto({ nombres: 'Ana', apellidos: 'Pérez' })).toBe('Ana Pérez');
    expect(nombreCompleto({ nombres: ' Ana ', apellidos: '' })).toBe('Ana');
  });
});

describe('formatearLimite', () => {
  it('muestra Ilimitado para null y el número en otro caso', () => {
    expect(formatearLimite(null)).toBe('Ilimitado');
    expect(normalizar(formatearLimite(1500))).toBe('1,500');
  });
});
