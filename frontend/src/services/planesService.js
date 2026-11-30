import api from '../api/cliente.js';
import { limpiarParams } from '../utils/query.js';

export async function listarPlanes(params, { signal } = {}) {
  const { data } = await api.get('/planes', { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

// Plan & { agenciasConSuscripcionActiva }
export async function obtenerPlan(id, { signal } = {}) {
  const { data } = await api.get(`/planes/${id}`, { signal });
  return data.data;
}

// Crear exige los tres límites (number o null): maxUsuarios, maxReservasMes, maxPaquetes.
export async function crearPlan(datos) {
  const { data } = await api.post('/planes', datos);
  return data.data;
}

export async function actualizarPlan(id, datos) {
  const { data } = await api.put(`/planes/${id}`, datos);
  return data.data;
}

export async function eliminarPlan(id) {
  await api.delete(`/planes/${id}`);
}
