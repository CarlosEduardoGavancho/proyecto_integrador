import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { ReadOnlyBanner } from '../ui/ReadOnlyBanner.jsx';
import { Spinner } from '../ui/Spinner.jsx';
import { Topbar } from './Topbar.jsx';

// Armazón de la zona privada: enlace para saltar al contenido, barra superior con la navegación, banner de solo lectura y <main>.
export function AppLayout() {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const { pathname } = useLocation();
  const principalRef = useRef(null);
  const primeraVez = useRef(true);

  const cerrarMenu = useCallback(() => setMenuAbierto(false), []);
  const alternarMenu = useCallback(() => setMenuAbierto((v) => !v), []);

  // Al cambiar de página el foco pasa al contenido (lectores de pantalla y teclado).
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    if (principalRef.current) principalRef.current.focus({ preventScroll: true });
  }, [pathname]);

  return (
    <div className="vg-app">
      <a href="#contenido" className="vg-enlace-salto">Saltar al contenido</a>
      <div className="vg-principal">
        <Topbar menuAbierto={menuAbierto} alAlternarMenu={alternarMenu} alCerrarMenu={cerrarMenu} />
        <ReadOnlyBanner />
        <main id="contenido" ref={principalRef} tabIndex={-1} className="vg-contenido">
          <Suspense fallback={<Spinner etiqueta="Cargando página" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
