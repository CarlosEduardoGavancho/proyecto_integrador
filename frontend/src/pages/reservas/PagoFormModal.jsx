import { useEffect, useState } from 'react';
import { Alert, Button, Input, Modal, Select } from '../../components/ui';
import { useToast } from '../../context/ToastContext.jsx';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { registrarPago } from '../../services/pagosService.js';
import { compararMontos, restar } from '../../utils/dinero.js';
import { hoyLima } from '../../utils/fechas.js';
import { formatearSoles } from '../../utils/formato.js';
import { METODOS_PAGO } from '../../utils/estados.js';
import { fecha, largoMax, monto, requerido } from '../../utils/validacion.js';
import './reservas.css';

const INICIAL = { monto: '', metodo: '', referencia: '', fechaPago: '' };
const FORM_ID = 'res-form-pago';

function validar(valores, saldo) {
  const errores = {
    monto: monto(valores.monto),
    metodo: requerido(valores.metodo, 'Elige cómo se pagó'),
    referencia: largoMax(valores.referencia, 80),
    fechaPago: null,
  };
  if (!errores.monto && compararMontos(valores.monto.trim(), saldo) > 0) {
    errores.monto = `El pago supera el saldo pendiente de ${formatearSoles(saldo)}`;
  }
  if (valores.fechaPago.trim() !== '') {
    errores.fechaPago = fecha(valores.fechaPago) || (valores.fechaPago > hoyLima() ? 'La fecha de pago no puede ser futura' : null);
  }
  return errores;
}

// Registro de un pago. `reserva` es el ReservaDetalle (estado, saldo, pagado, adelantoMinimo). Los pagos no se editan ni se eliminan.
// `alRegistrado(respuesta)` recibe `{ pago, total, pagado, saldo, estadoReserva }`; la página recarga el detalle.
export function PagoFormModal({ abierto, reserva, alCerrar, alRegistrado }) {
  const { exito } = useToast();
  const { valores, errores, setValor, validarTodo, aplicarErrorApi, reset } = useFormulario(INICIAL, (v) => validar(v, reserva.saldo));
  const { ejecutar, enviando } = useMutacion((datos) => registrarPago(reserva.id, datos));
  const [aviso, setAviso] = useState(null);

  useEffect(() => {
    if (abierto) {
      reset(INICIAL);
      setAviso(null);
    }
    // Se reinicia solo al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const falta = reserva.estado === 'PENDIENTE' ? restar(reserva.adelantoMinimo, reserva.pagado) : '0.00';
  const hayFaltaAdelanto = compararMontos(falta, '0') > 0 && compararMontos(falta, reserva.saldo) <= 0;

  const enviar = async (e) => {
    e.preventDefault();
    setAviso(null);
    if (!validarTodo()) return;
    const datos = { monto: valores.monto.trim(), metodo: valores.metodo };
    if (valores.referencia.trim() !== '') datos.referencia = valores.referencia.trim();
    if (valores.fechaPago.trim() !== '') datos.fechaPago = valores.fechaPago.trim();
    try {
      const resp = await ejecutar(datos);
      if (!resp) return;
      const alcanzaAdelanto = resp.estadoReserva === 'PENDIENTE' && compararMontos(resp.pagado, reserva.adelantoMinimo) >= 0;
      exito(`Pago de ${formatearSoles(datos.monto)} registrado${alcanzaAdelanto ? '. Ya puedes confirmar la reserva' : ''}`);
      alRegistrado(resp);
    } catch (err) {
      setAviso(aplicarErrorApi(err, { PAGO_EXCEDE_TOTAL: 'monto' }));
    }
  };

  return (
    <Modal
      abierto={abierto}
      titulo="Registrar pago"
      alCerrar={alCerrar}
      bloquearCierre={enviando}
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={enviando}>Cancelar</Button>
          <Button type="submit" form={FORM_ID} cargando={enviando} escritura>Registrar pago</Button>
        </>
      )}
    >
      <form id={FORM_ID} className="res-form" noValidate onSubmit={enviar}>
        {aviso && <Alert tono="peligro">{aviso}</Alert>}
        <dl className="res-pago-resumen">
          <div><dt>Total</dt><dd>{formatearSoles(reserva.total)}</dd></div>
          <div><dt>Pagado</dt><dd>{formatearSoles(reserva.pagado)}</dd></div>
          <div><dt>Saldo</dt><dd>{formatearSoles(reserva.saldo)}</dd></div>
        </dl>
        <Input
          etiqueta="Monto (S/)"
          nombre="monto"
          valor={valores.monto}
          alCambiar={setValor}
          error={errores.monto}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          requerido
        />
        <div className="res-pago-atajos">
          <Button variante="fantasma" tamano="sm" onClick={() => setValor('monto', restar(reserva.saldo, '0'))}>
            Pagar saldo ({formatearSoles(reserva.saldo)})
          </Button>
          {reserva.estado === 'PENDIENTE' && hayFaltaAdelanto && (
            <Button variante="fantasma" tamano="sm" onClick={() => setValor('monto', falta)}>
              Pagar adelanto ({formatearSoles(falta)})
            </Button>
          )}
        </div>
        <Select
          etiqueta="Método de pago"
          nombre="metodo"
          valor={valores.metodo}
          alCambiar={setValor}
          error={errores.metodo}
          opciones={METODOS_PAGO}
          requerido
        />
        <Input
          etiqueta="Referencia"
          nombre="referencia"
          valor={valores.referencia}
          alCambiar={setValor}
          error={errores.referencia}
          maxLength={80}
          ayuda="Opcional: número de operación u otro dato que ayude a ubicar el pago."
          autoComplete="off"
        />
        <Input
          etiqueta="Fecha del pago"
          nombre="fechaPago"
          type="date"
          valor={valores.fechaPago}
          alCambiar={setValor}
          error={errores.fechaPago}
          max={hoyLima()}
          ayuda="Si lo dejas vacío se usa hoy."
        />
        <p className="res-nota">Los pagos no se pueden editar ni eliminar una vez registrados.</p>
      </form>
    </Modal>
  );
}
