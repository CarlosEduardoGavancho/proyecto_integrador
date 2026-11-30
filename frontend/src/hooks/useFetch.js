import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizarError } from '../api/errores.js';

// useFetch(fn, deps, { inmediato }) → { data, loading, error, recargar, setData }
// `fn` recibe el `signal` de un AbortController. Cada ejecución aborta la anterior y descarta respuestas viejas.
export function useFetch(fn, deps = [], { inmediato = true } = {}) {
  const [estado, setEstado] = useState({ data: null, loading: inmediato, error: null });
  const fnRef = useRef(fn);
  const controlRef = useRef(null);
  const contadorRef = useRef(0);
  const montadoRef = useRef(false);

  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
      if (controlRef.current) controlRef.current.abort();
    };
  }, []);

  const ejecutar = useCallback(async () => {
    if (controlRef.current) controlRef.current.abort();
    const control = new AbortController();
    controlRef.current = control;
    contadorRef.current += 1;
    const turno = contadorRef.current;
    setEstado((previo) => ({ ...previo, loading: true, error: null }));
    try {
      const resultado = await fnRef.current(control.signal);
      if (montadoRef.current && turno === contadorRef.current) {
        setEstado({ data: resultado, loading: false, error: null });
      }
      return resultado;
    } catch (e) {
      const error = normalizarError(e);
      if (error.cancelado) return undefined;
      if (montadoRef.current && turno === contadorRef.current) {
        setEstado((previo) => ({ ...previo, loading: false, error }));
      }
      return undefined;
    }
  }, []);

  useEffect(() => {
    if (inmediato) ejecutar();
    return () => {
      if (controlRef.current) controlRef.current.abort();
    };
    // Las dependencias las define quien llama.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inmediato, ejecutar, ...deps]);

  const setData = useCallback((valor) => {
    setEstado((previo) => ({
      ...previo,
      data: typeof valor === 'function' ? valor(previo.data) : valor,
    }));
  }, []);

  return { data: estado.data, loading: estado.loading, error: estado.error, recargar: ejecutar, setData };
}
