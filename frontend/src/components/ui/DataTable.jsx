import { Spinner } from './Spinner.jsx';
import './DataTable.css';

const INTERACTIVOS = 'a, button, input, select, textarea, label, [role="button"]';

// columnas: [{ clave, titulo, render?(fila), alinear?: 'izq'|'der', ocultarEnMovil? }]
// En < 720 px cada fila se convierte en una tarjeta (el título de la columna va como etiqueta).
// La fila entera es clicable con el ratón, pero el acceso por teclado debe ser un enlace en la primera columna.
export function DataTable({ columnas, filas, claveFila, alClicFila, titulo, cargando = false }) {
  return (
    <div className="vg-tabla-envoltura" aria-busy={cargando || undefined}>
      <table className="vg-tabla">
        <caption className="vg-sr-only">{titulo}</caption>
        <thead>
          <tr>
            {columnas.map((c) => (
              <th
                key={c.clave}
                scope="col"
                className={[c.alinear === 'der' ? 'vg-tabla__der' : '', c.ocultarEnMovil ? 'vg-tabla__movil-oculto' : ''].join(' ').trim() || undefined}
              >
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila) => (
            <tr
              key={claveFila(fila)}
              className={alClicFila ? 'vg-tabla__fila--clicable' : undefined}
              onClick={alClicFila ? (e) => {
                if (e.target.closest(INTERACTIVOS)) return;
                alClicFila(fila);
              } : undefined}
            >
              {columnas.map((c) => (
                <td
                  key={c.clave}
                  data-etiqueta={c.titulo}
                  className={[c.alinear === 'der' ? 'vg-tabla__der' : '', c.ocultarEnMovil ? 'vg-tabla__movil-oculto' : ''].join(' ').trim() || undefined}
                >
                  {c.render ? c.render(fila) : fila[c.clave]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {cargando && (
        <div className="vg-tabla__velo">
          <Spinner etiqueta="Actualizando datos" />
        </div>
      )}
    </div>
  );
}
