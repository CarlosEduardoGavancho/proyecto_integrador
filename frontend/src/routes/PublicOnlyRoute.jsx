import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { rutaInicio, rutaPermitida } from './permisos.js';

// Login y registro: si ya hay sesión, va a la ruta que se intentaba (si el rol la permite) o a la de inicio.
export function PublicOnlyRoute({ children }) {
  const { estado, rol } = useAuth();
  const location = useLocation();

  if (estado === 'cargando') return <Spinner pantalla etiqueta="Cargando tu sesión" />;
  if (estado === 'autenticado') {
    const desde = location.state?.from;
    if (desde?.pathname && rutaPermitida(rol, desde.pathname)) {
      return <Navigate to={`${desde.pathname}${desde.search ?? ''}`} replace />;
    }
    return <Navigate to={rutaInicio(rol)} replace />;
  }
  return children ?? <Outlet />;
}
