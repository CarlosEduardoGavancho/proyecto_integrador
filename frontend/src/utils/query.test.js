import { describe, it, expect } from 'vitest';
import { limpiarParams } from './query.js';

describe('limpiarParams', () => {
  it('quita undefined, null y cadenas vacías; recorta strings; convierte booleanos', () => {
    expect(limpiarParams({ a: '', b: null, c: ' x ', d: false })).toEqual({ c: 'x', d: 'false' });
  });

  it('quita undefined y cadenas formadas solo por espacios', () => {
    expect(limpiarParams({ a: undefined, b: '   ', c: 'ok' })).toEqual({ c: 'ok' });
  });

  it('convierte números a string y conserva true', () => {
    expect(limpiarParams({ page: 2, limit: 20, activa: true })).toEqual({
      page: '2',
      limit: '20',
      activa: 'true',
    });
  });

  it('no modifica el objeto original', () => {
    const original = { a: ' x ' };
    limpiarParams(original);
    expect(original).toEqual({ a: ' x ' });
  });
});
