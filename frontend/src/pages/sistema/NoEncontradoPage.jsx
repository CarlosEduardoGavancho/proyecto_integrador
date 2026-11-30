import { useAuth } from '../../context/AuthContext.jsx';
import { rutaInicio } from '../../routes/permisos.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { ButtonLink } from '../../components/ui/Button.jsx';
import './sistema.css';

// Se muestra dentro o fuera de la sesión: sin sesión, el inicio es el login.
export default function NoEncontradoPage() {
  const { estado, rol } = useAuth();
  useTituloPagina('Página no encontrada');
  const destino = estado === 'autenticado' ? rutaInicio(rol) : '/login';
  return (
    <main className="sis-pagina">
      <h1>Esta página no existe</h1>
      <p className="sis-texto">La dirección que abriste no corresponde a ninguna sección de ViajaGest.</p>
      <p className="sis-accion"><ButtonLink to={destino}>Ir al inicio</ButtonLink></p>
    </main>
  );
}
