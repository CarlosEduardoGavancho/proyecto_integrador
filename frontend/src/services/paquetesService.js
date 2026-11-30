import api from '../api/cliente.js';
import { limpiarParams } from '../utils/query.js';

export async function listarPaquetes(params, { signal } = {}) {
  const { data } = await api.get('/paquetes', { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

export async function obtenerPaquete(id, { signal } = {}) {
  const { data } = await api.get(`/paquetes/${id}`, { signal });
  return data.data;
}

export async function crearPaquete(datos) {
  const { data } = await api.post('/paquetes', datos);
  return data.data;
}

export async function actualizarPaquete(id, datos) {
  const { data } = await api.put(`/paquetes/${id}`, datos);
  return data.data;
}

export async function eliminarPaquete(id) {
  await api.delete(`/paquetes/${id}`);
}
