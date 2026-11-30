import { describe, expect, it } from 'vitest';
import { dni, email, entero, fecha, largoMax, monto, passwordNueva, requerido, ruc } from './validacion.js';

describe('validacion', () => {
  it('requerido', () => {
    expect(requerido('  ')).toBeTruthy();
    expect(requerido('', 'Falta')).toBe('Falta');
    expect(requerido(' a ')).toBeNull();
    expect(requerido(undefined)).toBeTruthy();
  });

  it('largoMax recorta espacios', () => {
    expect(largoMax('  abc  ', 3)).toBeNull();
    expect(largoMax('abcd', 3)).toBeTruthy();
  });

  it('email: vacío es válido, formato simple, máximo 120', () => {
    expect(email('')).toBeNull();
    expect(email('ana@agencia.pe')).toBeNull();
    expect(email('ana@agencia')).toBeTruthy();
    expect(email('ana agencia@x.pe')).toBeTruthy();
    expect(email(`${'a'.repeat(116)}@x.pe`)).toBeTruthy();
  });

  it('dni solo se exige para el tipo DNI', () => {
    expect(dni('DNI', '12345678')).toBeNull();
    expect(dni('DNI', '1234567')).toBe('El DNI debe tener 8 dígitos');
    expect(dni('DNI', '1234567a')).toBe('El DNI debe tener 8 dígitos');
    expect(dni('PASAPORTE', 'ABC')).toBeNull();
    expect(dni('CE', '1')).toBeNull();
  });

  it('ruc', () => {
    expect(ruc('20123456789')).toBeNull();
    expect(ruc('2012345678')).toBe('El RUC debe tener 11 dígitos');
    expect(ruc('2012345678a')).toBe('El RUC debe tener 11 dígitos');
  });

  it('passwordNueva: 8–72, letra y dígito, máximo 72 bytes', () => {
    expect(passwordNueva('abc12345')).toBeNull();
    expect(passwordNueva('abc1234')).toBeTruthy();
    expect(passwordNueva('abcdefgh')).toBeTruthy();
    expect(passwordNueva('12345678')).toBeTruthy();
    expect(passwordNueva(`a1${'x'.repeat(71)}`)).toBeTruthy();
    // 40 letras con tilde ocupan 80 bytes aunque tengan 41 caracteres
    expect(passwordNueva(`a1${'ñ'.repeat(40)}`)).toBeTruthy();
    expect(passwordNueva(`a1${'x'.repeat(70)}`)).toBeNull();
  });

  it('monto', () => {
    expect(monto('1500')).toBeNull();
    expect(monto('1500.5')).toBeNull();
    expect(monto('0')).toBeTruthy();
    expect(monto('10.999')).toBeTruthy();
    expect(monto('abc')).toBeTruthy();
    expect(monto('100000000')).toBeTruthy();
  });

  it('entero con rango', () => {
    expect(entero('5', 1, 10)).toBeNull();
    expect(entero('0', 1, 10)).toBeTruthy();
    expect(entero('11', 1, 10)).toBeTruthy();
    expect(entero('1.5', 1, 10)).toBeTruthy();
    expect(entero('', 1, 10)).toBeTruthy();
    expect(entero('7', 1)).toBeNull();
  });

  it('fecha real', () => {
    expect(fecha('2026-12-01')).toBeNull();
    expect(fecha('2026-02-30')).toBeTruthy();
    expect(fecha('01/12/2026')).toBeTruthy();
    expect(fecha('')).toBeTruthy();
  });
});
