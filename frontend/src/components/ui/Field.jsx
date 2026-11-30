import { useId } from 'react';
import './Field.css';

// Envuelve un control con etiqueta, ayuda y error, y cablea ids y ARIA.
// `children` puede ser un nodo o una función que recibe las props del control: { id, name, aria-invalid, aria-describedby, aria-required }.
export function Field({ etiqueta, nombre, error, ayuda, requerido = false, children, className = '' }) {
  const base = `vg-f-${useId().replace(/:/g, '')}`;
  const idAyuda = ayuda ? `${base}-ayuda` : undefined;
  const idError = error ? `${base}-error` : undefined;
  const describedby = [idAyuda, idError].filter(Boolean).join(' ') || undefined;

  const propsControl = {
    id: base,
    name: nombre,
    'aria-invalid': error ? 'true' : undefined,
    'aria-describedby': describedby,
    'aria-required': requerido ? 'true' : undefined,
  };

  return (
    <div className={`vg-field ${error ? 'vg-field--error' : ''} ${className}`.trim()}>
      <label className="vg-field__etiqueta" htmlFor={base}>
        {etiqueta}
        {requerido && (
          <>
            <span className="vg-field__asterisco" aria-hidden="true"> *</span>
            <span className="vg-sr-only"> (obligatorio)</span>
          </>
        )}
      </label>
      {typeof children === 'function' ? children(propsControl) : children}
      {ayuda && <p id={idAyuda} className="vg-field__ayuda">{ayuda}</p>}
      {error && <p id={idError} className="vg-field__error">{error}</p>}
    </div>
  );
}
