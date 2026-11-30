import { describe, it, expect } from 'vitest';
import {
  aCentimos,
  deCentimos,
  multiplicar,
  restar,
  compararMontos,
  esMontoValido,
} from './dinero.js';

describe('aCentimos', () => {
  it('convierte strings decimales y números a céntimos enteros', () => {
    expect(aCentimos('1500')).toBe(150000);
    expect(aCentimos('1500.5')).toBe(150050);
    expect(aCentimos('1500.00')).toBe(150000);
    expect(aCentimos(1500)).toBe(150000);
    expect(aCentimos(0.1 + 0.2)).toBe(30);
  });

  it('devuelve NaN para valores no válidos', () => {
    expect(aCentimos('abc')).toBeNaN();
    expect(aCentimos('1.234')).toBeNaN();
    expect(aCentimos(null)).toBeNaN();
  });
});

describe('deCentimos', () => {
  it('formatea céntimos como string con 2 decimales', () => {
    expect(deCentimos(150050)).toBe('1500.50');
    expect(deCentimos(5)).toBe('0.05');
    expect(deCentimos(0)).toBe('0.00');
    expect(deCentimos(-5)).toBe('-0.05');
  });
});

describe('multiplicar', () => {
  it('multiplica precio por cantidad sin errores de coma flotante', () => {
    expect(multiplicar('1250.50', 3)).toBe('3751.50');
    expect(multiplicar('0.10', 3)).toBe('0.30');
  });
});

describe('restar', () => {
  it('resta dos montos en céntimos', () => {
    expect(restar('1500.00', '0.10')).toBe('1499.90');
    expect(restar('100', '250')).toBe('-150.00');
  });
});

describe('compararMontos', () => {
  it('devuelve -1, 0 o 1 según el orden de los montos', () => {
    expect(compararMontos('10.00', '10.5')).toBe(-1);
    expect(compararMontos('10.50', '10.5')).toBe(0);
    expect(compararMontos('11', '10.99')).toBe(1);
  });
});

describe('esMontoValido', () => {
  it('acepta montos positivos con hasta 2 decimales', () => {
    expect(esMontoValido('1500')).toBe(true);
    expect(esMontoValido('1500.5')).toBe(true);
    expect(esMontoValido('99999999.99')).toBe(true);
  });

  it('rechaza ceros, negativos, formatos incorrectos y montos mayores al tope', () => {
    expect(esMontoValido('0')).toBe(false);
    expect(esMontoValido('0.00')).toBe(false);
    expect(esMontoValido('-5')).toBe(false);
    expect(esMontoValido('1.234')).toBe(false);
    expect(esMontoValido('1,500')).toBe(false);
    expect(esMontoValido('')).toBe(false);
    expect(esMontoValido('100000000')).toBe(false);
    expect(esMontoValido(1500)).toBe(false);
  });
});
