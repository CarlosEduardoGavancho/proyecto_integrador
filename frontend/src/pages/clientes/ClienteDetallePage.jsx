import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Button, ButtonLink, DataTable, EmptyState, ErrorState, ListaEstado, PageHeader, Pagination, Skeleton, StatusBadge,
} from '../../components/ui/index.js';
import { ClienteFormModal } from '../../components/clientes/ClienteFormModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { actualizarCliente, obtenerCliente } from '../../services/clientesService.js';
import { listarReservas } from '../../services/reservasService.js';
import { etiqueta } from '../../utils/estados.js';
import { formatearFecha, formatearFechaHora } from '../../utils/fechas.js';
import { formatearSoles, nombreCompleto } from '../../utils/formato.js';
import './clientes.css';

const SIN_FILTROS = {};
const ID_NOTA_RESERVA = 'cli-nota-reserva';

function Dato({ titulo, children }) {
  return (
    <div className="cli-ficha__dato">
      <dt>{titulo}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function ReservasDelCliente({ cliente }) {
  const { rol } = useAuth();
  const lista = usePaginatedList(listarReservas, {
    filtrosPorDefecto: SIN_FILTROS,
    extraParams: { clienteId: cliente.id },
  });
  const { items, meta, loading, primeraCarga, error, setPagina, setLimite, recargar } = lista;
  const enlaceNueva = `/reservas/nueva?clienteId=${cliente.id}`;

  const columnas = [
    {
      clave: 'codigo',
      titulo: 'Código',
      render: (r) => <Link to={`/reservas/${r.id}`} className="vg-cifras">{r.codigo}</Link>,
    },
    {
      clave: 'paquete',
      titulo: 'Paquete',
      render: (r) => (
        <span className="vg-celda-doble">
          <span className="vg-celda-doble__principal">{r.salida.paquete.nombre}</span>
          <span className="vg-celda-doble__secundaria">Salida {formatearFecha(r.salida.fechaSalida)}</span>
        </span>
      ),
    },
    { clave: 'cantidadPasajeros', titulo: 'Pasajeros', alinear: 'der' },
    { clave: 'total', titulo: 'Total', alinear: 'der', render: (r) => formatearSoles(r.total) },
    { clave: 'saldo', titulo: 'Saldo', alinear: 'der', render: (r) => formatearSoles(r.saldo) },
    { clave: 'estado', titulo: 'Estado', render: (r) => <StatusBadge dominio="reserva" valor={r.estado} /> },
  ];

  return (
    <section className="cli-panel" aria-labelledby="cli-reservas-titulo">
      <div className="cli-panel__cabecera">
        <h2 id="cli-reservas-titulo">Reservas del cliente</h2>
        {rol === 'AGENTE' && (
          <p className="cli-panel__ayuda">Como agente, aquí ves solo las reservas que registraste tú.</p>
        )}
      </div>
      <ListaEstado
        cargando={primeraCarga}
        error={error}
        vacio={!loading && items.length === 0}
        alReintentar={recargar}
        columnas={6}
        vacioProps={{
          titulo: 'Este cliente aún no tiene reservas',
          descripcion: cliente.activo ? 'Crea la primera para reservar cupo en una salida.' : 'Activa al cliente para poder crearle reservas.',
          accion: cliente.activo ? <ButtonLink to={enlaceNueva} escritura icono="mas">Nueva reserva</ButtonLink> : undefined,
        }}
      >
        <div className="cli-reservas-lista">
          <DataTable
            titulo="Reservas del cliente"
            columnas={columnas}
            filas={items}
            claveFila={(r) => r.id}
            cargando={loading && !primeraCarga}
          />
          <Pagination meta={meta} alCambiarPagina={setPagina} alCambiarLimite={setLimite} />
        </div>
      </ListaEstado>
    </section>
  );
}

export default function ClienteDetallePage() {
  const { id } = useParams();
  const toast = useToast();
  const { data, loading, error, recargar, setData } = useFetch((signal) => obtenerCliente(id, { signal }), [id]);
  const cliente = data && String(data.id) === String(id) ? data : null;
  useTituloPagina(cliente ? nombreCompleto(cliente) : 'Cliente');

  const [editando, setEditando] = useState(false);
  const [cambiando, setCambiando] = useState(false);

  async function alternarActivo() {
    setCambiando(true);
    try {
      const actualizado = await actualizarCliente(cliente.id, { activo: !cliente.activo });
      setData(actualizado);
      toast.exito(cliente.activo ? 'Cliente desactivado' : 'Cliente activado');
    } catch (err) {
      toast.error(err.message ?? 'No se pudo cambiar el estado del cliente');
    } finally {
      setCambiando(false);
    }
  }

  if (!cliente && error) {
    if (error.status === 404) {
      return (
        <>
          <PageHeader titulo="Cliente no encontrado" migas={[{ texto: 'Clientes', a: '/clientes' }, { texto: 'Cliente' }]} />
          <EmptyState
            titulo="No encontramos a este cliente"
            descripcion="Puede que se haya eliminado o que el enlace no sea correcto."
            accion={<ButtonLink to="/clientes" variante="secundario">Volver a Clientes</ButtonLink>}
          />
        </>
      );
    }
    return (
      <>
        <PageHeader titulo="Cliente" migas={[{ texto: 'Clientes', a: '/clientes' }, { texto: 'Cliente' }]} />
        <ErrorState error={error} alReintentar={recargar} />
      </>
    );
  }

  if (!cliente) {
    return (
      <>
        <PageHeader titulo="Cliente" migas={[{ texto: 'Clientes', a: '/clientes' }, { texto: 'Cargando' }]} />
        <Skeleton filas={3} columnas={3} variante="tarjetas" />
        {loading && <span className="vg-sr-only" role="status">Cargando cliente</span>}
      </>
    );
  }

  const nombre = nombreCompleto(cliente);

  return (
    <>
      <PageHeader
        titulo={nombre}
        migas={[{ texto: 'Clientes', a: '/clientes' }, { texto: nombre }]}
        acciones={(
          <>
            <Button variante="secundario" escritura onClick={() => setEditando(true)}>Editar</Button>
            <Button variante="secundario" escritura cargando={cambiando} onClick={alternarActivo}>
              {cliente.activo ? 'Desactivar' : 'Activar'}
            </Button>
            {cliente.activo ? (
              <ButtonLink to={`/reservas/nueva?clienteId=${cliente.id}`} escritura icono="mas">Nueva reserva</ButtonLink>
            ) : (
              <Button disabled aria-describedby={ID_NOTA_RESERVA} title="El cliente está desactivado">Nueva reserva</Button>
            )}
          </>
        )}
      />

      <div className="cli-detalle">
        <section className="cli-panel" aria-labelledby="cli-datos-titulo">
          <div className="cli-panel__cabecera">
            <h2 id="cli-datos-titulo">Datos del cliente</h2>
            <StatusBadge dominio="activo" valor={cliente.activo} />
          </div>
          <dl className="cli-ficha">
            <Dato titulo={etiqueta('tipoDocumento', cliente.tipoDocumento)}>
              <span className="vg-cifras">{cliente.documento}</span>
            </Dato>
            <Dato titulo="Nombres">{cliente.nombres}</Dato>
            <Dato titulo="Apellidos">{cliente.apellidos}</Dato>
            <Dato titulo="Correo electrónico">
              {cliente.email ? <a href={`mailto:${cliente.email}`}>{cliente.email}</a> : <span className="cli-tenue">—</span>}
            </Dato>
            <Dato titulo="Teléfono">{cliente.telefono ?? <span className="cli-tenue">—</span>}</Dato>
            <Dato titulo="Registrado">{formatearFechaHora(cliente.createdAt)}</Dato>
          </dl>
          {!cliente.activo && (
            <p id={ID_NOTA_RESERVA} className="cli-reservar-nota">
              El cliente está desactivado: actívalo para crearle reservas.
            </p>
          )}
        </section>

        <ReservasDelCliente cliente={cliente} />
      </div>

      <ClienteFormModal
        abierto={editando}
        cliente={cliente}
        alCerrar={() => setEditando(false)}
        alGuardar={(guardado) => {
          setData(guardado);
          setEditando(false);
        }}
      />
    </>
  );
}
