import api from '../api/cliente.js';
import { limpiarParams } from '../utils/query.js';

// Agencia & { usuariosActivos } por fila
export async function listarAgencias(params, { signal } = {}) {
  const { data } = await api.get('/agencias', { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

// Agencia & { suscripciones, consumo }
export async function obtenerAgencia(id, { signal } = {}) {
  const { data } = await api.get(`/agencias/${id}`, { signal });
  return data.data;
}

// Cuerpo: { agencia: {nombre, ruc, email, telefono?}, admin: {nombre, email, password}, suscripcion: {planId, dias?} }
// Devuelve { agencia, admin, suscripcion } (sin token).
export async function crearAgencia(datos) {
  const { data } = await api.post('/agencias', datos);
  return data.data;
}

// Parcial: nombre, email, telefono, activa
export async function actualizarAgencia(id, datos) {
  const { data } = await api.put(`/agencias/${id}`, datos);
  return data.data;
}
