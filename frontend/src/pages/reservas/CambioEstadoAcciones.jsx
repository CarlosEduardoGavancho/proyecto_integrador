import { useState } from 'react';
import { Button, ButtonLink, ConfirmDialog } from '../../components/ui';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useMutacion } from '../../hooks/useMutacion.js';
import { puede } from '../../routes/permisos.js';
import { cambiarEstadoReserva, eliminarReserva } from '../../services/reservasService.js';
import { compararMontos, restar } from '../../utils/dinero.js';
import { nombreCompleto, formatearSoles } from '../../utils/formato.js';
import './reservas.css';

const DIALOGOS = {
  CONFIRMADA: {
    titulo: 'Confirmar reserva',
    textoConfirmar: 'Confirmar reserva',
    variante: 'normal',
    mensaje: (r) => `Vas a confirmar la reserva ${r.codigo} de ${nombreCompleto(r.cliente)}.`,
    toast: 'Reserva confirmada',
  },
  COMPLETADA: {
    titulo: 'Completar reserva',
    textoConfirmar: 'Completar reserva',
    variante: 'normal',
    mensaje: (r) => `La reserva ${r.codigo} quedará cerrada y ya no admitirá cambios.`,
    toast: 'Reserva completada',
  },
  CANCELADA: {
    titulo: 'Cancelar reserva',
    textoConfirmar: 'Cancelar reserva',
    variante: 'peligro',
    mensaje: (r) => `Vas a cancelar la reserva ${r.codigo}. Los cupos se liberan y los pagos registrados se conservan.`,
    toast: 'Reserva cancelada',
  },
};

// Acciones de la reserva según su estado y el rol (tabla 5.7). Hace el cambio de estado y la eliminación;
// el registro de pagos lo abre la página (`alRegistrarPago`). `alActualizar(reserva)` recibe el detalle devuelto
// por el backend; tras un 409 se llama a `alRecargar()`; `alEliminada()` se llama al borrar la reserva.
export function CambioEstadoAcciones({ reserva, alActualizar, alRecargar, alRegistrarPago, alEliminada }) {
  const { rol } = useAuth();
  const { exito, error: notificarError } = useToast();
  const [dialogo, setDialogo] = useState(null); // 'CONFIRMADA' | 'COMPLETADA' | 'CANCELADA' | 'ELIMINAR' | null
  const cambio = useMutacion((estado) => cambiarEstadoReserva(reserva.id, estado));
  const borrado = useMutacion(() => eliminarReserva(reserva.id));

  const { estado } = reserva;
  if (estado === 'COMPLETADA' || estado === 'CANCELADA') {
    return <p className="res-acciones__cerrada">Reserva cerrada</p>;
  }

  const hayPagos = reserva.pagos.length > 0;
  const haySaldo = compararMontos(reserva.saldo, '0') > 0;
  const faltaAdelanto = compararMontos(reserva.pagado, reserva.adelantoMinimo) < 0;
  const textoFalta = `Falta ${formatearSoles(restar(reserva.adelantoMinimo, reserva.pagado))} de adelanto`;
  const textoSaldo = `Queda saldo de ${formatearSoles(reserva.saldo)}`;
  const puedeCompletar = puede(rol, 'reservas.completar');
  const puedePagar = puede(rol, 'pagos.registrar');
  const pendiente = estado === 'PENDIENTE';

  const cerrarDialogo = () => {
    if (cambio.enviando || borrado.enviando) return;
    setDialogo(null);
    cambio.limpiarError();
    borrado.limpiarError();
  };

  const confirmarEstado = async () => {
    try {
      const actualizada = await cambio.ejecutar(dialogo);
      if (!actualizada) return;
      exito(DIALOGOS[dialogo].toast);
      setDialogo(null);
      alActualizar(actualizada);
    } catch (err) {
      notificarError(err.message);
      setDialogo(null);
      cambio.limpiarError();
      alRecargar?.();
    }
  };

  const confirmarEliminar = async () => {
    try {
      await borrado.ejecutar();
      exito('Reserva eliminada');
      setDialogo(null);
      alEliminada?.();
    } catch {
      alRecargar?.();
    }
  };

  const config = DIALOGOS[dialogo];
  const eliminando = dialogo === 'ELIMINAR';

  return (
    <div className="res-acciones">
      <div className="res-acciones__fila">
        {puedePagar && haySaldo && (
          <Button
            variante={pendiente && faltaAdelanto ? 'primario' : 'secundario'}
            icono="mas"
            onClick={alRegistrarPago}
            escritura
          >
            Registrar pago
          </Button>
        )}
        {pendiente && (
          <Button
            variante={faltaAdelanto ? 'secundario' : 'primario'}
            icono="check"
            disabled={faltaAdelanto}
            title={faltaAdelanto ? textoFalta : undefined}
            onClick={() => setDialogo('CONFIRMADA')}
            escritura
          >
            Confirmar reserva
          </Button>
        )}
        {!pendiente && puedeCompletar && (
          <Button
            variante={haySaldo ? 'secundario' : 'primario'}
            icono="check"
            disabled={haySaldo}
            title={haySaldo ? textoSaldo : undefined}
            onClick={() => setDialogo('COMPLETADA')}
            escritura
          >
            Completar reserva
          </Button>
        )}
        {pendiente && (
          <ButtonLink to={`/reservas/${reserva.id}/editar`} variante="secundario" escritura>
            Editar
          </ButtonLink>
        )}
        <Button variante="secundario" onClick={() => setDialogo('CANCELADA')} escritura>
          Cancelar reserva
        </Button>
        {pendiente && !hayPagos && (
          <Button variante="fantasma" className="res-acciones__eliminar" onClick={() => setDialogo('ELIMINAR')} escritura>
            Eliminar
          </Button>
        )}
      </div>
      {pendiente && faltaAdelanto && <p className="res-acciones__nota">{textoFalta}. Registra un pago para poder confirmar.</p>}
      {!pendiente && puedeCompletar && haySaldo && <p className="res-acciones__nota">{textoSaldo}. Completa la reserva cuando esté pagada.</p>}
      {pendiente && hayPagos && <p className="res-acciones__nota">Tiene pagos: cancélala en su lugar.</p>}

      <ConfirmDialog
        abierto={Boolean(config)}
        titulo={config?.titulo ?? ''}
        mensaje={config?.mensaje(reserva)}
        textoConfirmar={config?.textoConfirmar}
        variante={config?.variante}
        cargando={cambio.enviando}
        error={cambio.error}
        alConfirmar={confirmarEstado}
        alCerrar={cerrarDialogo}
      />
      <ConfirmDialog
        abierto={eliminando}
        titulo="Eliminar reserva"
        mensaje={`Vas a eliminar la reserva ${reserva.codigo} de ${nombreCompleto(reserva.cliente)}. Esta acción no se puede deshacer.`}
        textoConfirmar="Eliminar reserva"
        variante="peligro"
        cargando={borrado.enviando}
        error={borrado.error}
        alConfirmar={confirmarEliminar}
        alCerrar={cerrarDialogo}
      />
    </div>
  );
}
