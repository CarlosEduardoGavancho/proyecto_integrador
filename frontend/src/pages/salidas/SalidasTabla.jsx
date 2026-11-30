import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, ButtonLink, ConfirmDialog, DataTable, ProgressBar, StatusBadge } from '../../components/ui/index.js';
import { SalidaFormModal } from './SalidaFormModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useMutacion } from '../../hooks/useMutacion.js';
import { puede } from '../../routes/permisos.js';
import { actualizarSalida, eliminarSalida } from '../../services/salidasService.js';
import { formatearFecha } from '../../utils/fechas.js';
import { formatearNumero } from '../../utils/formato.js';
import './salidas.css';

// Tabla de salidas compartida por /salidas y el detalle de un paquete (sin columna de paquete).
// Gestiona sus propias acciones (editar, cerrar/abrir, eliminar) y avisa con `alCambio()` para recargar la lista.
export function SalidasTabla({ salidas, mostrarPaquete = true, titulo = 'Salidas', cargando = false, alCambio }) {
  const { rol } = useAuth();
  const toast = useToast();
  const esAdmin = puede(rol, 'salidas.escribir');

  const [enEdicion, setEnEdicion] = useState(null);
  const [cambiandoId, setCambiandoId] = useState(null);
  const [porEliminar, setPorEliminar] = useState(null);
  const eliminacion = useMutacion(eliminarSalida);
  const cierre = useMutacion((id) => actualizarSalida(id, { estado: 'CERRADA' }));

  async function alternarEstado(salida) {
    const cerrar = salida.estado === 'ABIERTA';
    setCambiandoId(salida.id);
    try {
      await actualizarSalida(salida.id, { estado: cerrar ? 'CERRADA' : 'ABIERTA' });
      toast.exito(cerrar ? 'Salida cerrada' : 'Salida abierta');
      alCambio();
    } catch (err) {
      toast.error(err.message ?? 'No se pudo cambiar el estado de la salida');
    } finally {
      setCambiandoId(null);
    }
  }

  const abrirEliminar = (salida) => {
    eliminacion.limpiarError();
    cierre.limpiarError();
    setPorEliminar(salida);
  };
  const cerrarEliminar = () => {
    if (eliminacion.enviando || cierre.enviando) return;
    setPorEliminar(null);
  };

  async function confirmarEliminar() {
    try {
      await eliminacion.ejecutar(porEliminar.id);
      toast.exito('Salida eliminada');
      setPorEliminar(null);
      alCambio();
    } catch {
      // El error queda en eliminacion.error y se muestra dentro del diálogo.
    }
  }

  async function cerrarEnLugar() {
    try {
      await cierre.ejecutar(porEliminar.id);
      toast.exito('Salida cerrada');
      setPorEliminar(null);
      alCambio();
    } catch {
      // El error queda en cierre.error.
    }
  }

  const errorDialogo = eliminacion.error ?? cierre.error;
  const ofrecerCerrar = eliminacion.error?.code === 'TIENE_RESERVAS' && porEliminar?.estado === 'ABIERTA';

  const columnas = [];
  if (mostrarPaquete) {
    columnas.push({
      clave: 'paquete',
      titulo: 'Paquete',
      render: (s) => (
        <Link to={`/paquetes/${s.paquete.id}`} className="vg-celda-doble">
          <span className="vg-celda-doble__principal">{s.paquete.nombre}</span>
          <span className="vg-celda-doble__secundaria">{s.paquete.destino}</span>
        </Link>
      ),
    });
  }
  columnas.push(
    { clave: 'fechaSalida', titulo: 'Salida', render: (s) => <span className="sal-fecha">{formatearFecha(s.fechaSalida)}</span> },
    { clave: 'fechaRegreso', titulo: 'Regreso', render: (s) => <span className="sal-fecha">{formatearFecha(s.fechaRegreso)}</span> },
    {
      clave: 'cupo',
      titulo: 'Cupo',
      render: (s) => (
        <div className="sal-cupo">
          <ProgressBar
            valor={s.cupoOcupado}
            maximo={s.cupoTotal}
            etiqueta={`Cupo ocupado de la salida del ${formatearFecha(s.fechaSalida)}`}
            mostrarTexto
          />
          <span className={`sal-cupo__libres${s.cupoDisponible === 0 ? ' sal-cupo__libres--agotado' : ''}`}>
            {s.cupoDisponible === 0
              ? 'Sin cupo'
              : `${formatearNumero(s.cupoDisponible)} ${s.cupoDisponible === 1 ? 'libre' : 'libres'}`}
          </span>
        </div>
      ),
    },
    { clave: 'estado', titulo: 'Estado', render: (s) => <StatusBadge dominio="salida" valor={s.estado} /> },
    {
      clave: 'acciones',
      titulo: 'Acciones',
      render: (s) => {
        const nombre = `${s.paquete?.nombre ?? 'paquete'} del ${formatearFecha(s.fechaSalida)}`;
        const reservable = s.estado === 'ABIERTA' && s.cupoDisponible > 0;
        return (
          <div className="sal-acciones">
            {reservable && (
              <ButtonLink
                to={`/reservas/nueva?salidaId=${s.id}`}
                variante="fantasma"
                tamano="sm"
                escritura
                aria-label={`Reservar en la salida de ${nombre}`}
              >
                Reservar
              </ButtonLink>
            )}
            {esAdmin && (
              <>
                <Button variante="fantasma" tamano="sm" escritura onClick={() => setEnEdicion(s)} aria-label={`Editar salida de ${nombre}`}>
                  Editar
                </Button>
                <Button
                  variante="fantasma"
                  tamano="sm"
                  escritura
                  cargando={cambiandoId === s.id}
                  onClick={() => alternarEstado(s)}
                  aria-label={`${s.estado === 'ABIERTA' ? 'Cerrar' : 'Abrir'} salida de ${nombre}`}
                >
                  {s.estado === 'ABIERTA' ? 'Cerrar' : 'Abrir'}
                </Button>
                <Button
                  variante="fantasma"
                  tamano="sm"
                  escritura
                  className="sal-accion--peligro"
                  onClick={() => abrirEliminar(s)}
                  aria-label={`Eliminar salida de ${nombre}`}
                >
                  Eliminar
                </Button>
              </>
            )}
          </div>
        );
      },
    },
  );

  return (
    <>
      <DataTable titulo={titulo} columnas={columnas} filas={salidas} claveFila={(s) => s.id} cargando={cargando} />

      <SalidaFormModal
        abierto={Boolean(enEdicion)}
        salida={enEdicion}
        alCerrar={() => setEnEdicion(null)}
        alGuardar={() => {
          setEnEdicion(null);
          alCambio();
        }}
      />

      <ConfirmDialog
        abierto={Boolean(porEliminar)}
        titulo="Eliminar salida"
        mensaje={porEliminar
          ? `Se eliminará la salida del ${formatearFecha(porEliminar.fechaSalida)} del paquete «${porEliminar.paquete?.nombre ?? ''}». Esta acción no se puede deshacer.`
          : ''}
        textoConfirmar="Eliminar salida"
        variante="peligro"
        cargando={eliminacion.enviando || cierre.enviando}
        error={errorDialogo}
        alConfirmar={confirmarEliminar}
        alCerrar={cerrarEliminar}
        accionSecundaria={ofrecerCerrar ? { texto: 'Cerrar salida', alHacer: cerrarEnLugar } : undefined}
      />
    </>
  );
}
