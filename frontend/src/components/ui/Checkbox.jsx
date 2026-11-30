import { useId } from 'react';
import './Checkbox.css';

// alCambiar(nombre, marcado)
export function Checkbox({ etiqueta, nombre, marcado = false, alCambiar, ayuda, disabled, ...resto }) {
  const id = `vg-c-${useId().replace(/:/g, '')}`;
  const idAyuda = ayuda ? `${id}-ayuda` : undefined;
  return (
    <div className="vg-check">
      <input
        id={id}
        name={nombre}
        type="checkbox"
        className="vg-check__caja"
        checked={Boolean(marcado)}
        disabled={disabled}
        aria-describedby={idAyuda}
        onChange={(e) => alCambiar?.(nombre, e.target.checked)}
        {...resto}
      />
      <label htmlFor={id} className="vg-check__etiqueta">{etiqueta}</label>
      {ayuda && <p id={idAyuda} className="vg-check__ayuda">{ayuda}</p>}
    </div>
  );
}
