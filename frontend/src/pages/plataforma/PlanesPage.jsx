import { useState } from 'react';
import { useToast } from '../../context/ToastContext.jsx';
import {
  Button, ConfirmDialog, DataTable, FiltrosBar, ListaEstado, PageHeader, Pagination, Select, StatusBadge,
} from '../../components/ui/index.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { actualizarPlan, eliminarPlan, listarPlanes, obtenerPlan } from '../../services/planesService.js';
import { formatearLimite, formatearNumero, formatearSoles } from '../../utils/formato.js';
import { PlanFormModal } from './PlanFormModal.jsx';
import './plataforma.css';

const FILTROS_POR_DEFECTO = { activo: '' };
const OPCIONES_ESTADO = [
  { valor: 'true', texto: 'Activos' },
  { valor: 'false', texto: 'Inactivos' },
];

function textoAgencias(n) {
  return `${formatearNumero(n)} ${n === 1 ? 'agencia' : 'agencias'} con suscripción activa`;
}

// Diálogo de eliminación. Consulta el plan para mostrar cuántas agencias lo tienen activo; un 409 PLAN_EN_USO
// ofrece desactivarlo en lugar de eliminarlo.
function EliminarPlan({ plan, alCerrar, alTerminar }) {
  const detalle = useFetch((signal) => obtenerPlan(plan.id, { signal }), [plan.id]);
  const eliminar = useMutacion(() => eliminarPlan(plan.id));
  const desactivar = useMutacion(() => actualizarPlan(plan.id, { activo: false }));
  const enUso = eliminar.error?.code === 'PLAN_EN_USO';
  const ocupado = eliminar.enviando || desactivar.enviando;

  const alEliminar = async () => {
    try {
      await eliminar.ejecutar();
      alTerminar(`Plan «${plan.nombre}» eliminado`);
    } catch {
      // El error queda en `eliminar.error` y lo muestra el diálogo.
    }
  };

  const alDesactivar = async () => {
    try {
      await desactivar.ejecutar();
      alTerminar(`Plan «${plan.nombre}» desactivado`);
    } catch {
      // El error queda en `desactivar.error` y lo muestra el diálogo.
    }
  };

  let resumen = null;
  if (detalle.loading) resumen = 'Comprobando las agencias que usan este plan…';
  else if (detalle.data) resumen = textoAgencias(detalle.data.agenciasConSuscripcionActiva);

  return (
    <ConfirmDialog
      abierto
      titulo="Eliminar plan"
      mensaje={(
        <>
          {resumen && <p>{resumen}</p>}
          {detalle.error && <p>{detalle.error.message}</p>}
          <p>Un plan que tuvo suscripciones no se puede eliminar; en ese caso, desactívalo.</p>
        </>
      )}
      textoConfirmar="Eliminar plan"
      variante="peligro"
      cargando={ocupado}
      error={desactivar.error || eliminar.error}
      alConfirmar={alEliminar}
      alCerrar={alCerrar}
      accionSecundaria={enUso && plan.activo
        ? { texto: 'Desactivar plan', alHacer: alDesactivar }
        : undefined}
    />
  );
}

export default function PlanesPage() {
  useTituloPagina('Planes');
  const { notificar } = useToast();
  const lista = usePaginatedList(listarPlanes, { filtrosPorDefecto: FILTROS_POR_DEFECTO, limite: 10 });
  // null: sin formulario. { plan: null } crea; { plan } edita.
  const [formulario, setFormulario] = useState(null);
  const [aEliminar, setAEliminar] = useState(null);

  const alGuardado = (plan) => {
    const editaba = Boolean(formulario?.plan);
    setFormulario(null);
    notificar({ tipo: 'exito', mensaje: editaba ? `Plan «${plan.nombre}» actualizado` : `Plan «${plan.nombre}» creado` });
    lista.recargar();
  };

  const alTerminarEliminar = (mensaje) => {
    setAEliminar(null);
    notificar({ tipo: 'exito', mensaje });
    lista.recargar();
  };

  const abrirAlta = () => setFormulario({ plan: null });

  const columnas = [
    { clave: 'nombre', titulo: 'Nombre' },
    { clave: 'precioMensual', titulo: 'Precio mensual', alinear: 'der', render: (p) => formatearSoles(p.precioMensual) },
    { clave: 'maxUsuarios', titulo: 'Usuarios', alinear: 'der', render: (p) => formatearLimite(p.maxUsuarios) },
    { clave: 'maxReservasMes', titulo: 'Reservas/mes', alinear: 'der', render: (p) => formatearLimite(p.maxReservasMes) },
    { clave: 'maxPaquetes', titulo: 'Paquetes', alinear: 'der', render: (p) => formatearLimite(p.maxPaquetes) },
    { clave: 'activo', titulo: 'Estado', render: (p) => <StatusBadge dominio="activo" valor={p.activo} /> },
    {
      clave: 'acciones',
      titulo: 'Acciones',
      alinear: 'der',
      render: (p) => (
        <div className="pla-acciones">
          <Button variante="secundario" tamano="sm" escritura onClick={() => setFormulario({ plan: p })}>
            Editar
          </Button>
          <Button variante="peligro" tamano="sm" escritura onClick={() => setAEliminar(p)}>
            Eliminar
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        migas={[{ texto: 'Panel de plataforma', a: '/plataforma' }, { texto: 'Planes' }]}
        titulo="Planes"
        descripcion="Precios y límites que se asignan a las agencias."
        acciones={<Button icono="mas" escritura onClick={abrirAlta}>Nuevo plan</Button>}
      />

      <FiltrosBar alLimpiar={lista.limpiarFiltros} hayFiltros={lista.hayFiltros}>
        <Select
          etiqueta="Estado"
          nombre="activo"
          valor={lista.filtros.activo}
          alCambiar={(_, valor) => lista.setFiltro('activo', valor)}
          opciones={OPCIONES_ESTADO}
          vacio="Todos"
          className="pla-filtro"
        />
      </FiltrosBar>

      <ListaEstado
        cargando={lista.primeraCarga}
        error={lista.error}
        alReintentar={lista.recargar}
        vacio={!lista.loading && lista.items.length === 0}
        vacioProps={lista.hayFiltros
          ? {
            titulo: 'Ningún plan coincide con el filtro',
            descripcion: 'Quita el filtro para ver todos los planes.',
            accion: <Button variante="secundario" onClick={lista.limpiarFiltros}>Limpiar filtros</Button>,
          }
          : {
            titulo: 'Aún no hay planes',
            descripcion: 'Crea el primer plan para poder asignarlo a una agencia.',
            accion: <Button escritura icono="mas" onClick={abrirAlta}>Nuevo plan</Button>,
          }}
        skeleton={5}
        columnas={columnas.length}
      >
        <DataTable
          titulo="Planes de suscripción"
          columnas={columnas}
          filas={lista.items}
          claveFila={(p) => p.id}
          cargando={lista.loading && !lista.primeraCarga}
        />
        <Pagination
          meta={lista.meta}
          alCambiarPagina={lista.setPagina}
          alCambiarLimite={lista.setLimite}
        />
      </ListaEstado>

      {formulario && (
        <PlanFormModal
          plan={formulario.plan}
          alCerrar={() => setFormulario(null)}
          alGuardado={alGuardado}
        />
      )}

      {aEliminar && (
        <EliminarPlan
          key={aEliminar.id}
          plan={aEliminar}
          alCerrar={() => setAEliminar(null)}
          alTerminar={alTerminarEliminar}
        />
      )}
    </>
  );
}
