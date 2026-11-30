import { Link } from 'react-router-dom';
import './PageHeader.css';

// h1 único de la página. migas: [{ texto, a }] (el último puede ir sin `a`). acciones: nodo (botones).
export function PageHeader({ titulo, descripcion, acciones, migas }) {
  return (
    <header className="vg-cabecera">
      {migas && migas.length > 0 && (
        <nav aria-label="Ruta de navegación" className="vg-migas">
          <ol className="vg-migas__lista">
            {migas.map((m, i) => (
              <li key={`${m.texto}-${i}`} className="vg-migas__item">
                {m.a ? <Link to={m.a}>{m.texto}</Link> : <span aria-current="page">{m.texto}</span>}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="vg-cabecera__fila">
        <div className="vg-cabecera__texto">
          <h1 className="vg-cabecera__titulo">{titulo}</h1>
          {descripcion && <p className="vg-cabecera__descripcion">{descripcion}</p>}
        </div>
        {acciones && <div className="vg-cabecera__acciones">{acciones}</div>}
      </div>
    </header>
  );
}
