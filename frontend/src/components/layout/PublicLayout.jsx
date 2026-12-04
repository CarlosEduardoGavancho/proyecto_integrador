import { AwayuStripe } from './AwayuStripe.jsx';
import { LogoMarca } from './LogoMarca.jsx';

const BENEFICIOS = [
  'Reservas con pasajeros, pagos y saldos al día',
  'Catálogo de paquetes y salidas con control de cupos',
  'Equipo con roles y permisos por agencia',
];

// Marco de login y registro: panel de marca (aurora) a la izquierda y tarjeta del formulario a la derecha.
// En pantallas estrechas el panel de marca se oculta y queda solo la tarjeta. ancho: 'md' (420 px) | 'lg' (640 px).
export function PublicLayout({ children, ancho = 'md' }) {
  return (
    <div className="vg-publico">
      <aside className="vg-publico__hero" aria-label="Sobre ViajaGest">
        <div className="vg-publico__hero-marca">
          <LogoMarca tamano={40} />
          <span>ViajaGest</span>
        </div>
        <div className="vg-publico__hero-texto">
          <p className="vg-publico__hero-titulo">Tu agencia de viajes, organizada de punta a punta.</p>
          <ul className="vg-publico__beneficios">
            {BENEFICIOS.map((b) => (
              <li key={b}>
                <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                {b}
              </li>
            ))}
          </ul>
        </div>
        <AwayuStripe className="vg-publico__hero-franja" />
      </aside>
      <main className="vg-publico__zona">
        <div className={`vg-publico__tarjeta ${ancho === 'lg' ? 'vg-publico__tarjeta--ancha' : ''}`.trim()}>
          <AwayuStripe className="vg-awayu--borde-superior" />
          <div className="vg-publico__marca">
            <LogoMarca tamano={40} />
            <div>
              <p className="vg-publico__nombre">ViajaGest</p>
              <p className="vg-publico__lema">Gestión de reservas para agencias de viaje</p>
            </div>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
