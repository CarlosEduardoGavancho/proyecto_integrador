import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Alert, Button, ErrorState, Icono, PageHeader, Pagination, SearchInput, Select, Skeleton, Textarea,
} from '../../components/ui';
import { ClienteFormModal } from '../../components/clientes/ClienteFormModal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { listarClientes, obtenerCliente } from '../../services/clientesService.js';
import { listarPaquetes } from '../../services/paquetesService.js';
import { listarSalidas, obtenerSalida } from '../../services/salidasService.js';
import { crearReserva } from '../../services/reservasService.js';
import { multiplicar } from '../../utils/dinero.js';
import { etiqueta } from '../../utils/estados.js';
import { formatearFecha, mananaLima } from '../../utils/fechas.js';
import { formatearSoles, nombreCompleto } from '../../utils/formato.js';
import { PasajerosEditor } from './PasajerosEditor.jsx';
import { MAX_PASAJEROS, aCuerpoPasajeros, filaVacia, validarPasajeros } from './pasajeros.js';
import './reservas.css';

const PASOS = ['Cliente', 'Salida', 'Pasajeros', 'Revisión'];
const MAX_OBSERVACIONES = 1000;

const enteroONulo = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function IndicadorPasos({ paso }) {
  return (
    <nav aria-label="Pasos de la reserva">
      <ol className="res-pasos">
        {PASOS.map((nombre, i) => {
          const n = i + 1;
          const estado = n < paso ? 'hecho' : n === paso ? 'actual' : 'pendiente';
          return (
            <li key={nombre} className={`res-paso res-paso--${estado}`} aria-current={estado === 'actual' ? 'step' : undefined}>
              <span className="res-paso__marca" aria-hidden="true">
                {estado === 'hecho' ? <Icono nombre="check" tamano={14} /> : n}
              </span>
              <span className="res-paso__nombre">
                {nombre}
                {estado === 'hecho' && <span className="vg-sr-only"> (completado)</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function PasoCliente({ cliente, alElegir, alRegistrar }) {
  const [q, setQ] = useState('');
  const { data, loading, error, recargar } = useFetch(
    (signal) => listarClientes({ q, activo: true, limit: 10 }, { signal }),
    [q],
  );
  const lista = data ? data.items : [];
  const visibles = cliente && !lista.some((c) => c.id === cliente.id) ? [cliente, ...lista] : lista;

  let cuerpo;
  if (!data && loading) cuerpo = <Skeleton filas={4} columnas={2} variante="tarjetas" />;
  else if (error && !data) cuerpo = <ErrorState error={error} alReintentar={recargar} titulo="No pudimos buscar clientes" />;
  else if (visibles.length === 0) {
    cuerpo = (
      <p className="res-vacio-paso">
        {q ? 'Ningún cliente activo coincide con la búsqueda.' : 'Aún no hay clientes activos.'} Registra uno nuevo para continuar.
      </p>
    );
  } else {
    cuerpo = (
      <ul className="res-opciones" aria-busy={loading || undefined}>
        {visibles.map((c) => (
          <li key={c.id}>
            <label className={`res-opcion ${cliente?.id === c.id ? 'res-opcion--elegida' : ''}`}>
              <input
                type="radio"
                name="cliente"
                className="res-opcion__radio"
                checked={cliente?.id === c.id}
                onChange={() => alElegir(c)}
              />
              <span className="res-opcion__texto">
                <span className="res-opcion__principal">{nombreCompleto(c)}</span>
                <span className="res-opcion__secundaria">
                  {etiqueta('tipoDocumento', c.tipoDocumento)} {c.documento}
                  {c.email ? `, ${c.email}` : ''}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <fieldset className="res-fieldset">
      <legend className="vg-sr-only">Elige el cliente de la reserva</legend>
      <div className="res-paso-barra">
        <SearchInput etiqueta="Buscar cliente" placeholder="Nombre, apellido, documento o email" valor={q} alCambiar={setQ} />
        <Button variante="secundario" icono="mas" onClick={alRegistrar} escritura>Registrar cliente nuevo</Button>
      </div>
      {cuerpo}
    </fieldset>
  );
}

function PasoSalida({ salida, alElegir, recarga }) {
  const [paqueteId, setPaqueteId] = useState('');
  const [pagina, setPagina] = useState(1);
  const paquetes = useFetch((signal) => listarPaquetes({ activo: true, limit: 100 }, { signal }), []);
  const { data, loading, error, recargar } = useFetch(
    (signal) => listarSalidas({
      estado: 'ABIERTA', conCupo: true, desde: mananaLima(), paqueteId, limit: 10, page: pagina,
    }, { signal }),
    [paqueteId, pagina, recarga],
  );
  const opcionesPaquete = (paquetes.data ? paquetes.data.items : []).map((p) => ({ valor: p.id, texto: `${p.nombre} (${p.destino})` }));
  const lista = data ? data.items : [];
  const visibles = salida && !lista.some((s) => s.id === salida.id) ? [salida, ...lista] : lista;

  let cuerpo;
  if (!data && loading) cuerpo = <Skeleton filas={4} columnas={3} variante="tarjetas" />;
  else if (error && !data) cuerpo = <ErrorState error={error} alReintentar={recargar} titulo="No pudimos cargar las salidas" />;
  else if (visibles.length === 0) {
    cuerpo = (
      <p className="res-vacio-paso">
        {paqueteId ? 'Ese paquete no tiene salidas abiertas con cupo.' : 'No hay salidas abiertas con cupo disponible.'}
        {' '}Crea una salida desde Paquetes o elige otro paquete.
      </p>
    );
  } else {
    cuerpo = (
      <>
        <ul className="res-opciones" aria-busy={loading || undefined}>
          {visibles.map((s) => (
            <li key={s.id}>
              <label className={`res-opcion ${salida?.id === s.id ? 'res-opcion--elegida' : ''}`}>
                <input
                  type="radio"
                  name="salida"
                  className="res-opcion__radio"
                  checked={salida?.id === s.id}
                  onChange={() => alElegir(s)}
                />
                <span className="res-opcion__texto">
                  <span className="res-opcion__principal">{s.paquete.nombre} ({s.paquete.destino})</span>
                  <span className="res-opcion__secundaria">
                    Sale el {formatearFecha(s.fechaSalida)} y regresa el {formatearFecha(s.fechaRegreso)}
                  </span>
                </span>
                <span className="res-opcion__cifras">
                  <span className="res-opcion__precio">{formatearSoles(s.paquete.precioPersona)} por persona</span>
                  <span className="res-opcion__cupo">{s.cupoDisponible} {s.cupoDisponible === 1 ? 'cupo libre' : 'cupos libres'}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
        <Pagination meta={data?.meta} alCambiarPagina={setPagina} />
      </>
    );
  }

  return (
    <fieldset className="res-fieldset">
      <legend className="vg-sr-only">Elige la salida</legend>
      <div className="res-paso-barra">
        <Select
          etiqueta="Paquete"
          nombre="paqueteId"
          valor={paqueteId}
          alCambiar={(_n, v) => {
            setPaqueteId(v);
            setPagina(1);
          }}
          opciones={opcionesPaquete}
          vacio="Todos los paquetes"
        />
        <p className="res-nota">Solo salidas abiertas, con cupo y a partir de mañana.</p>
      </div>
      {cuerpo}
    </fieldset>
  );
}

export default function NuevaReservaPage() {
  useTituloPagina('Nueva reserva');
  const navigate = useNavigate();
  const { exito } = useToast();
  const [params] = useSearchParams();
  const idClienteUrl = enteroONulo(params.get('clienteId'));
  const idSalidaUrl = enteroONulo(params.get('salidaId'));

  const [paso, setPaso] = useState(1);
  const [cliente, setCliente] = useState(null);
  const [salida, setSalida] = useState(null);
  const [pasajeros, setPasajeros] = useState(() => [filaVacia()]);
  const [observaciones, setObservaciones] = useState('');
  const [mostrarErrores, setMostrarErrores] = useState(false);
  const [erroresServidor, setErroresServidor] = useState({});
  const [errorObs, setErrorObs] = useState(null);
  const [aviso, setAviso] = useState(null); // { tono, texto }
  const [recargaSalidas, setRecargaSalidas] = useState(0);
  const [modalCliente, setModalCliente] = useState(false);
  const tituloRef = useRef(null);
  const primeraVez = useRef(true);
  const { ejecutar, enviando } = useMutacion(crearReserva);

  // Precarga desde ?clienteId= y ?salidaId= (una sola vez).
  const preCliente = useFetch(
    (signal) => (idClienteUrl ? obtenerCliente(idClienteUrl, { signal }) : Promise.resolve(null)),
    [idClienteUrl],
  );
  const preSalida = useFetch(
    (signal) => (idSalidaUrl ? obtenerSalida(idSalidaUrl, { signal }) : Promise.resolve(null)),
    [idSalidaUrl],
  );
  const precargado = useRef({ cliente: false, salida: false });
  const avisoCliente = preCliente.error ? 'No encontramos el cliente del enlace. Elige uno de la lista.' : null;
  const avisoSalida = preSalida.error ? 'No encontramos la salida del enlace. Elige otra.' : null;

  useEffect(() => {
    const c = preCliente.data;
    if (!c || precargado.current.cliente) return;
    precargado.current.cliente = true;
    if (c.activo) setCliente(c);
    else setAviso({ tono: 'aviso', texto: 'El cliente del enlace está desactivado. Actívalo antes de reservar o elige otro.' });
  }, [preCliente.data]);

  useEffect(() => {
    const s = preSalida.data;
    if (!s || precargado.current.salida) return;
    precargado.current.salida = true;
    if (s.estado === 'ABIERTA' && s.cupoDisponible > 0) setSalida(s);
    else setAviso({ tono: 'aviso', texto: 'La salida del enlace está cerrada o sin cupo. Elige otra.' });
  }, [preSalida.data]);

  // Al cambiar de paso el foco va al título del paso (no en la primera pintura).
  useEffect(() => {
    if (primeraVez.current) {
      primeraVez.current = false;
      return;
    }
    tituloRef.current?.focus();
  }, [paso]);

  const maximo = salida ? Math.max(1, Math.min(MAX_PASAJEROS, salida.cupoDisponible)) : MAX_PASAJEROS;
  const motivoMaximo = salida && salida.cupoDisponible < MAX_PASAJEROS
    ? `La salida solo tiene ${salida.cupoDisponible} ${salida.cupoDisponible === 1 ? 'cupo libre' : 'cupos libres'}.`
    : `Una reserva admite hasta ${MAX_PASAJEROS} pasajeros.`;
  const precio = salida?.paquete.precioPersona;
  const total = salida ? multiplicar(precio, pasajeros.length) : null;
  const errorLista = validarPasajeros(pasajeros, { maximo })._lista;

  const cambiarPasajeros = (lista) => {
    setPasajeros(lista);
    setErroresServidor({});
  };

  const elegirSalida = (s) => {
    setSalida(s);
    setAviso(null);
  };

  const avanzar = () => {
    setAviso(null);
    if (paso === 3) {
      const errores = validarPasajeros(pasajeros, { maximo });
      if (Object.keys(errores).length > 0) {
        setMostrarErrores(true);
        setTimeout(() => document.querySelector('.res-pasajeros [aria-invalid="true"]')?.focus(), 0);
        return;
      }
    }
    setPaso((p) => Math.min(4, p + 1));
  };
  const retroceder = () => {
    setAviso(null);
    setPaso((p) => Math.max(1, p - 1));
  };

  const crear = async () => {
    setAviso(null);
    setErrorObs(null);
    const cuerpo = { clienteId: cliente.id, salidaId: salida.id, pasajeros: aCuerpoPasajeros(pasajeros) };
    if (observaciones.trim() !== '') cuerpo.observaciones = observaciones.trim();
    try {
      const reserva = await ejecutar(cuerpo);
      if (!reserva) return;
      exito(`Reserva ${reserva.codigo} creada`);
      navigate(`/reservas/${reserva.id}`);
    } catch (err) {
      const peligro = { tono: 'peligro', texto: err.message };
      const delPasajero = Object.keys(err.campos ?? {}).some((k) => k.startsWith('pasajeros'));
      if (delPasajero) {
        setErroresServidor(err.campos);
        setMostrarErrores(true);
        setAviso({ tono: 'peligro', texto: 'Revisa los datos de los pasajeros marcados.' });
        setPaso(3);
      } else if (err.status === 422) {
        setErrorObs(err.campos?.observaciones ?? null);
        setAviso(peligro);
      } else if (err.code === 'CUPO_INSUFICIENTE' || err.code === 'SALIDA_NO_DISPONIBLE') {
        setSalida(null);
        setRecargaSalidas((r) => r + 1);
        setAviso(peligro);
        setPaso(2);
      } else if (err.code === 'CLIENTE_INACTIVO') {
        setCliente(null);
        setAviso(peligro);
        setPaso(1);
      } else {
        setAviso(peligro);
      }
    }
  };

  const avisoPrecarga = (paso === 1 && avisoCliente) || (paso === 2 && avisoSalida) || null;
  const mensaje = aviso ?? (avisoPrecarga ? { tono: 'aviso', texto: avisoPrecarga } : null);
  const puedeSeguir = (paso === 1 && cliente) || (paso === 2 && salida) || paso === 3;

  return (
    <>
      <PageHeader
        titulo="Nueva reserva"
        migas={[{ texto: 'Reservas', a: '/reservas' }, { texto: 'Nueva reserva' }]}
        descripcion="Elige el cliente y la salida, registra a los pasajeros y revisa el total antes de crear."
      />
      <IndicadorPasos paso={paso} />

      <div className="res-asistente">
        <div className="res-asistente__principal">
          <h2 ref={tituloRef} tabIndex={-1} className="res-paso-titulo">
            Paso {paso} de {PASOS.length}: {['Elige el cliente', 'Elige la salida', 'Registra a los pasajeros', 'Revisa y crea la reserva'][paso - 1]}
          </h2>

          {mensaje && <Alert tono={mensaje.tono}>{mensaje.texto}</Alert>}

          {paso === 1 && <PasoCliente cliente={cliente} alElegir={(c) => { setCliente(c); setAviso(null); }} alRegistrar={() => setModalCliente(true)} />}
          {paso === 2 && <PasoSalida salida={salida} alElegir={elegirSalida} recarga={recargaSalidas} />}
          {paso === 3 && (
            <PasajerosEditor
              valor={pasajeros}
              alCambiar={cambiarPasajeros}
              precioPersona={precio}
              maximo={maximo}
              motivoMaximo={motivoMaximo}
              cliente={cliente}
              errores={{ ...erroresServidor, ...(errorLista ? { _lista: errorLista } : {}) }}
              mostrarErrores={mostrarErrores}
            />
          )}
          {paso === 4 && (
            <div className="res-revision">
              <dl className="res-datos">
                <div><dt>Cliente</dt><dd>{nombreCompleto(cliente)}<span className="res-datos__aparte">{etiqueta('tipoDocumento', cliente.tipoDocumento)} {cliente.documento}</span></dd></div>
                <div><dt>Paquete</dt><dd>{salida.paquete.nombre}<span className="res-datos__aparte">{salida.paquete.destino}</span></dd></div>
                <div><dt>Salida</dt><dd>{formatearFecha(salida.fechaSalida)}<span className="res-datos__aparte">Regresa el {formatearFecha(salida.fechaRegreso)}</span></dd></div>
                <div><dt>Precio por persona</dt><dd>{formatearSoles(precio)}</dd></div>
              </dl>
              <h3 className="res-revision__titulo">Pasajeros ({pasajeros.length})</h3>
              <ul className="res-revision__pasajeros">
                {pasajeros.map((p) => (
                  <li key={p.clave}>
                    <span>{nombreCompleto(p)}</span>
                    <span className="res-datos__aparte">{etiqueta('tipoDocumento', p.tipoDocumento)} {p.documento}</span>
                  </li>
                ))}
              </ul>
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
                ayuda="Opcional. Visible para todo tu equipo."
              />
              <p className="res-total" aria-live="polite">
                <span className="res-total__etiqueta">Total</span>
                <span className="res-total__valor">{pasajeros.length} × {formatearSoles(precio)} = {formatearSoles(total)}</span>
              </p>
              <p className="res-nota">El total final lo calcula el sistema con el precio vigente del paquete.</p>
            </div>
          )}

          <div className="res-navegacion">
            <Link to="/reservas" className="res-navegacion__salir">Cancelar</Link>
            <div className="res-navegacion__botones">
              {paso > 1 && <Button variante="secundario" onClick={retroceder} disabled={enviando}>Atrás</Button>}
              {paso < 4 && (
                <Button onClick={avanzar} disabled={!puedeSeguir}>
                  Siguiente
                </Button>
              )}
              {paso === 4 && <Button onClick={crear} cargando={enviando} escritura>Crear reserva</Button>}
            </div>
          </div>
        </div>

        <aside className="res-lateral" aria-label="Resumen de la reserva">
          <h2 className="res-lateral__titulo">Tu reserva</h2>
          <dl className="res-lateral__lista">
            <div><dt>Cliente</dt><dd>{cliente ? nombreCompleto(cliente) : 'Sin elegir'}</dd></div>
            <div>
              <dt>Salida</dt>
              <dd>{salida ? `${salida.paquete.nombre}, ${formatearFecha(salida.fechaSalida)}` : 'Sin elegir'}</dd>
            </div>
            <div><dt>Pasajeros</dt><dd>{pasajeros.length}</dd></div>
          </dl>
          <p className="res-lateral__total">
            <span>Total estimado</span>
            <strong>{total ? formatearSoles(total) : '—'}</strong>
          </p>
        </aside>
      </div>

      <ClienteFormModal
        abierto={modalCliente}
        cliente={null}
        alCerrar={() => setModalCliente(false)}
        alGuardar={(c) => {
          setCliente(c);
          setModalCliente(false);
          setAviso(null);
        }}
      />
    </>
  );
}
