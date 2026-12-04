import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { menuPara } from '../../routes/menu.js';
import { Icono } from '../ui/Icono.jsx';
import { AwayuStripe } from './AwayuStripe.jsx';
import { LogoMarca } from './LogoMarca.jsx';

export const ID_SIDEBAR = 'vg-sidebar';

// Navegación principal por rol. En escritorio (≥ 1200 px) es la fila de pestañas con icono de la barra superior;
// por debajo es un cajón lateral: `abierto`/`alCerrar` los controla AppLayout.
export function Sidebar({ abierto, alCerrar }) {
  const { rol } = useAuth();
  const { pathname } = useLocation();
  const items = menuPara(rol);

  // Se cierra al navegar y con Esc.
  useEffect(() => {
    alCerrar();
    // Solo al cambiar de ruta.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!abierto) return undefined;
    const alTeclear = (e) => {
      if (e.key === 'Escape') alCerrar();
    };
    document.addEventListener('keydown', alTeclear);
    return () => document.removeEventListener('keydown', alTeclear);
  }, [abierto, alCerrar]);

  return (
    <>
      {abierto && <button type="button" className="vg-sidebar__fondo" aria-label="Cerrar menú" tabIndex={-1} onClick={alCerrar} />}
      <div id={ID_SIDEBAR} className={`vg-sidebar ${abierto ? 'vg-sidebar--abierto' : ''}`.trim()}>
        {/* Cabecera del cajón: solo visible en móvil y tableta. */}
        <div className="vg-marca">
          <AwayuStripe className="vg-awayu--borde-superior" />
          <LogoMarca />
          <span className="vg-marca__nombre">
            ViajaGest
            <span className="vg-marca__sub">Gestión de reservas</span>
          </span>
        </div>
        <nav aria-label="Principal" className="vg-sidebar__nav">
          <ul className="vg-menu">
            {items.map((item) => (
              <li key={item.a}>
                <NavLink to={item.a} end={Boolean(item.fin)} className="vg-menu__enlace">
                  <Icono nombre={item.icono} tamano={22} className="vg-menu__icono" />
                  <span className="vg-menu__texto">{item.texto}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
