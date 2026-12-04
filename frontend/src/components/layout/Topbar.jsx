import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { etiqueta } from '../../utils/estados.js';
import { Icono } from '../ui/Icono.jsx';
import { LogoMarca } from './LogoMarca.jsx';
import { ID_SIDEBAR, Sidebar } from './Sidebar.jsx';

// Iniciales para el avatar: primera letra de las dos primeras palabras del nombre.
function iniciales(nombre = '') {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  return partes.slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?';
}

// Barra superior oscura: marca, navegación principal (pestañas con icono) y usuario.
export function Topbar({ menuAbierto, alAlternarMenu, alCerrarMenu }) {
  const { usuario, logout } = useAuth();
  const agencia = usuario?.agencia?.nombre ?? 'Plataforma ViajaGest';
  return (
    <header className="vg-topbar">
      <button
        type="button"
        className="vg-topbar__boton vg-topbar__menu"
        aria-expanded={menuAbierto}
        aria-controls={ID_SIDEBAR}
        onClick={alAlternarMenu}
      >
        <Icono nombre="menu" tamano={22} />
        <span className="vg-sr-only">Menú</span>
      </button>
      <Link to="/" className="vg-topbar__marca" aria-label="ViajaGest, ir al inicio">
        <LogoMarca tamano={40} />
        <span className="vg-topbar__marca-nombre">ViajaGest</span>
      </Link>
      <Sidebar abierto={menuAbierto} alCerrar={alCerrarMenu} />
      <span className="vg-topbar__espacio" />
      <div className="vg-topbar__derecha">
        <Link to="/perfil" className="vg-topbar__usuario" title="Mi perfil">
          <span className="vg-topbar__datos">
            <span className="vg-topbar__nombre">{usuario?.nombre}</span>
            <span className="vg-topbar__rol">{etiqueta('rol', usuario?.rol)} · {agencia}</span>
          </span>
          <span className="vg-avatar" aria-hidden="true">{iniciales(usuario?.nombre)}</span>
        </Link>
        <button type="button" className="vg-topbar__boton" onClick={() => logout()} title="Cerrar sesión">
          <Icono nombre="salir" tamano={20} />
          <span className="vg-sr-only">Cerrar sesión</span>
        </button>
      </div>
    </header>
  );
}
