import { ProgressBar } from '../../components/ui/ProgressBar.jsx';
import { formatearNumero } from '../../utils/formato.js';
import './miAgencia.css';

const RECURSOS = [
  { clave: 'usuarios', etiqueta: 'Usuarios activos' },
  { clave: 'reservasMes', etiqueta: 'Reservas este mes' },
  { clave: 'paquetes', etiqueta: 'Paquetes activos' },
];

// Nota bajo la barra: el texto repite lo que la barra expresa con color (el color nunca es la única señal).
function notaDeUso(usados, limite) {
  if (limite <= 0 || usados >= limite) return { texto: 'Llegaste al límite del plan', tono: 'peligro' };
  const quedan = limite - usados;
  const texto = `${quedan === 1 ? 'queda' : 'quedan'} ${formatearNumero(quedan)}`;
  if (usados / limite >= 0.8) return { texto: `Cerca del límite: ${texto}`, tono: 'aviso' };
  return { texto: texto.charAt(0).toUpperCase() + texto.slice(1), tono: 'normal' };
}

// consumo: { usuarios: { usados, limite|null }, reservasMes: {…}, paquetes: {…} }.
// `limite === null` significa ilimitado o, si `vigente` es false, que no hay un plan vigente que lo fije.
export function ConsumoPlan({ consumo, vigente = true }) {
  if (!consumo) return null;
  return (
    <ul className="mia-consumo">
      {RECURSOS.map(({ clave, etiqueta }) => {
        const dato = consumo[clave];
        if (!dato) return null;
        const { usados, limite } = dato;
        const conLimite = limite !== null && limite !== undefined;
        const nota = conLimite ? notaDeUso(usados, limite) : null;
        return (
          <li key={clave} className="mia-consumo__item">
            <p className="mia-consumo__etiqueta">{etiqueta}</p>
            {conLimite ? (
              <>
                <p className="mia-consumo__cifra">
                  <span className="mia-consumo__usados">{formatearNumero(usados)}</span>
                  <span className="mia-consumo__limite"> de {formatearNumero(limite)}</span>
                </p>
                <ProgressBar
                  valor={usados}
                  maximo={limite}
                  etiqueta={etiqueta}
                  textoValor={`${formatearNumero(usados)} de ${formatearNumero(limite)}`}
                />
                <p className={`mia-consumo__nota mia-consumo__nota--${nota.tono}`}>{nota.texto}</p>
              </>
            ) : (
              <p className="mia-consumo__cifra">
                <span className="mia-consumo__usados">{formatearNumero(usados)}</span>
                <span className="mia-consumo__limite"> · {vigente ? 'Ilimitado' : 'Sin límite vigente'}</span>
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}
