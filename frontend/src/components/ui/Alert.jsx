import './Alert.css';

// tono: 'info' | 'exito' | 'aviso' | 'peligro'. `role="alert"` solo en peligro; el resto es `status`.
export function Alert({ tono = 'info', titulo, children, className = '', id }) {
  return (
    <div id={id} className={`vg-alert vg-alert--${tono} ${className}`.trim()} role={tono === 'peligro' ? 'alert' : 'status'}>
      {titulo && <p className="vg-alert__titulo">{titulo}</p>}
      {children && <div className="vg-alert__texto">{children}</div>}
    </div>
  );
}
