import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { borrarSesion, guardarSesion, leerExpiracion, leerToken } from './sesion.js';

describe('sesion', () => {
  beforeEach(() => {
    borrarSesion();
    window.sessionStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  it('guarda y lee el token y la expiración', () => {
    const expira = new Date(Date.now() + 3600_000).toISOString();
    guardarSesion({ token: 'abc', expiraEn: expira });
    expect(leerToken()).toBe('abc');
    expect(leerExpiracion()).toBe(expira);
    expect(window.sessionStorage.getItem('vg.token')).toBe('abc');
    expect(window.sessionStorage.getItem('vg.expiraEn')).toBe(expira);
  });

  it('borrarSesion limpia memoria y sessionStorage', () => {
    guardarSesion({ token: 'abc', expiraEn: new Date(Date.now() + 3600_000).toISOString() });
    borrarSesion();
    expect(leerToken()).toBeNull();
    expect(window.sessionStorage.getItem('vg.token')).toBeNull();
  });

  it('recupera el token desde sessionStorage tras recargar (memoria vacía)', () => {
    window.sessionStorage.setItem('vg.token', 'persistido');
    window.sessionStorage.setItem('vg.expiraEn', new Date(Date.now() + 3600_000).toISOString());
    expect(leerToken()).toBe('persistido');
  });

  it('devuelve null y limpia si la expiración ya pasó', () => {
    guardarSesion({ token: 'viejo', expiraEn: new Date(Date.now() - 1000).toISOString() });
    expect(leerToken()).toBeNull();
    expect(window.sessionStorage.getItem('vg.token')).toBeNull();
  });
});
