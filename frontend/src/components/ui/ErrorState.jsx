import { Button, ButtonLink } from './Button.jsx';
import './EmptyState.css';

// Error normalizado de la capa HTTP. 403 no ofrece reintento (no cambiará) sino volver al inicio.
export function ErrorState({ error, alReintentar, titulo = 'No pudimos cargar la información', pantalla = false }) {
  const prohibido = error && error.status === 403;
  const contenido = (
    <div className="vg-vacio vg-vacio--error" role="alert">
      <h2 className="vg-vacio__titulo">{prohibido ? 'No tienes acceso a esta información' : titulo}</h2>
      <p className="vg-vacio__texto">{error?.message ?? 'Ocurrió un problema inesperado.'}</p>
      <div className="vg-vacio__accion">
        {prohibido ? (
          <ButtonLink to="/" variante="secundario">Ir al inicio</ButtonLink>
        ) : (
          alReintentar && <Button variante="secundario" onClick={alReintentar}>Reintentar</Button>
        )}
      </div>
    </div>
  );
  return pantalla ? <div className="vg-vacio-pantalla">{contenido}</div> : contenido;
}
