import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useFormulario } from './useFormulario.js';

const validar = (v) => ({ nombre: v.nombre ? null : 'Obligatorio' });

describe('useFormulario', () => {
  it('setValor actualiza y limpia el error del campo; cambiados() solo devuelve lo distinto', () => {
    const { result } = renderHook(() => useFormulario({ nombre: 'Ana', telefono: '' }, validar));
    act(() => result.current.setErrores({ nombre: 'x' }));
    act(() => result.current.setValor('nombre', 'Luz'));
    expect(result.current.valores.nombre).toBe('Luz');
    expect(result.current.errores.nombre).toBeUndefined();
    expect(result.current.cambiados()).toEqual({ nombre: 'Luz' });
  });

  it('validarTodo devuelve false y puebla errores', () => {
    const { result } = renderHook(() => useFormulario({ nombre: '' }, validar));
    let ok;
    act(() => { ok = result.current.validarTodo(); });
    expect(ok).toBe(false);
    expect(result.current.errores).toEqual({ nombre: 'Obligatorio' });
    act(() => result.current.setValor('nombre', 'Ana'));
    act(() => { ok = result.current.validarTodo(); });
    expect(ok).toBe(true);
  });

  it('aplicarErrorApi: 422 va a campos; conflicto va al campo mapeado y devuelve el mensaje', () => {
    const { result } = renderHook(() => useFormulario({ documento: '', 'pasajeros.0.documento': '' }));
    let general;
    act(() => {
      general = result.current.aplicarErrorApi({
        status: 422, code: 'VALIDATION_ERROR', message: 'Revisa', campos: { 'pasajeros.0.documento': 'Mal', _general: 'Cuerpo inválido' },
      });
    });
    expect(result.current.errores).toEqual({ 'pasajeros.0.documento': 'Mal' });
    expect(general).toBe('Cuerpo inválido');

    act(() => {
      general = result.current.aplicarErrorApi({ status: 409, code: 'DUPLICADO', message: 'Ya existe', campos: {} }, { DUPLICADO: 'documento' });
    });
    expect(result.current.errores.documento).toBe('Ya existe');
    expect(general).toBe('Ya existe');

    act(() => {
      general = result.current.aplicarErrorApi({ status: 409, code: 'OTRO', message: 'Otro', campos: {} });
    });
    expect(general).toBe('Otro');
  });

  it('aplicarErrorApi: un 422 sobre un campo que el formulario no tiene se devuelve para el Alert', () => {
    const { result } = renderHook(() => useFormulario({ documento: '' }));
    let general;
    act(() => {
      general = result.current.aplicarErrorApi({
        status: 422, code: 'VALIDATION_ERROR', message: 'Revisa', campos: { documento: 'Mal', activo: 'Debe ser booleano' },
      });
    });
    expect(result.current.errores.documento).toBe('Mal');
    expect(general).toBe('activo: Debe ser booleano');

    act(() => {
      general = result.current.aplicarErrorApi({ status: 422, code: 'VALIDATION_ERROR', message: 'Revisa', campos: { documento: 'Mal' } });
    });
    expect(general).toBeNull();
  });

  it('reset vuelve al inicial (o al nuevo)', () => {
    const { result } = renderHook(() => useFormulario({ a: '1' }));
    act(() => result.current.setValor('a', '2'));
    act(() => result.current.reset());
    expect(result.current.valores.a).toBe('1');
    act(() => result.current.reset({ a: '9' }));
    expect(result.current.valores.a).toBe('9');
    expect(result.current.cambiados()).toEqual({});
  });
});
