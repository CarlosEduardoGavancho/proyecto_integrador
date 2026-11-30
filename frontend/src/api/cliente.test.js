import { AxiosError } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api from './cliente.js';
import { borrarSesion, guardarSesion } from './sesion.js';
import { EVENTOS } from './eventos.js';

const adapterOriginal = api.defaults.adapter;

function responderOk(data = { data: {} }) {
  const llamadas = [];
  api.defaults.adapter = async (config) => {
    llamadas.push(config);
    return { data, status: 200, statusText: 'OK', headers: {}, config };
  };
  return llamadas;
}

function responderError(status, error) {
  api.defaults.adapter = async (config) => {
    const respuesta = { status, data: { error }, headers: {}, config, statusText: '' };
    throw new AxiosError('fallo', 'ERR_BAD_REQUEST', config, {}, respuesta);
  };
}

function espiar(nombre) {
  const manejador = vi.fn();
  window.addEventListener(nombre, manejador);
  return { manejador, quitar: () => window.removeEventListener(nombre, manejador) };
}

describe('api/cliente', () => {
  let espias = [];
  beforeEach(() => {
    borrarSesion();
    window.sessionStorage.clear();
    espias = [];
  });
  afterEach(() => {
    api.defaults.adapter = adapterOriginal;
    espias.forEach((e) => e.quitar());
  });

  it('añade Authorization: Bearer cuando hay token', async () => {
    guardarSesion({ token: 'tok123', expiraEn: new Date(Date.now() + 3600_000).toISOString() });
    const llamadas = responderOk();
    await api.get('/clientes');
    expect(llamadas[0].headers.Authorization).toBe('Bearer tok123');
  });

  it('no añade Authorization sin token', async () => {
    const llamadas = responderOk();
    await api.get('/clientes');
    expect(llamadas[0].headers.Authorization).toBeUndefined();
  });

  it('401 con token borra la sesión y emite vg:sesion-expirada', async () => {
    guardarSesion({ token: 'tok', expiraEn: new Date(Date.now() + 3600_000).toISOString() });
    const espia = espiar(EVENTOS.SESION_EXPIRADA);
    espias.push(espia);
    responderError(401, { code: 'UNAUTHENTICATED', message: 'x' });
    await expect(api.get('/clientes')).rejects.toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
    expect(espia.manejador).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem('vg.token')).toBeNull();
  });

  it('401 en /auth/login no emite el evento', async () => {
    guardarSesion({ token: 'tok', expiraEn: new Date(Date.now() + 3600_000).toISOString() });
    const espia = espiar(EVENTOS.SESION_EXPIRADA);
    espias.push(espia);
    responderError(401, { code: 'CREDENCIALES_INVALIDAS', message: 'x' });
    await expect(api.post('/auth/login', {})).rejects.toMatchObject({ code: 'CREDENCIALES_INVALIDAS' });
    expect(espia.manejador).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem('vg.token')).toBe('tok');
  });

  it('401 sin token (login fallido) no emite el evento', async () => {
    const espia = espiar(EVENTOS.SESION_EXPIRADA);
    espias.push(espia);
    responderError(401, { code: 'UNAUTHENTICATED', message: 'x' });
    await expect(api.get('/auth/me')).rejects.toBeTruthy();
    expect(espia.manejador).not.toHaveBeenCalled();
  });

  it.each(['SUSCRIPCION_NO_VIGENTE', 'AGENCIA_INACTIVA'])('403 %s emite vg:solo-lectura', async (code) => {
    const espia = espiar(EVENTOS.SOLO_LECTURA);
    espias.push(espia);
    responderError(403, { code, message: 'x' });
    await expect(api.post('/clientes', {})).rejects.toMatchObject({ status: 403, code });
    expect(espia.manejador).toHaveBeenCalledTimes(1);
  });

  it('403 por rol no emite vg:solo-lectura', async () => {
    const espia = espiar(EVENTOS.SOLO_LECTURA);
    espias.push(espia);
    responderError(403, { code: 'FORBIDDEN', message: 'x' });
    await expect(api.get('/usuarios')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(espia.manejador).not.toHaveBeenCalled();
  });
});
