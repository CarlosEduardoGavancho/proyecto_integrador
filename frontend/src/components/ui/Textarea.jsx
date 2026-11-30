import { Field } from './Field.jsx';

// `contador` muestra «n/maxLength» bajo el control.
export function Textarea({
  etiqueta, nombre, valor, alCambiar, error, ayuda, requerido, maxLength, contador = false, className, ...resto
}) {
  return (
    <Field etiqueta={etiqueta} nombre={nombre} error={error} ayuda={ayuda} requerido={requerido} className={className}>
      {(p) => (
        <>
          <textarea
            className="vg-control"
            {...p}
            value={valor ?? ''}
            maxLength={maxLength}
            onChange={(e) => alCambiar?.(nombre, e.target.value)}
            {...resto}
          />
          {contador && maxLength ? (
            <span className="vg-field__contador" aria-hidden="true">{(valor ?? '').length}/{maxLength}</span>
          ) : null}
        </>
      )}
    </Field>
  );
}
