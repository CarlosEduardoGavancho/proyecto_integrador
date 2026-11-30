import { forwardRef } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { Icono } from './Icono.jsx';
import './Button.css';

export const ID_BANNER_SOLO_LECTURA = 'vg-banner-solo-lectura';
const AVISO_LECTURA = 'Tu agencia está en modo consulta: no puedes registrar cambios.';

const clases = (variante, tamano, extra) => ['vg-btn', `vg-btn--${variante}`, `vg-btn--${tamano}`, extra].filter(Boolean).join(' ');

// variante: 'primario' | 'secundario' | 'peligro' | 'fantasma'; tamano: 'md' | 'sm'.
// `escritura` marca una acción que cambia datos: se deshabilita (con explicación) si la agencia está en solo lectura.
export const Button = forwardRef(function Button({
  variante = 'primario',
  tamano = 'md',
  cargando = false,
  escritura = false,
  icono,
  type = 'button',
  className,
  disabled,
  title,
  children,
  ...resto
}, ref) {
  const { soloLectura } = useAuth();
  const bloqueadoPorLectura = escritura && soloLectura;
  const inhabilitado = Boolean(disabled) || cargando || bloqueadoPorLectura;
  return (
    <button
      ref={ref}
      type={type}
      className={clases(variante, tamano, className)}
      disabled={inhabilitado}
      aria-busy={cargando || undefined}
      title={bloqueadoPorLectura ? AVISO_LECTURA : title}
      aria-describedby={bloqueadoPorLectura ? ID_BANNER_SOLO_LECTURA : resto['aria-describedby']}
      {...resto}
    >
      {cargando && <span className="vg-btn__rueda" aria-hidden="true" />}
      {!cargando && icono && <Icono nombre={icono} tamano={16} />}
      {children}
    </button>
  );
});

// Enlace con el aspecto de un botón. Con `escritura` y solo lectura se muestra deshabilitado.
export function ButtonLink({ variante = 'primario', tamano = 'md', escritura = false, icono, className, children, to, ...resto }) {
  const { soloLectura } = useAuth();
  if (escritura && soloLectura) {
    return (
      <span
        className={clases(variante, tamano, `${className ?? ''} vg-btn--inhabilitado`.trim())}
        role="link"
        aria-disabled="true"
        title={AVISO_LECTURA}
        aria-describedby={ID_BANNER_SOLO_LECTURA}
      >
        {icono && <Icono nombre={icono} tamano={16} />}
        {children}
      </span>
    );
  }
  return (
    <Link to={to} className={clases(variante, tamano, className)} {...resto}>
      {icono && <Icono nombre={icono} tamano={16} />}
      {children}
    </Link>
  );
}
