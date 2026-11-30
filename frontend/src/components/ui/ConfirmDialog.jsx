import { Modal } from './Modal.jsx';
import { Button } from './Button.jsx';
import { Alert } from './Alert.jsx';

// accionSecundaria: { texto, alHacer } (p. ej. «Desactivar cliente» tras un 409). `error` puede ser texto o un error normalizado.
export function ConfirmDialog({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = 'Confirmar',
  variante = 'normal',
  cargando = false,
  error,
  alConfirmar,
  alCerrar,
  accionSecundaria,
}) {
  const textoError = typeof error === 'string' ? error : error?.message;
  return (
    <Modal
      abierto={abierto}
      titulo={titulo}
      alCerrar={alCerrar}
      ancho="sm"
      bloquearCierre={cargando}
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={cargando} data-autofocus>Cancelar</Button>
          {accionSecundaria && (
            <Button variante="secundario" onClick={accionSecundaria.alHacer} disabled={cargando}>
              {accionSecundaria.texto}
            </Button>
          )}
          <Button variante={variante === 'peligro' ? 'peligro' : 'primario'} cargando={cargando} onClick={alConfirmar}>
            {textoConfirmar}
          </Button>
        </>
      )}
    >
      {textoError && <Alert tono="peligro">{textoError}</Alert>}
      {mensaje && <div className="vg-confirm__mensaje">{typeof mensaje === 'string' ? <p>{mensaje}</p> : mensaje}</div>}
    </Modal>
  );
}
