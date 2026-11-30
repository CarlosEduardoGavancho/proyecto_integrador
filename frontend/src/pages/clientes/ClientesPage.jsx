import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Button, ConfirmDialog, DataTable, FiltrosBar, ListaEstado, PageHeader, Pagination, SearchInput, Select, StatusBadge,
} from '../../components/ui/index.js';
import { ClienteFormModal } from '../../components/clientes/ClienteFormModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { puede } from '../../routes/permisos.js';
import { actualizarCliente, eliminarCliente, listarClientes } from '../../services/clientesService.js';
import { etiqueta } from '../../utils/estados.js';
import './clientes.css';

const FILTROS = { q: '', activo: '' };
const OPCIONES_ACTIVO = [
  { valor: 'true', texto: 'Activos' },
  { valor: 'false', texto: 'Inactivos' },
];
const nombreDe = (c) => `${c.apellidos}, ${c.nombres}`;

export default function ClientesPage() {
  useTituloPagina('Clientes');
  const navigate = useNavigate();
  const { rol } = useAuth();
  const toast = useToast();
  const puedeEliminar = puede(rol, 'clientes.eliminar');

  const lista = usePaginatedList(listarClientes, { filtrosPorDefecto: FILTROS });
  const { items, meta, loading, primeraCarga, error, filtros, setFiltro, limpiarFiltros, hayFiltros, setPagina, setLimite, recargar } = lista;

  const [formAbierto, setFormAbierto] = useState(false);
  const [enEdicion, setEnEdicion] = useState(null);
  const [cambiandoId, setCambiandoId] = useState(null);
  const [porEliminar, setPorEliminar] = useState(null);
  const eliminacion = useMutacion(eliminarCliente);
  const desactivacion = useMutacion((id) => actualizarCliente(id, { activo: false }));

  const abrirNuevo = () => {
    setEnEdicion(null);
    setFormAbierto(true);
  };
  const abrirEdicion = (cliente) => {
    setEnEdicion(cliente);
    setFormAbierto(true);
  };
  const cerrarForm = () => setFormAbierto(false);
  const alGuardar = () => {
    setFormAbierto(false);
    recargar();
  };

  async function alternarActivo(cliente) {
    setCambiandoId(cliente.id);
    try {
      await actualizarCliente(cliente.id, { activo: !cliente.activo });
      toast.exito(cliente.activo ? 'Cliente desactivado' : 'Cliente activado');
      recargar();
    } catch (err) {
      toast.error(err.message ?? 'No se pudo cambiar el estado del cliente');
    } finally {
      setCambiandoId(null);
    }
  }

  const abrirEliminar = (cliente) => {
    eliminacion.limpiarError();
    desactivacion.limpiarError();
    setPorEliminar(cliente);
  };
  const cerrarEliminar = () => {
    if (eliminacion.enviando || desactivacion.enviando) return;
    setPorEliminar(null);
  };

  async function confirmarEliminar() {
    try {
      await eliminacion.ejecutar(porEliminar.id);
      toast.exito('Cliente eliminado');
      setPorEliminar(null);
      recargar();
    } catch {
      // El error queda en eliminacion.error y se muestra dentro del diálogo.
    }
  }

  async function desactivarEnLugar() {
    try {
      await desactivacion.ejecutar(porEliminar.id);
      toast.exito('Cliente desactivado');
      setPorEliminar(null);
      recargar();
    } catch {
      // El error queda en desactivacion.error.
    }
  }

  const errorDialogo = eliminacion.error ?? desactivacion.error;
  const ofrecerDesactivar = eliminacion.error?.code === 'TIENE_RESERVAS' && porEliminar?.activo;

  const columnas = [
    {
      clave: 'nombre',
      titulo: 'Nombre',
      render: (c) => (
        <Link to={`/clientes/${c.id}`} className="vg-celda-doble">
          <span className="vg-celda-doble__principal">{nombreDe(c)}</span>
        </Link>
      ),
    },
    {
      clave: 'documento',
      titulo: 'Documento',
      render: (c) => (
        <span className="cli-documento">
          <span className="cli-documento__numero">{c.documento}</span>
          <span className="cli-documento__tipo">{etiqueta('tipoDocumento', c.tipoDocumento)}</span>
        </span>
      ),
    },
    {
      clave: 'email',
      titulo: 'Correo',
      render: (c) => (c.email ? <span className="cli-email">{c.email}</span> : <span className="cli-tenue">—</span>),
    },
    {
      clave: 'telefono',
      titulo: 'Teléfono',
      render: (c) => c.telefono ?? <span className="cli-tenue">—</span>,
    },
    { clave: 'activo', titulo: 'Estado', render: (c) => <StatusBadge dominio="activo" valor={c.activo} /> },
    {
      clave: 'acciones',
      titulo: 'Acciones',
      render: (c) => (
        <div className="cli-acciones">
          <Button variante="fantasma" tamano="sm" escritura onClick={() => abrirEdicion(c)} aria-label={`Editar a ${nombreDe(c)}`}>
            Editar
          </Button>
          <Button
            variante="fantasma"
            tamano="sm"
            escritura
            cargando={cambiandoId === c.id}
            onClick={() => alternarActivo(c)}
            aria-label={`${c.activo ? 'Desactivar' : 'Activar'} a ${nombreDe(c)}`}
          >
            {c.activo ? 'Desactivar' : 'Activar'}
          </Button>
          {puedeEliminar && (
            <Button
              variante="fantasma"
              tamano="sm"
              escritura
              className="cli-accion--peligro"
              onClick={() => abrirEliminar(c)}
              aria-label={`Eliminar a ${nombreDe(c)}`}
            >
              Eliminar
            </Button>
          )}
        </div>
      ),
    },
  ];

  const vacioProps = hayFiltros
    ? {
      titulo: 'Ningún resultado con estos filtros',
      descripcion: 'Prueba con otro nombre, documento o correo, o quita los filtros.',
      accion: <Button variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Button>,
    }
    : {
      titulo: 'Aún no hay clientes',
      descripcion: 'Registra el primero para poder crear reservas a su nombre.',
      accion: <Button escritura icono="mas" onClick={abrirNuevo}>Nuevo cliente</Button>,
    };

  return (
    <>
      <PageHeader
        titulo="Clientes"
        descripcion="Titulares de las reservas de tu agencia."
        acciones={<Button escritura icono="mas" onClick={abrirNuevo}>Nuevo cliente</Button>}
      />

      <FiltrosBar hayFiltros={hayFiltros} alLimpiar={limpiarFiltros}>
        <SearchInput
          className="cli-filtro-busqueda"
          etiqueta="Buscar cliente"
          placeholder="Nombre, apellido, documento o correo"
          valor={filtros.q}
          alCambiar={(v) => setFiltro('q', v.slice(0, 100))}
        />
        <Select
          className="cli-filtro-estado"
          etiqueta="Estado"
          nombre="activo"
          valor={filtros.activo}
          alCambiar={setFiltro}
          opciones={OPCIONES_ACTIVO}
          vacio="Todos"
        />
      </FiltrosBar>

      <ListaEstado
        cargando={primeraCarga}
        error={error}
        vacio={!loading && items.length === 0}
        alReintentar={recargar}
        columnas={6}
        vacioProps={vacioProps}
      >
        <DataTable
          titulo="Clientes"
          columnas={columnas}
          filas={items}
          claveFila={(c) => c.id}
          alClicFila={(c) => navigate(`/clientes/${c.id}`)}
          cargando={loading && !primeraCarga}
        />
        <Pagination meta={meta} alCambiarPagina={setPagina} alCambiarLimite={setLimite} />
      </ListaEstado>

      <ClienteFormModal abierto={formAbierto} cliente={enEdicion} alCerrar={cerrarForm} alGuardar={alGuardar} />

      <ConfirmDialog
        abierto={Boolean(porEliminar)}
        titulo="Eliminar cliente"
        mensaje={porEliminar ? `Se eliminará a ${nombreDe(porEliminar)} (${porEliminar.documento}). Esta acción no se puede deshacer.` : ''}
        textoConfirmar="Eliminar cliente"
        variante="peligro"
        cargando={eliminacion.enviando || desactivacion.enviando}
        error={errorDialogo}
        alConfirmar={confirmarEliminar}
        alCerrar={cerrarEliminar}
        accionSecundaria={ofrecerDesactivar ? { texto: 'Desactivar cliente', alHacer: desactivarEnLugar } : undefined}
      />
    </>
  );
}
