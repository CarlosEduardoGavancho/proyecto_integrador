import { formatearNumero } from '../../utils/formato.js';
import { Button } from './Button.jsx';
import './Pagination.css';

// meta: { page, limit, total, totalPages }. Con una sola página solo se muestra el total.
export function Pagination({ meta, alCambiarPagina, alCambiarLimite, limites = [10, 20, 50] }) {
  if (!meta || meta.total === 0) return null;
  const { page, limit, total, totalPages } = meta;
  const textoTotal = `${formatearNumero(total)} ${total === 1 ? 'resultado' : 'resultados'}`;

  if (totalPages <= 1) {
    return <p className="vg-paginacion vg-paginacion--solo-total">{textoTotal}</p>;
  }

  return (
    <nav className="vg-paginacion" aria-label="Paginación">
      <p className="vg-paginacion__total">{textoTotal}</p>
      <div className="vg-paginacion__controles">
        {alCambiarLimite && (
          <label className="vg-paginacion__limite">
            <span>Por página</span>
            <select
              className="vg-control"
              value={limit}
              onChange={(e) => alCambiarLimite(Number(e.target.value))}
            >
              {limites.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        <Button variante="secundario" tamano="sm" disabled={page <= 1} onClick={() => alCambiarPagina(page - 1)}>
          Anterior
        </Button>
        <span className="vg-paginacion__pagina" aria-current="page">Página {page} de {totalPages}</span>
        <Button variante="secundario" tamano="sm" disabled={page >= totalPages} onClick={() => alCambiarPagina(page + 1)}>
          Siguiente
        </Button>
      </div>
    </nav>
  );
}
