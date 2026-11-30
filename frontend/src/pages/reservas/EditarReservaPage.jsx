import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Alert, Button, ButtonLink, ErrorState, PageHeader, Skeleton, Textarea } from '../../components/ui';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { actualizarReserva, obtenerReserva } from '../../services/reservasService.js';
import { obtenerSalida } from '../../services/salidasService.js';
import { compararMontos, multiplicar } from '../../utils/dinero.js';
import { formatearSoles } from '../../utils/formato.js';
import { PasajerosEditor } from './PasajerosEditor.jsx';
import { MAX_PASAJEROS, aCuerpoPasajeros, filasDesdeReserva, validarPasajeros } from './pasajeros.js';
import './reservas.css';

const MAX_OBSERVACIONES = 1000;

function FormularioEdicion({ reserva, salida, alRecargarSalida }) {
  const navigate = useNavigate();
  const { exito, info } = useToast();
  const original = useRef({
    pasajeros: JSON.stringify(aCuerpoPasajeros(filasDesdeReserva(reserva.pasajeros))),
    observaciones: reserva.observaciones ?? '',
  });
  const [pasajeros, setPasajeros] = useState(() => filasDesdeReserva(reserva.pasajeros));
  const [observaciones, setObservaciones] = useState(reserva.observaciones ?? '');
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [erroresServidor, setErroresServidor] = useState({});
  const [errorObs, setErrorObs] = useState(null);
  const [aviso, setAviso] = useState(null);
  const { ejecutar, enviando } = useMutacion((datos) => actualizarReserva(reserva.id, datos));

  // Las filas ya reservadas siguen ocupando cupo: el tope es lo que ya tiene la reserva más lo libre de la salida.
  const maximo = Math.max(1, Math.min(MAX_PASAJEROS, reserva.cantidadPasajeros + salida.cupoDisponible));
  const motivoMaximo = reserva.cantidadPasajeros + salida.cupoDisponible < MAX_PASAJEROS
    ? `La salida no tiene más cupos libres (máximo ${maximo} pasajeros en esta reserva).`
    : `Una reserva admite hasta ${MAX_PASAJEROS} pasajeros.`;
  const total = multiplicar(reserva.precioPersona, pasajeros.length);
  const bajoPagado = compararMontos(total, reserva.pagado) < 0;
  const errorLista = validarPasajeros(pasajeros, { maximo })._lista;

  const cambiarPasajeros = (lista) => {
    setPasajeros(lista);
    setErroresServidor({});
  };

  const guardar = async (e) => {
    e.preventDefault();
    setAviso(null);
    setErrorObs(null);
    const errores = validarPasajeros(pasajeros, { maximo });
    if (Object.keys(errores).length > 0) {
      setMostrarErrores(true);
      setTimeout(() => document.querySelector('.res-pasajeros [aria-invalid="true"]')?.focus(), 0);
      return;
    }
    const cuerpoPasajeros = aCuerpoPasajeros(pasajeros);
    const datos = {};
    if (JSON.stringify(cuerpoPasajeros) !== original.current.pasajeros) datos.pasajeros = cuerpoPasajeros;
    if (observaciones.trim() !== original.current.observaciones.trim()) {
      datos.observaciones = observaciones.trim() === '' ? null : observaciones.trim();
    }
    if (Object.keys(datos).length === 0) {
      info('No hay cambios que guardar');
      navigate(`/reservas/${reserva.id}`);
      return;
    }
    try {
      const actualizada = await ejecutar(datos);
      if (!actualizada) return;
      exito('Cambios guardados');
      navigate(`/reservas/${reserva.id}`);
    } catch (err) {
      const delPasajero = Object.keys(err.campos ?? {}).some((k) => k.startsWith('pasajeros'));
      if (delPasajero) {
        setErroresServidor(err.campos);
        setMostrarErrores(true);
        setAviso('Revisa los datos de los pasajeros marcados.');
      } else {
        setErrorObs(err.campos?.observaciones ?? null);
        setAviso(err.message);
        if (err.code === 'CUPO_INSUFICIENTE') alRecargarSalida();
      }
    }
  };

  return (
    <form className="res-edicion" noValidate onSubmit={guardar}>
      {aviso && <Alert tono="peligro">{aviso}</Alert>}

      <section className="res-bloque" aria-labelledby="res-ed-pasajeros">
        <div className="res-bloque__cabecera"><h2 id="res-ed-pasajeros">Pasajeros</h2></div>
        <PasajerosEditor
          valor={pasajeros}
          alCambiar={cambiarPasajeros}
          precioPersona={reserva.precioPersona}
          maximo={maximo}
          motivoMaximo={motivoMaximo}
          errores={{ ...erroresServidor, ...(errorLista ? { _lista: errorLista } : {}) }}
          mostrarErrores={mostrarErrores}
        />
        {bajoPagado && (
          <Alert tono="aviso">
            Con esos pasajeros el total ({formatearSoles(total)}) queda por debajo de lo ya pagado ({formatearSoles(reserva.pagado)}).
            El sistema no permitirá guardar el cambio.
          </Alert>
        )}
        <p className="res-nota">El total usa el precio guardado en la reserva ({formatearSoles(reserva.precioPersona)} por persona), no el actual del paquete.</p>
      </section>

      <section className="res-bloque" aria-labelledby="res-ed-obs">
        <div className="res-bloque__cabecera"><h2 id="res-ed-obs">Observaciones</h2></div>
        <Textarea
          etiqueta="Observaciones"
          nombre="observaciones"
          valor={observaciones}
          alCambiar={(_n, v) => {
            setObservaciones(v);
            setErrorObs(null);
          }}
          error={errorObs}
          maxLength={MAX_OBSERVACIONES}
          contador
          ayuda="Opcional. Si la dejas vacía se borra la observación."
        />
      </section>

      <div className="res-navegacion">
        <Link to={`/reservas/${reserva.id}`} className="res-navegacion__salir">Cancelar</Link>
        <div className="res-navegacion__botones">
          <Button type="submit" cargando={enviando} escritura>Guardar cambios</Button>
        </div>
      </div>
    </form>
  );
}

export default function EditarReservaPage() {
  const { id } = useParams();
  useTituloPagina('Editar reserva');
  const { data, loading, error, recargar } = useFetch(async (signal) => {
    const reserva = await obtenerReserva(id, { signal });
    const salida = reserva.estado === 'PENDIENTE' ? await obtenerSalida(reserva.salida.id, { signal }) : null;
    return { reserva, salida };
  }, [id]);

  if (!data && loading) return <Skeleton filas={4} columnas={3} variante="tarjetas" />;
  if (!data && error) {
    const noExiste = error.status === 404;
    return (
      <>
        <ErrorState
          error={error}
          alReintentar={noExiste ? undefined : recargar}
          titulo={noExiste ? 'Reserva no encontrada' : 'No pudimos cargar la reserva'}
        />
        <p className="res-volver"><ButtonLink to="/reservas" variante="secundario">Volver a reservas</ButtonLink></p>
      </>
    );
  }
  if (!data) return null;

  const { reserva, salida } = data;
  const migas = [{ texto: 'Reservas', a: '/reservas' }, { texto: reserva.codigo, a: `/reservas/${reserva.id}` }, { texto: 'Editar' }];

  if (reserva.estado !== 'PENDIENTE') {
    return (
      <>
        <PageHeader titulo={`Editar ${reserva.codigo}`} migas={migas} />
        <Alert tono="aviso" titulo="Esta reserva ya no se puede editar">
          Solo se editan las reservas pendientes. Si necesitas cambiar algo, revisa el detalle de la reserva.
        </Alert>
        <p className="res-volver"><ButtonLink to={`/reservas/${reserva.id}`} variante="secundario">Ver reserva</ButtonLink></p>
      </>
    );
  }

  return (
    <>
      <PageHeader
        titulo={`Editar ${reserva.codigo}`}
        migas={migas}
        descripcion={`${reserva.salida.paquete.nombre}. Solo las reservas pendientes se pueden editar.`}
      />
      <FormularioEdicion key={reserva.id} reserva={reserva} salida={salida} alRecargarSalida={recargar} />
    </>
  );
}
