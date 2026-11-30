// Iconos de trazo (24×24), decorativos por defecto (aria-hidden). Un solo lugar para todos los pictogramas.
const TRAZOS = {
  panel: <><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>,
  reservas: <><path d="M4 5h16v14H4z" /><path d="M8 3v4M16 3v4M4 10h16" /><path d="M9 14.5l2 2 4-4" /></>,
  clientes: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5" /><path d="M16 4.8a3.4 3.4 0 010 6.4M18 14.8c1.9.7 3.1 2.4 3.5 5.2" /></>,
  paquetes: <><path d="M3 8l9-5 9 5v8l-9 5-9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></>,
  salidas: <><path d="M3 18l18-7-18-7 4 7-4 7z" /><path d="M7 11h8" /></>,
  usuarios: <><circle cx="12" cy="8" r="3.5" /><path d="M5 20c.6-3.8 3.2-6 7-6s6.4 2.2 7 6" /></>,
  agencia: <><path d="M4 21V7l8-4 8 4v14" /><path d="M9 21v-6h6v6M8 10h2M14 10h2" /></>,
  planes: <><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z" /></>,
  perfil: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.5 18.5c1.2-2 3-3 5.5-3s4.3 1 5.5 3" /></>,
  menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
  cerrar: <><path d="M6 6l12 12M18 6L6 18" /></>,
  buscar: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  mas: <><path d="M12 5v14M5 12h14" /></>,
  salir: <><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" /></>,
  ojo: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  check: <><path d="M5 12.5l4.5 4.5L19 7.5" /></>,
};

export function Icono({ nombre, tamano = 18, className = '', titulo }) {
  const trazo = TRAZOS[nombre];
  if (!trazo) return null;
  return (
    <svg
      className={className}
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={titulo ? undefined : 'true'}
      role={titulo ? 'img' : undefined}
      aria-label={titulo}
      focusable="false"
    >
      {trazo}
    </svg>
  );
}
