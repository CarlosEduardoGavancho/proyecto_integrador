import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';

// Exige sesión (y, si se indica, uno de los `roles`). Sin `children` renderiza el <Outlet/> de las rutas hijas.
export function ProtectedRoute({ roles, children }) {
  const { estado, rol } = useAuth();
  const location = useLocation();

  if (estado === 'cargando') return <Spinner pantalla etiqueta="Cargando tu sesión" />;
  if (estado === 'anonimo') return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && !roles.includes(rol)) return <Navigate to="/sin-permiso" replace />;
  return children ?? <Outlet />;
}
