import { etiqueta, tono as tonoDe, estadoSuscripcion } from '../../utils/estados.js';
import './StatusBadge.css';

// <StatusBadge dominio="reserva" valor="PENDIENTE" />  |  <StatusBadge texto="…" tono="exito" />
// dominio="suscripcion" recibe el objeto Suscripcion (usa estado y vigente).
export function StatusBadge({ dominio, valor, texto, tono }) {
  let textoFinal = texto;
  let tonoFinal = tono;
  if (dominio === 'suscripcion') {
    const e = estadoSuscripcion(valor);
    textoFinal = textoFinal ?? e.texto;
    tonoFinal = tonoFinal ?? e.tono;
  } else if (dominio) {
    textoFinal = textoFinal ?? etiqueta(dominio, valor);
    tonoFinal = tonoFinal ?? tonoDe(dominio, valor);
  }
  return (
    <span className={`vg-badge vg-badge--${tonoFinal ?? 'neutro'}`}>
      <span className="vg-badge__punto" aria-hidden="true" />
      {textoFinal}
    </span>
  );
}
