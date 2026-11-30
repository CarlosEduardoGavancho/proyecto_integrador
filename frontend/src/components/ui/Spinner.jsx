import './Spinner.css';

// Indicador de carga. `pantalla` lo centra a pantalla completa; `etiqueta` es solo para lectores de pantalla.
export function Spinner({ tamano = 'md', etiqueta = 'Cargando', pantalla = false, className = '' }) {
  const rueda = (
    <span role="status" className={`vg-spinner vg-spinner--${tamano} ${className}`.trim()}>
      <span className="vg-spinner__rueda" aria-hidden="true" />
      <span className="vg-sr-only">{etiqueta}</span>
    </span>
  );
  if (!pantalla) return rueda;
  return <div className="vg-spinner-pantalla">{rueda}</div>;
}
