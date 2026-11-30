import './EmptyState.css';

// Vacío como invitación a actuar: título claro, una línea de apoyo y la acción (nodo, p. ej. un Button).
export function EmptyState({ titulo, descripcion, accion }) {
  return (
    <div className="vg-vacio">
      <h2 className="vg-vacio__titulo">{titulo}</h2>
      {descripcion && <p className="vg-vacio__texto">{descripcion}</p>}
      {accion && <div className="vg-vacio__accion">{accion}</div>}
    </div>
  );
}
