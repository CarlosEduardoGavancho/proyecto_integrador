import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Icono } from './Icono.jsx';
import './Modal.css';

const FOCALIZABLES = 'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';
const CAMPOS = 'input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled)';

// Diálogo modal en un portal. Foco inicial: elemento con `data-autofocus`, si no el primer campo, si no el primer
// control. Tab queda atrapado, Esc y clic en el fondo cierran salvo con `bloquearCierre`; devuelve el foco al disparador.
export function Modal({ abierto, titulo, alCerrar, children, pie, ancho = 'md', bloquearCierre = false }) {
  const idTitulo = `vg-m-${useId().replace(/:/g, '')}`;
  const dialogoRef = useRef(null);
  const cuerpoRef = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const previo = document.activeElement;
    const dialogo = dialogoRef.current;
    const inicial = dialogo.querySelector('[data-autofocus]')
      || (cuerpoRef.current && cuerpoRef.current.querySelector(CAMPOS))
      || dialogo.querySelector(FOCALIZABLES)
      || dialogo;
    inicial.focus();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      if (previo && typeof previo.focus === 'function' && document.contains(previo)) previo.focus();
    };
  }, [abierto]);

  if (!abierto) return null;

  const cerrar = () => {
    if (!bloquearCierre && alCerrar) alCerrar();
  };

  const alTeclear = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      cerrar();
      return;
    }
    if (e.key !== 'Tab') return;
    const lista = Array.from(dialogoRef.current.querySelectorAll(FOCALIZABLES)).filter((el) => el.offsetParent !== null || el === document.activeElement);
    if (lista.length === 0) {
      e.preventDefault();
      return;
    }
    const primero = lista[0];
    const ultimo = lista[lista.length - 1];
    if (e.shiftKey && (document.activeElement === primero || document.activeElement === dialogoRef.current)) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primero.focus();
    }
  };

  return createPortal(
    <div
      className="vg-modal-fondo"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) cerrar();
      }}
    >
      <div
        ref={dialogoRef}
        className={`vg-modal vg-modal--${ancho}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        tabIndex={-1}
        onKeyDown={alTeclear}
      >
        <header className="vg-modal__cabecera">
          <h2 id={idTitulo} className="vg-modal__titulo">{titulo}</h2>
          <button
            type="button"
            className="vg-modal__cerrar"
            onClick={cerrar}
            disabled={bloquearCierre}
            aria-label="Cerrar"
          >
            <Icono nombre="cerrar" />
          </button>
        </header>
        <div ref={cuerpoRef} className="vg-modal__cuerpo">{children}</div>
        {pie ? <footer className="vg-modal__pie">{pie}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}
