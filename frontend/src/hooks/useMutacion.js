import { useCallback, useEffect, useRef, useState } from 'react';
import { normalizarError } from '../api/errores.js';

// useMutacion(fn) → { ejecutar(...args), enviando, error, limpiarError }
// `ejecutar` devuelve el resultado de `fn`; si falla, guarda el error normalizado en `error` y lo RELANZA
// (los llamadores hacen try/catch). Si ya hay un envío en curso devuelve `undefined` sin llamar a `fn`.
export function useMutacion(fn) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState(null);
  const fnRef = useRef(fn);
  const ocupadoRef = useRef(false);
  const montadoRef = useRef(false);

  useEffect(() => {
    fnRef.current = fn;
  });
  useEffect(() => {
    montadoRef.current = true;
    return () => {
      montadoRef.current = false;
    };
  }, []);

  const ejecutar = useCallback(async (...args) => {
    if (ocupadoRef.current) return undefined;
    ocupadoRef.current = true;
    setEnviando(true);
    setError(null);
    try {
      return await fnRef.current(...args);
    } catch (e) {
      const normalizado = normalizarError(e);
      if (montadoRef.current) setError(normalizado);
      throw normalizado;
    } finally {
      ocupadoRef.current = false;
      if (montadoRef.current) setEnviando(false);
    }
  }, []);

  const limpiarError = useCallback(() => setError(null), []);

  return { ejecutar, enviando, error, limpiarError };
}
