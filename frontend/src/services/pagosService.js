import api from '../api/cliente.js';

// GET /reservas/:id/pagos → { pagos, total, pagado, saldo }
export async function listarPagos(reservaId, { signal } = {}) {
  const { data } = await api.get(`/reservas/${reservaId}/pagos`, { signal });
  return data.data;
}

// POST /reservas/:id/pagos → { pago, total, pagado, saldo, estadoReserva }
// Cuerpo: { monto: string, metodo, referencia?, fechaPago? ('YYYY-MM-DD') }
export async function registrarPago(reservaId, datos) {
  const { data } = await api.post(`/reservas/${reservaId}/pagos`, datos);
  return data.data;
}
