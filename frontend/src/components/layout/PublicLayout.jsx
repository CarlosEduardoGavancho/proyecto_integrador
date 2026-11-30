import { AwayuStripe } from './AwayuStripe.jsx';

// Marco de login y registro: tarjeta centrada con la franja awayu arriba. ancho: 'md' (400 px) | 'lg' (640 px).
export function PublicLayout({ children, ancho = 'md' }) {
  return (
    <main className="vg-publico">
      <div className={`vg-publico__tarjeta ${ancho === 'lg' ? 'vg-publico__tarjeta--ancha' : ''}`.trim()}>
        <AwayuStripe className="vg-awayu--borde-superior" />
        <div className="vg-publico__marca">
          <p className="vg-publico__nombre">ViajaGest</p>
          <p className="vg-publico__lema">Gestión de reservas para agencias de viaje</p>
        </div>
        {children}
      </div>
    </main>
  );
}
