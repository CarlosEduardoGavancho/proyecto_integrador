import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { ProtectedRoute } from './ProtectedRoute.jsx';
import { PublicOnlyRoute } from './PublicOnlyRoute.jsx';
import { ROLES_POR_RUTA, rutaInicio } from './permisos.js';

// Todas las pantallas se cargan de forma perezosa: los lotes siguientes solo reemplazan archivos de pages/.
const LoginPage = lazy(() => import('../pages/auth/LoginPage.jsx'));
const RegistroPage = lazy(() => import('../pages/auth/RegistroPage.jsx'));
const PanelPage = lazy(() => import('../pages/panel/PanelPage.jsx'));
const ClientesPage = lazy(() => import('../pages/clientes/ClientesPage.jsx'));
const ClienteDetallePage = lazy(() => import('../pages/clientes/ClienteDetallePage.jsx'));
const PaquetesPage = lazy(() => import('../pages/paquetes/PaquetesPage.jsx'));
const PaqueteDetallePage = lazy(() => import('../pages/paquetes/PaqueteDetallePage.jsx'));
const SalidasPage = lazy(() => import('../pages/salidas/SalidasPage.jsx'));
const ReservasPage = lazy(() => import('../pages/reservas/ReservasPage.jsx'));
const NuevaReservaPage = lazy(() => import('../pages/reservas/NuevaReservaPage.jsx'));
const ReservaDetallePage = lazy(() => import('../pages/reservas/ReservaDetallePage.jsx'));
const EditarReservaPage = lazy(() => import('../pages/reservas/EditarReservaPage.jsx'));
const UsuariosPage = lazy(() => import('../pages/usuarios/UsuariosPage.jsx'));
const MiAgenciaPage = lazy(() => import('../pages/miAgencia/MiAgenciaPage.jsx'));
const PerfilPage = lazy(() => import('../pages/perfil/PerfilPage.jsx'));
const PlataformaPanelPage = lazy(() => import('../pages/plataforma/PlataformaPanelPage.jsx'));
const PlanesPage = lazy(() => import('../pages/plataforma/PlanesPage.jsx'));
const AgenciasPage = lazy(() => import('../pages/plataforma/AgenciasPage.jsx'));
const AgenciaNuevaPage = lazy(() => import('../pages/plataforma/AgenciaNuevaPage.jsx'));
const AgenciaDetallePage = lazy(() => import('../pages/plataforma/AgenciaDetallePage.jsx'));
const SinPermisoPage = lazy(() => import('../pages/sistema/SinPermisoPage.jsx'));
const NoEncontradoPage = lazy(() => import('../pages/sistema/NoEncontradoPage.jsx'));

// Tabla de rutas privadas: el rol sale de ROLES_POR_RUTA (única fuente, también usada por rutaPermitida).
const PRIVADAS = [
  ['/panel', PanelPage],
  ['/clientes', ClientesPage],
  ['/clientes/:id', ClienteDetallePage],
  ['/paquetes', PaquetesPage],
  ['/paquetes/:id', PaqueteDetallePage],
  ['/salidas', SalidasPage],
  ['/reservas', ReservasPage],
  ['/reservas/nueva', NuevaReservaPage],
  ['/reservas/:id', ReservaDetallePage],
  ['/reservas/:id/editar', EditarReservaPage],
  ['/usuarios', UsuariosPage],
  ['/mi-agencia', MiAgenciaPage],
  ['/perfil', PerfilPage],
  ['/plataforma', PlataformaPanelPage],
  ['/plataforma/planes', PlanesPage],
  ['/plataforma/agencias', AgenciasPage],
  ['/plataforma/agencias/nueva', AgenciaNuevaPage],
  ['/plataforma/agencias/:id', AgenciaDetallePage],
  ['/sin-permiso', SinPermisoPage],
];

function Inicio() {
  const { rol } = useAuth();
  return <Navigate to={rutaInicio(rol)} replace />;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<Spinner pantalla />}>
      <Routes>
        <Route element={<PublicOnlyRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/registro" element={<RegistroPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Inicio />} />
          <Route element={<AppLayout />}>
            {PRIVADAS.map(([ruta, Pagina]) => (
              <Route
                key={ruta}
                path={ruta}
                element={<ProtectedRoute roles={ROLES_POR_RUTA[ruta]}><Pagina /></ProtectedRoute>}
              />
            ))}
          </Route>
        </Route>

        <Route path="*" element={<NoEncontradoPage />} />
      </Routes>
    </Suspense>
  );
}
