// Franja awayu (6 px). Decorativa. Solo aparece en el bloque de marca del menú y en la tarjeta de login/registro.
export function AwayuStripe({ className = '' }) {
  return <div className={`vg-awayu ${className}`.trim()} aria-hidden="true" />;
}
