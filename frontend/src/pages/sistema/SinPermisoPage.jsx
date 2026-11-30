import { useAuth } from '../../context/AuthContext.jsx';
import { rutaInicio } from '../../routes/permisos.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { ButtonLink } from '../../components/ui/Button.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import './sistema.css';

export default function SinPermisoPage() {
  const { rol } = useAuth();
  useTituloPagina('Sin acceso');
  return (
    <>
      <PageHeader titulo="No tienes acceso a esta sección con tu rol" />
      <p className="sis-texto">
        {rol === 'SUPER_ADMIN'
          ? 'Esta sección es de uso interno de las agencias; como administrador de la plataforma trabajas desde el panel de plataforma.'
          : 'Si crees que deberías verla, pide al administrador de tu agencia que revise tu rol.'}
      </p>
      <p className="sis-accion"><ButtonLink to={rutaInicio(rol)}>Ir al inicio</ButtonLink></p>
    </>
  );
}
