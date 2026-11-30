import './Skeleton.css';

// Marcador de posición mientras llegan los datos. Decorativo (aria-hidden); el aviso lo da el contenedor.
export function Skeleton({ filas = 5, columnas = 4, variante = 'tabla' }) {
  if (variante === 'tarjetas') {
    return (
      <div className="vg-skeleton vg-skeleton--tarjetas" aria-hidden="true">
        {Array.from({ length: filas }, (_, i) => (
          <div key={i} className="vg-skeleton__tarjeta">
            <span className="vg-skeleton__barra vg-skeleton__barra--corta" />
            <span className="vg-skeleton__barra vg-skeleton__barra--grande" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="vg-skeleton vg-skeleton--tabla" aria-hidden="true">
      {Array.from({ length: filas }, (_, i) => (
        <div key={i} className="vg-skeleton__fila" style={{ gridTemplateColumns: `2fr repeat(${Math.max(columnas - 1, 1)}, 1fr)` }}>
          {Array.from({ length: columnas }, (_c, j) => (
            <span key={j} className="vg-skeleton__barra" />
          ))}
        </div>
      ))}
    </div>
  );
}
