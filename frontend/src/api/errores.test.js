import axios, { AxiosError } from 'axios';
import { describe, expect, it } from 'vitest';
import { normalizarCampo, normalizarError } from './errores.js';

function errorHttp(status, error) {
  const config = { headers: {}, url: '/x' };
  const respuesta = { status, data: error ? { error } : {}, headers: {}, config, statusText: '' };
  return new AxiosError('fallo', 'ERR_BAD_REQUEST', config, {}, respuesta);
}

describe('normalizarCampo', () => {
  it('acepta ambas notaciones y vacíos', () => {
    expect(normalizarCampo('pasajeros[0].documento')).toBe('pasajeros.0.documento');
    expect(normalizarCampo('pasajeros.0.documento')).toBe('pasajeros.0.documento');
    expect(normalizarCampo('')).toBe('_general');
    expect(normalizarCampo(undefined)).toBe('_general');
  });
});

describe('normalizarError', () => {
  it('422: campos normalizados, primer mensaje por campo y _general', () => {
    const e = normalizarError(errorHttp(422, {
      code: 'VALIDATION_ERROR',
      message: 'Datos inválidos',
      details: [
        { campo: 'pasajeros[0].documento', mensaje: 'El DNI debe tener 8 dígitos' },
        { campo: 'pasajeros.0.documento', mensaje: 'segundo mensaje' },
        { campo: '', mensaje: 'Cuerpo inválido' },
      ],
    }));
    expect(e.status).toBe(422);
    expect(e.code).toBe('VALIDATION_ERROR');
    expect(e.message).toBe('Revisa los campos marcados.');
    expect(e.campos).toEqual({
      'pasajeros.0.documento': 'El DNI debe tener 8 dígitos',
      _general: 'Cuerpo inválido',
    });
  });

  it('409 con mensaje en función usa los details', () => {
    const e = normalizarError(errorHttp(409, {
      code: 'LIMITE_PLAN',
      message: 'texto del backend',
      details: { recurso: 'paquetes', limite: 10, usados: 10 },
    }));
    expect(e.message).toBe('Llegaste al límite de tu plan: 10 paquetes activos (usados: 10).');
    expect(e.campos).toEqual({});
  });

  it('409 con función y sin details cae al texto del backend', () => {
    const e = normalizarError(errorHttp(409, { code: 'LIMITE_PLAN', message: 'Se alcanzó el límite' }));
    expect(e.message).toBe('Se alcanzó el límite');
  });

  it('formatea montos con soles en los mensajes', () => {
    const e = normalizarError(errorHttp(409, {
      code: 'ADELANTO_INSUFICIENTE',
      message: 'x',
      details: { adelantoMinimo: '300', pagado: '100.5' },
    }));
    expect(e.message.replace(/\s/g, ' ')).toBe('Para confirmar se necesita al menos S/ 300.00 pagado (van S/ 100.50).');
  });

  it('código desconocido: usa el mensaje del backend y, si no hay, el genérico por estado', () => {
    expect(normalizarError(errorHttp(409, { code: 'RARO', message: 'Mensaje propio' })).message).toBe('Mensaje propio');
    expect(normalizarError(errorHttp(500)).message).toBe('Error interno del servidor; intenta de nuevo');
    expect(normalizarError(errorHttp(404)).message).toContain('No encontramos');
  });

  it('sin respuesta es un error de red', () => {
    const e = normalizarError(new AxiosError('Network Error', 'ERR_NETWORK', { headers: {} }));
    expect(e.esRed).toBe(true);
    expect(e.status).toBe(0);
    expect(e.code).toBe('RED');
    expect(e.message).toContain('No se pudo conectar con el servidor');
  });

  it('timeout tiene su propio mensaje', () => {
    const e = normalizarError(new AxiosError('timeout', 'ECONNABORTED', { headers: {} }));
    expect(e.esRed).toBe(true);
    expect(e.message).toContain('tardó demasiado');
  });

  it('cancelación', () => {
    const controlador = new AbortController();
    controlador.abort();
    const e = normalizarError(new axios.CanceledError('cancelado'));
    expect(e.cancelado).toBe(true);
    expect(normalizarError(new AxiosError('x', 'ERR_CANCELED')).cancelado).toBe(true);
  });

  it('no normaliza dos veces', () => {
    const una = normalizarError(errorHttp(403, { code: 'FORBIDDEN', message: 'x' }));
    expect(normalizarError(una)).toBe(una);
  });
});
