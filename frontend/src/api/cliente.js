// Instancia única de Axios: añade el token y traduce errores a la forma normalizada.
import axios from 'axios';
import { leerToken, borrarSesion } from './sesion.js';
import { normalizarError } from './errores.js';
import { EVENTOS, emitir } from './eventos.js';

export const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15000,
  headers: { 'Content-Type': 'application/json' },
});

const CODIGOS_SOLO_LECTURA = ['SUSCRIPCION_NO_VIGENTE', 'AGENCIA_INACTIVA'];

api.interceptors.request.use((config) => {
  const token = leerToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (respuesta) => respuesta,
  (error) => {
    const normalizado = normalizarError(error);
    const config = (error && error.config) || {};
    const llevabaToken = Boolean(config.headers && (config.headers.Authorization || (typeof config.headers.get === 'function' && config.headers.get('Authorization'))));
    const url = String(config.url ?? '');

    if (normalizado.status === 401 && llevabaToken && !url.endsWith('/auth/login')) {
      borrarSesion();
      emitir(EVENTOS.SESION_EXPIRADA, { motivo: 'expirada' });
    }
    if (normalizado.status === 403 && CODIGOS_SOLO_LECTURA.includes(normalizado.code)) {
      emitir(EVENTOS.SOLO_LECTURA);
    }
    return Promise.reject(normalizado);
  },
);

export default api;
