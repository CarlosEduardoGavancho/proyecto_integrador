import { useCallback, useEffect, useRef, useState } from 'react';

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function enfocarPrimerError() {
  // Espera a que React pinte `aria-invalid` antes de buscar el campo.
  setTimeout(() => {
    const campo = document.querySelector('[aria-invalid="true"]');
    if (campo && typeof campo.focus === 'function') campo.focus();
  }, 0);
}

// useFormulario(inicial, validar?) → { valores, errores, setValor, setValores, setErrores, validarTodo,
//   aplicarErrorApi, reset, cambiados }
// Las claves de `valores` y `errores` son planas y pueden llevar puntos ('agencia.ruc', 'pasajeros.0.documento').
// `validar(valores)` devuelve un objeto { campo: mensaje } (vacío o null si todo está bien).
export function useFormulario(inicial = {}, validar) {
  const inicialRef = useRef(inicial);
  const validarRef = useRef(validar);
  const [valores, setValoresEstado] = useState(inicial);
  const [errores, setErrores] = useState({});
  const valoresRef = useRef(valores);

  useEffect(() => {
    validarRef.current = validar;
  });

  const setValor = useCallback((nombre, valor) => {
    valoresRef.current = { ...valoresRef.current, [nombre]: valor };
    setValoresEstado(valoresRef.current);
    setErrores((previo) => {
      if (previo[nombre] === undefined) return previo;
      const { [nombre]: _quitado, ...resto } = previo;
      return resto;
    });
  }, []);

  const setValores = useCallback((parcial) => {
    const nuevo = typeof parcial === 'function' ? parcial(valoresRef.current) : parcial;
    valoresRef.current = { ...valoresRef.current, ...nuevo };
    setValoresEstado(valoresRef.current);
  }, []);

  const validarTodo = useCallback(() => {
    const encontrados = validarRef.current ? validarRef.current(valoresRef.current) || {} : {};
    const limpios = Object.fromEntries(Object.entries(encontrados).filter(([, m]) => m));
    setErrores(limpios);
    if (Object.keys(limpios).length > 0) {
      enfocarPrimerError();
      return false;
    }
    return true;
  }, []);

  // Pinta un error de la API. Devuelve el mensaje general para un Alert, o null si todo quedó en campos.
  // mapaConflictos: { CODIGO: 'campo' } o { CODIGO: { campo, mensaje } }.
  const aplicarErrorApi = useCallback((err, mapaConflictos = {}) => {
    if (!err) return null;
    if (err.campos && Object.keys(err.campos).length > 0) {
      const { _general, ...porCampo } = err.campos;
      setErrores(porCampo);
      if (Object.keys(porCampo).length > 0) enfocarPrimerError();
      if (_general) return _general;
      // Un 422 sobre un campo que este formulario no tiene (p. ej. `activo`) no se vería en ningún sitio: va al Alert.
      const sinCampo = Object.keys(porCampo).filter((k) => !(k in valoresRef.current));
      return sinCampo.length > 0 ? sinCampo.map((k) => `${k}: ${porCampo[k]}`).join(' ') : null;
    }
    const conflicto = mapaConflictos[err.code];
    if (conflicto) {
      const campo = typeof conflicto === 'string' ? conflicto : conflicto.campo;
      const mensaje = typeof conflicto === 'string' ? err.message : conflicto.mensaje;
      setErrores((previo) => ({ ...previo, [campo]: mensaje }));
      enfocarPrimerError();
    }
    return err.message ?? null;
  }, []);

  const reset = useCallback((nuevo) => {
    if (nuevo !== undefined) inicialRef.current = nuevo;
    valoresRef.current = inicialRef.current;
    setValoresEstado(inicialRef.current);
    setErrores({});
  }, []);

  const cambiados = useCallback(() => {
    const salida = {};
    const actual = valoresRef.current;
    for (const k of Object.keys(actual)) {
      if (!igual(actual[k], inicialRef.current[k])) salida[k] = actual[k];
    }
    return salida;
  }, []);

  return { valores, errores, setValor, setValores, setErrores, validarTodo, aplicarErrorApi, reset, cambiados };
}
