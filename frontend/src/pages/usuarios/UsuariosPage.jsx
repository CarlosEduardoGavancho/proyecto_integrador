import { useState } from 'react';
import { Button } from '../../components/ui/Button.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { FiltrosBar } from '../../components/ui/FiltrosBar.jsx';
import { ListaEstado } from '../../components/ui/ListaEstado.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { SearchInput } from '../../components/ui/SearchInput.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Spinner } from '../../components/ui/Spinner.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useMutacion } from '../../hooks/useMutacion.js';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { actualizarUsuario, listarUsuarios } from '../../services/usuariosService.js';
import { ROLES } from '../../utils/estados.js';
import { UsuarioFormModal } from './UsuarioFormModal.jsx';
import './usuarios.css';

const FILTROS = { q: '', rol: '', activo: '' };
const OPCIONES_ROL = ROLES.filter((r) => r.valor !== 'SUPER_ADMIN');
const OPCIONES_ESTADO = [
  { valor: 'true', texto: 'Activos' },
  { valor: 'false', texto: 'Inactivos' },
];
const COLUMNAS_SKELETON = 5;

export default function UsuariosPage() {
  useTituloPagina('Usuarios');
  const { usuario: yo } = useAuth();
  const { notificar } = useToast();
  const lista = usePaginatedList(listarUsuarios, { filtrosPorDefecto: FILTROS });
  const [modal, setModal] = useState(null); // { id: number | null }
  const [cambio, setCambio] = useState(null); // { usuario, activo }
  const mutacion = useMutacion((id, activo) => actualizarUsuario(id, { activo }));

  const cerrarCambio = () => {
    setCambio(null);
    mutacion.limpiarError();
  };

  const confirmarCambio = async () => {
    try {
      const { aviso } = await mutacion.ejecutar(cambio.usuario.id, cambio.activo);
      if (aviso) notificar({ tipo: 'info', mensaje: aviso });
      notificar({ tipo: 'exito', mensaje: cambio.activo ? 'Usuario activado' : 'Usuario desactivado' });
      setCambio(null);
      lista.recargar();
    } catch {
      // El error queda en mutacion.error y se muestra dentro del diálogo.
    }
  };

  const columnas = [
    {
      clave: 'nombre',
      titulo: 'Nombre',
      render: (u) => (
        <span className="vg-celda-doble">
          <span className="vg-celda-doble__principal">
            {u.nombre}
            {u.id === yo?.id && <span className="usu-propio"> (tú)</span>}
          </span>
        </span>
      ),
    },
    { clave: 'email', titulo: 'Correo', render: (u) => <span className="usu-correo">{u.email}</span> },
    { clave: 'rol', titulo: 'Rol', render: (u) => <StatusBadge dominio="rol" valor={u.rol} /> },
    { clave: 'activo', titulo: 'Estado', render: (u) => <StatusBadge dominio="activo" valor={u.activo} /> },
    {
      clave: 'acciones',
      titulo: 'Acciones',
      render: (u) => {
        const propio = u.id === yo?.id;
        return (
          <span className="usu-acciones">
            <Button variante="secundario" tamano="sm" escritura onClick={() => setModal({ id: u.id })} aria-label={`Editar a ${u.nombre}`}>
              Editar
            </Button>
            {u.activo ? (
              <Button
                variante="secundario"
                tamano="sm"
                escritura
                disabled={propio}
                title={propio ? 'No puedes desactivarte' : undefined}
                onClick={() => setCambio({ usuario: u, activo: false })}
                aria-label={`Desactivar a ${u.nombre}`}
              >
                Desactivar
              </Button>
            ) : (
              <Button variante="secundario" tamano="sm" escritura onClick={() => setCambio({ usuario: u, activo: true })} aria-label={`Activar a ${u.nombre}`}>
                Activar
              </Button>
            )}
          </span>
        );
      },
    },
  ];

  const nuevo = (
    <Button escritura icono="mas" onClick={() => setModal({ id: null })}>Nuevo usuario</Button>
  );

  return (
    <>
      <PageHeader
        titulo="Usuarios"
        descripcion="Las personas de tu agencia que pueden entrar a ViajaGest. Los usuarios no se eliminan: se desactivan."
        acciones={(
          <>
            {lista.loading && !lista.primeraCarga && <Spinner tamano="sm" etiqueta="Actualizando usuarios" />}
            {nuevo}
          </>
        )}
      />
      <FiltrosBar hayFiltros={lista.hayFiltros} alLimpiar={lista.limpiarFiltros}>
        <SearchInput
          valor={lista.filtros.q}
          alCambiar={(v) => lista.setFiltro('q', v)}
          etiqueta="Buscar"
          placeholder="Nombre o correo"
        />
        <Select etiqueta="Rol" nombre="rol" valor={lista.filtros.rol} alCambiar={lista.setFiltro} opciones={OPCIONES_ROL} vacio="Todos" />
        <Select etiqueta="Estado" nombre="activo" valor={lista.filtros.activo} alCambiar={lista.setFiltro} opciones={OPCIONES_ESTADO} vacio="Todos" />
      </FiltrosBar>

      <ListaEstado
        cargando={lista.primeraCarga}
        error={lista.error && lista.items.length === 0 ? lista.error : null}
        vacio={!lista.loading && lista.items.length === 0}
        alReintentar={lista.recargar}
        skeleton={5}
        columnas={COLUMNAS_SKELETON}
        vacioProps={
          lista.hayFiltros
            ? {
              titulo: 'Ningún resultado con estos filtros',
              descripcion: 'Prueba con otra búsqueda o quita algún filtro.',
              accion: <Button variante="secundario" onClick={lista.limpiarFiltros}>Limpiar filtros</Button>,
            }
            : {
              titulo: 'Aún no hay usuarios',
              descripcion: 'Crea el primer usuario para que tu equipo pueda entrar.',
              accion: nuevo,
            }
        }
      >
        <DataTable
          titulo="Usuarios de la agencia"
          columnas={columnas}
          filas={lista.items}
          claveFila={(u) => u.id}
          cargando={lista.loading && !lista.primeraCarga}
        />
        <Pagination meta={lista.meta} alCambiarPagina={lista.setPagina} alCambiarLimite={lista.setLimite} />
      </ListaEstado>

      <UsuarioFormModal
        abierto={modal !== null}
        id={modal ? modal.id : null}
        alCerrar={() => setModal(null)}
        alGuardar={() => {
          setModal(null);
          lista.recargar();
        }}
      />

      <ConfirmDialog
        abierto={cambio !== null}
        titulo={cambio?.activo ? 'Activar usuario' : 'Desactivar usuario'}
        mensaje={
          cambio?.activo
            ? `${cambio?.usuario.nombre} volverá a poder iniciar sesión y ocupará una plaza de tu plan.`
            : `${cambio?.usuario.nombre} no podrá iniciar sesión. Se cerrarán sus sesiones abiertas.`
        }
        textoConfirmar={cambio?.activo ? 'Activar usuario' : 'Desactivar usuario'}
        variante={cambio?.activo ? 'normal' : 'peligro'}
        cargando={mutacion.enviando}
        error={mutacion.error}
        alConfirmar={confirmarCambio}
        alCerrar={cerrarCambio}
      />
    </>
  );
}
