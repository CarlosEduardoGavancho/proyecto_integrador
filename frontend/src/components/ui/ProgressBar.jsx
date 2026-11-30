import './ProgressBar.css';

// valor/maximo con barra accesible. Tono: lago; aviso desde umbrales.aviso; peligro desde umbrales.peligro (por defecto
// 80 % y 100 %, pensado para consumo y cupo ocupado). `invertido`: `valor` es lo que QUEDA libre (peligro en 0, aviso
// cuando queda ≤ 20 %). `marca` es una posición en las unidades de `maximo` (p. ej. el adelanto mínimo).
export function ProgressBar({
  valor, maximo, etiqueta, mostrarTexto = false, marca, umbrales = { aviso: 0.8, peligro: 1 }, invertido = false, textoValor,
}) {
  const max = Number(maximo) > 0 ? Number(maximo) : 0;
  const actual = Math.min(Math.max(Number(valor) || 0, 0), max || Number(valor) || 0);
  const razon = max > 0 ? actual / max : 0;
  let tono = 'normal';
  if (invertido) {
    if (max > 0 && razon <= 0) tono = 'peligro';
    else if (max > 0 && razon <= 1 - umbrales.aviso) tono = 'aviso';
  } else if (max > 0 && razon >= umbrales.peligro) tono = 'peligro';
  else if (max > 0 && razon >= umbrales.aviso) tono = 'aviso';

  const texto = textoValor ?? `${valor} de ${maximo}`;
  const posicionMarca = marca !== undefined && marca !== null && max > 0 ? Math.min(Math.max(Number(marca) / max, 0), 1) * 100 : null;

  return (
    <div className="vg-progreso">
      <div
        className={`vg-progreso__pista vg-progreso__pista--${tono}`}
        role="progressbar"
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={actual}
        aria-valuetext={texto}
      >
        <div className="vg-progreso__relleno" style={{ width: `${razon * 100}%` }} />
        {posicionMarca !== null && (
          <span className="vg-progreso__marca" style={{ left: `${posicionMarca}%` }} aria-hidden="true" />
        )}
      </div>
      {mostrarTexto && <span className="vg-progreso__texto">{texto}</span>}
    </div>
  );
}
