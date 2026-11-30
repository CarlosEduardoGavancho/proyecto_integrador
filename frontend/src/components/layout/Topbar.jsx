import { useAuth } from '../../context/AuthContext.jsx';
import { etiqueta } from '../../utils/estados.js';
import { Button } from '../ui/Button.jsx';
import { Icono } from '../ui/Icono.jsx';
import { ID_SIDEBAR } from './Sidebar.jsx';

export function Topbar({ menuAbierto, alAlternarMenu }) {
  const { usuario, logout } = useAuth();
  const agencia = usuario?.agencia?.nombre ?? 'Plataforma ViajaGest';
  return (
    <div className="vg-topbar">
      <Button
        variante="secundario"
        tamano="sm"
        className="vg-topbar__menu"
        aria-expanded={menuAbierto}
        aria-controls={ID_SIDEBAR}
        onClick={alAlternarMenu}
      >
        <Icono nombre="menu" tamano={16} />
        Menú
      </Button>
      <span className="vg-topbar__agencia">{agencia}</span>
      <span className="vg-topbar__espacio" />
      <span className="vg-topbar__usuario">
        <span className="vg-topbar__nombre">{usuario?.nombre}</span>
        <span className="vg-topbar__rol">{etiqueta('rol', usuario?.rol)}</span>
      </span>
      <Button variante="fantasma" tamano="sm" icono="salir" onClick={() => logout()}>
        Cerrar sesión
      </Button>
    </div>
  );
}
