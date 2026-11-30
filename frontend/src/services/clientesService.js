import api from '../api/cliente.js';
import { limpiarParams } from '../utils/query.js';

export async function listarClientes(params, { signal } = {}) {
  const { data } = await api.get('/clientes', { params: limpiarParams(params), signal });
  return { items: data.data, meta: data.meta };
}

export async function obtenerCliente(id, { signal } = {}) {
  const { data } = await api.get(`/clientes/${id}`, { signal });
  return data.data;
}

export async function crearCliente(datos) {
  const { data } = await api.post('/clientes', datos);
  return data.data;
}

export async function actualizarCliente(id, datos) {
  const { data } = await api.put(`/clientes/${id}`, datos);
  return data.data;
}

export async function eliminarCliente(id) {
  await api.delete(`/clientes/${id}`);
}
