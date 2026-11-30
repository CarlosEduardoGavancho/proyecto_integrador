/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Icono } from '../components/ui/Icono.jsx';
import '../components/ui/Toast.css';

const MAX_TOASTS = 3;

const ToastContext = createContext({
  notificar: () => {},
  exito: () => {},
  error: () => {},
  info: () => {},
});

function Toast({ toast, alCerrar }) {
  const { id, tipo, mensaje, duracion } = toast;
  useEffect(() => {
    if (!duracion) return undefined;
    const t = setTimeout(() => alCerrar(id), duracion);
    return () => clearTimeout(t);
  }, [id, duracion, alCerrar]);

  return (
    <div className={`vg-toast vg-toast--${tipo}`}>
      <span className="vg-toast__punto" aria-hidden="true" />
      <p className="vg-toast__mensaje">{mensaje}</p>
      <button type="button" className="vg-toast__cerrar" onClick={() => alCerrar(id)} aria-label="Cerrar aviso">
        <Icono nombre="cerrar" tamano={16} />
      </button>
    </div>
  );
}

// notificar({ tipo: 'exito' | 'error' | 'info' | 'aviso', mensaje, duracion = 5000 })
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const contador = useRef(0);

  const cerrar = useCallback((id) => {
    setToasts((previos) => previos.filter((t) => t.id !== id));
  }, []);

  const notificar = useCallback(({ tipo = 'info', mensaje, duracion = 5000 }) => {
    if (!mensaje) return;
    contador.current += 1;
    const toast = { id: contador.current, tipo, mensaje, duracion };
    setToasts((previos) => [...previos, toast].slice(-MAX_TOASTS));
  }, []);

  const valor = useMemo(() => ({
    notificar,
    exito: (mensaje, duracion) => notificar({ tipo: 'exito', mensaje, duracion }),
    error: (mensaje, duracion) => notificar({ tipo: 'error', mensaje, duracion: duracion ?? 8000 }),
    info: (mensaje, duracion) => notificar({ tipo: 'info', mensaje, duracion }),
  }), [notificar]);

  const errores = toasts.filter((t) => t.tipo === 'error');
  const otros = toasts.filter((t) => t.tipo !== 'error');

  return (
    <ToastContext.Provider value={valor}>
      {children}
      <div className="vg-toasts">
        <div aria-live="polite" role="status" className="vg-toasts__grupo">
          {otros.map((t) => <Toast key={t.id} toast={t} alCerrar={cerrar} />)}
        </div>
        <div aria-live="assertive" role="alert" className="vg-toasts__grupo">
          {errores.map((t) => <Toast key={t.id} toast={t} alCerrar={cerrar} />)}
        </div>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
