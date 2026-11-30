import { Field } from './Field.jsx';

// Input de texto sobre Field. alCambiar(nombre, valor). `sufijo` es un nodo dentro del control (p. ej. «Mostrar»).
export function Input({
  etiqueta, nombre, valor, alCambiar, error, ayuda, requerido, type = 'text', sufijo, className, ...resto
}) {
  return (
    <Field etiqueta={etiqueta} nombre={nombre} error={error} ayuda={ayuda} requerido={requerido} className={className}>
      {(p) => {
        const control = (
          <input
            className="vg-control"
            {...p}
            type={type}
            value={valor ?? ''}
            onChange={(e) => alCambiar?.(nombre, e.target.value)}
            {...resto}
          />
        );
        if (!sufijo) return control;
        return (
          <div className="vg-control-envoltura">
            {control}
            <span className="vg-control-envoltura__sufijo">{sufijo}</span>
          </div>
        );
      }}
    </Field>
  );
}
