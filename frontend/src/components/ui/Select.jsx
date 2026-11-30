import { Field } from './Field.jsx';

// opciones: [{ valor, texto }]. `vacio` es el texto de la opción vacía; con `vacio={null}` no se muestra.
export function Select({
  etiqueta, nombre, valor, alCambiar, error, ayuda, requerido, opciones = [], vacio = 'Selecciona…', className, ...resto
}) {
  return (
    <Field etiqueta={etiqueta} nombre={nombre} error={error} ayuda={ayuda} requerido={requerido} className={className}>
      {(p) => (
        <select
          className="vg-control"
          {...p}
          value={valor ?? ''}
          onChange={(e) => alCambiar?.(nombre, e.target.value)}
          {...resto}
        >
          {vacio !== null && vacio !== false && <option value="">{vacio}</option>}
          {opciones.map((o) => (
            <option key={String(o.valor)} value={o.valor}>{o.texto}</option>
          ))}
        </select>
      )}
    </Field>
  );
}
