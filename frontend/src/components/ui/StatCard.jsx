import { Link } from 'react-router-dom';
import './StatCard.css';

// Cifra destacada con etiqueta. `tono` colorea el punto de la etiqueta; `a` hace toda la tarjeta un enlace.
export function StatCard({ etiqueta, valor, detalle, tono, a }) {
  const detalles = Array.isArray(detalle) ? detalle : detalle ? [detalle] : [];
  const cuerpo = (
    <>
      <span className="vg-stat__etiqueta">
        {tono && <span className={`vg-stat__punto vg-stat__punto--${tono}`} aria-hidden="true" />}
        {etiqueta}
      </span>
      <span className="vg-stat__valor">{valor}</span>
      {detalles.map((d, i) => <span key={i} className="vg-stat__detalle">{d}</span>)}
    </>
  );
  if (a) return <Link to={a} className="vg-stat vg-stat--enlace">{cuerpo}</Link>;
  return <div className="vg-stat">{cuerpo}</div>;
}
