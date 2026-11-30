import { useCallback, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { limpiarParams } from '../utils/query.js';
import { useFetch } from './useFetch.js';

const entero = (texto, defecto) => {
  const n = Number.parseInt(texto, 10);
  return Number.isFinite(n) && n >= 1 ? n : defecto;
};

// usePaginatedList(servicio, { filtrosPorDefecto, limite, extraParams })
// `filtrosPorDefecto` DEBE listar todos los filtros de la pantalla (p. ej. { q: '', activo: '' }): esas claves
// son las que se leen y escriben en la URL. `extraParams` no va a la URL (p. ej. { paqueteId } fijo).
export function usePaginatedList(servicio, { filtrosPorDefecto = {}, limite = 10, extraParams = {} } = {}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const claves = Object.keys(filtrosPorDefecto);

  const filtros = {};
  for (const k of claves) filtros[k] = searchParams.get(k) ?? String(filtrosPorDefecto[k] ?? '');
  const pagina = entero(searchParams.get('page'), 1);
  // El backend acepta limit 1–100: un valor mayor escrito a mano en la URL daría 422.
  const limiteActual = Math.min(100, entero(searchParams.get('limit'), limite));

  const params = limpiarParams({ ...extraParams, ...filtros, page: pagina, limit: limiteActual });
  const clave = JSON.stringify(params);

  const { data, loading, error, recargar } = useFetch(
    (signal) => servicio(params, { signal }),
    [clave],
  );

  const items = data ? data.items : [];
  const meta = data ? data.meta : null;

  const escribir = useCallback((cambios, { reiniciarPagina = true } = {}) => {
    setSearchParams((previo) => {
      const siguiente = new URLSearchParams(previo);
      for (const [k, v] of Object.entries(cambios)) {
        const vacio = v === undefined || v === null || v === '';
        if (vacio || String(v) === String(filtrosPorDefecto[k] ?? '')) siguiente.delete(k);
        else siguiente.set(k, String(v));
      }
      if (reiniciarPagina) siguiente.delete('page');
      return siguiente;
    }, { replace: true });
    // filtrosPorDefecto se asume estable en contenido
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSearchParams, JSON.stringify(filtrosPorDefecto)]);

  const setFiltro = useCallback((nombre, valor) => escribir({ [nombre]: valor }), [escribir]);
  const setFiltros = useCallback((obj) => escribir(obj), [escribir]);
  const setPagina = useCallback((n) => {
    setSearchParams((previo) => {
      const siguiente = new URLSearchParams(previo);
      if (n <= 1) siguiente.delete('page');
      else siguiente.set('page', String(n));
      return siguiente;
    }, { replace: true });
  }, [setSearchParams]);
  const setLimite = useCallback((n) => {
    setSearchParams((previo) => {
      const siguiente = new URLSearchParams(previo);
      if (Number(n) === limite) siguiente.delete('limit');
      else siguiente.set('limit', String(n));
      siguiente.delete('page');
      return siguiente;
    }, { replace: true });
  }, [setSearchParams, limite]);
  const limpiarFiltros = useCallback(() => {
    setSearchParams((previo) => {
      const siguiente = new URLSearchParams(previo);
      for (const k of Object.keys(filtrosPorDefecto)) siguiente.delete(k);
      siguiente.delete('page');
      return siguiente;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSearchParams, JSON.stringify(filtrosPorDefecto)]);

  const hayFiltros = useMemo(
    () => claves.some((k) => String(filtros[k] ?? '') !== String(filtrosPorDefecto[k] ?? '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clave],
  );

  // Si la página actual quedó fuera de rango (p. ej. se eliminó el último ítem), retrocede.
  useEffect(() => {
    // Solo actúa con datos de la página actual (meta.page lo devuelve el backend), no con los de la anterior.
    if (!meta || loading || meta.page !== pagina || pagina <= 1 || items.length > 0) return;
    setPagina(meta.totalPages > 0 ? Math.min(meta.totalPages, pagina - 1) : 1);
  }, [meta, loading, pagina, items.length, setPagina]);

  return {
    items,
    meta,
    loading,
    primeraCarga: loading && data === null,
    error,
    filtros,
    setFiltro,
    setFiltros,
    limpiarFiltros,
    pagina,
    setPagina,
    limite: limiteActual,
    setLimite,
    recargar,
    hayFiltros,
  };
}
