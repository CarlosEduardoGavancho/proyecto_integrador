import { useId } from 'react';

// Isotipo de ViajaGest: montaña andina con la franja awayu como horizonte. Decorativo (el nombre va en texto al lado).
export function LogoMarca({ tamano = 36, className = '' }) {
  // id único por instancia: si otra copia está en un bloque oculto, su degradado no se pinta.
  const idFondo = `vg-logo-${useId().replace(/:/g, '')}`;
  return (
    <svg
      className={`vg-logo ${className}`.trim()}
      width={tamano}
      height={tamano}
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={idFondo} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2B7A96" />
          <stop offset="1" stopColor="#1D5C73" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${idFondo})`} />
      <path d="M7 28l9-13 5 7 3-4 9 10z" fill="#E6EEF1" />
      <path d="M16 15l2.6 3.8-2.6 1.4-2.4-1.3z" fill="#FFFFFF" />
      <rect x="7" y="30" width="9" height="2.5" rx="1.25" fill="#C0367A" />
      <rect x="17.5" y="30" width="5" height="2.5" rx="1.25" fill="#E0A526" />
      <rect x="24" y="30" width="9" height="2.5" rx="1.25" fill="#6FB386" />
    </svg>
  );
}
