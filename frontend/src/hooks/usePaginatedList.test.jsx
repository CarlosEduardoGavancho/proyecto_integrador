import { act, renderHook, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { usePaginatedList } from './usePaginatedList.js';

const envoltura = (entrada) => ({ children }) => <MemoryRouter initialEntries={[entrada]}>{children}</MemoryRouter>;

describe('usePaginatedList', () => {
  it('lee filtros y página de la URL y llama al servicio con parámetros limpios', async () => {
    const servicio = vi.fn().mockResolvedValue({ items: [{ id: 1 }], meta: { page: 2, limit: 10, total: 11, totalPages: 2 } });
    const { result } = renderHook(
      () => usePaginatedList(servicio, { filtrosPorDefecto: { q: '', activo: '' } }),
      { wrapper: envoltura('/clientes?q=ana&page=2') },
    );
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(servicio).toHaveBeenCalledWith({ q: 'ana', page: '2', limit: '10' }, expect.objectContaining({ signal: expect.anything() }));
    expect(result.current.pagina).toBe(2);
    expect(result.current.hayFiltros).toBe(true);
  });

  it('cambiar un filtro vuelve a la página 1 y limpiarFiltros quita todo', async () => {
    const servicio = vi.fn().mockResolvedValue({ items: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } });
    const { result } = renderHook(
      () => usePaginatedList(servicio, { filtrosPorDefecto: { q: '' } }),
      { wrapper: envoltura('/x?page=3') },
    );
    await waitFor(() => expect(servicio).toHaveBeenCalled());
    act(() => result.current.setFiltro('q', 'luz'));
    await waitFor(() => expect(servicio).toHaveBeenLastCalledWith({ q: 'luz', page: '1', limit: '10' }, expect.anything()));
    expect(result.current.pagina).toBe(1);
    act(() => result.current.limpiarFiltros());
    await waitFor(() => expect(servicio).toHaveBeenLastCalledWith({ page: '1', limit: '10' }, expect.anything()));
    expect(result.current.hayFiltros).toBe(false);
  });

  it('retrocede si la página quedó vacía', async () => {
    const servicio = vi.fn()
      .mockResolvedValueOnce({ items: [], meta: { page: 3, limit: 10, total: 20, totalPages: 2 } })
      .mockResolvedValue({ items: [{ id: 1 }], meta: { page: 2, limit: 10, total: 20, totalPages: 2 } });
    const { result } = renderHook(
      () => usePaginatedList(servicio, { filtrosPorDefecto: {} }),
      { wrapper: envoltura('/x?page=3') },
    );
    await waitFor(() => expect(result.current.pagina).toBe(2));
    await waitFor(() => expect(result.current.items).toHaveLength(1));
  });

  it('expone el error normalizado', async () => {
    const servicio = vi.fn().mockRejectedValue({ status: 500, message: 'Falló' });
    const { result } = renderHook(
      () => usePaginatedList(servicio, { filtrosPorDefecto: {} }),
      { wrapper: envoltura('/x') },
    );
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.loading).toBe(false);
  });
});
