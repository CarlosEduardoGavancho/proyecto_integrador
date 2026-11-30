import api from '../api/cliente.js';
import { limpiarParams } from '../utils/query.js';

export async function listarSalidas(params, { signal } = {}) {
  const { data } = await api.get('/salidas', { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

// GET /paquetes/:id/salidas (la query no admite paqueteId)
export async function listarSalidasDePaquete(paqueteId, params, { signal } = {}) {
  const { data } = await api.get(`/paquetes/${paqueteId}/salidas`, { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

export async function obtenerSalida(id, { signal } = {}) {
  const { data } = await api.get(`/salidas/${id}`, { signal });
  return data.data;
}

// POST /paquetes/:id/salidas
export async function crearSalida(paqueteId, datos) {
  const { data } = await api.post(`/paquetes/${paqueteId}/salidas`, datos);
  return data.data;
}

export async function actualizarSalida(id, datos) {
  const { data } = await api.put(`/salidas/${id}`, datos);
  return data.data;
}

export async function eliminarSalida(id) {
  await api.delete(`/salidas/${id}`);
}
