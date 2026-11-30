import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { ID_BANNER_SOLO_LECTURA } from './Button.jsx';

// Aviso fijo bajo la barra superior cuando la agencia está en modo consulta. No se puede cerrar.
export function ReadOnlyBanner() {
  const { soloLectura, rol } = useAuth();
  if (!soloLectura) return null;
  return (
    <div id={ID_BANNER_SOLO_LECTURA} className="vg-banner-lectura" role="status">
      <span>
        Tu agencia está en modo consulta: la suscripción no está vigente o la agencia está desactivada. Puedes ver la
        información, pero no registrar cambios.
      </span>
      {rol === 'ADMIN_AGENCIA' && <Link to="/mi-agencia">Ver Mi agencia</Link>}
    </div>
  );
}
