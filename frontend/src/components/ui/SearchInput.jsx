import { useEffect, useId, useState } from 'react';
import { useDebounce } from '../../hooks/useDebounce.js';
import { Icono } from './Icono.jsx';
import './SearchInput.css';

// `valor` viene de fuera (p. ej. la URL); `alCambiar(valor)` se llama ya con debounce. Borrar con la X es inmediato.
export function SearchInput({ valor = '', alCambiar, etiqueta = 'Buscar', placeholder, retardo = 300, className = '' }) {
  const id = `vg-b-${useId().replace(/:/g, '')}`;
  const [local, setLocal] = useState(valor);
  const retrasado = useDebounce(local, retardo);

  // Si el valor externo cambia (p. ej. «Limpiar filtros»), el campo lo refleja.
  useEffect(() => {
    setLocal(valor);
  }, [valor]);

  useEffect(() => {
    if (retrasado === local && retrasado !== valor) alCambiar(retrasado);
    // Solo reacciona al texto ya retrasado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retrasado]);

  return (
    <div className={`vg-busqueda ${className}`.trim()}>
      <label className="vg-busqueda__etiqueta" htmlFor={id}>{etiqueta}</label>
      <div className="vg-busqueda__caja">
        <Icono nombre="buscar" className="vg-busqueda__lupa" tamano={16} />
        <input
          id={id}
          type="search"
          className="vg-control vg-busqueda__campo"
          value={local}
          placeholder={placeholder}
          onChange={(e) => setLocal(e.target.value)}
          autoComplete="off"
        />
        {local && (
          <button
            type="button"
            className="vg-busqueda__limpiar"
            aria-label="Borrar búsqueda"
            onClick={() => {
              setLocal('');
              alCambiar('');
            }}
          >
            <Icono nombre="cerrar" tamano={14} />
          </button>
        )}
      </div>
    </div>
  );
}
