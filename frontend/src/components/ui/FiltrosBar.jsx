import { Button } from './Button.jsx';
import './FiltrosBar.css';

// Fila de filtros con wrap (columna en móvil). Muestra «Limpiar filtros» solo si `hayFiltros`.
export function FiltrosBar({ children, alLimpiar, hayFiltros = false }) {
  return (
    <div className="vg-filtros" role="group" aria-label="Filtros">
      {children}
      {hayFiltros && alLimpiar && (
        <Button variante="fantasma" tamano="sm" onClick={alLimpiar} className="vg-filtros__limpiar">
          Limpiar filtros
        </Button>
      )}
    </div>
  );
}
