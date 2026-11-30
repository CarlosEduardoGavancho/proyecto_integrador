import { useEffect, useRef, useState } from 'react';
import {
  Button, FiltrosBar, Input, ListaEstado, PageHeader, Pagination, Select,
} from '../../components/ui/index.js';
import { SalidaFormModal } from './SalidaFormModal.jsx';
import { SalidasTabla } from './SalidasTabla.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { usePaginatedList } from '../../hooks/usePaginatedList.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { puede } from '../../routes/permisos.js';
import { listarPaquetes } from '../../services/paquetesService.js';
import { listarSalidas } from '../../services/salidasService.js';
import { ESTADOS_SALIDA } from '../../utils/estados.js';
import './salidas.css';

const FILTROS = { estado: '', desde: '', hasta: '', conCupo: '', paqueteId: '' };
const OPCIONES_CUPO = [
  { valor: 'true', texto: 'Con cupo' },
  { valor: 'false', texto: 'Sin cupo' },
];

export default function SalidasPage() {
  useTituloPagina('Salidas');
  const { rol } = useAuth();
  const esAdmin = puede(rol, 'salidas.escribir');

  const lista = usePaginatedList(listarSalidas, { filtrosPorDefecto: FILTROS });
  const { items, meta, loading, primeraCarga, error, filtros, setFiltro, setFiltros, limpiarFiltros, hayFiltros, setPagina, setLimite, recargar } = lista;

  // Opciones del filtro de paquete (si falla, el filtro queda con «Todos» y el resto de la pantalla sigue funcionando).
  const paquetes = useFetch((signal) => listarPaquetes({ limit: 100 }, { signal }), []);
  const opcionesPaquete = (paquetes.data?.items ?? []).map((p) => ({ valor: String(p.id), texto: p.nombre }));

  // Fechas: el valor escrito vive aquí; solo se lleva a la URL (y se pide) cuando desde ≤ hasta.
  const [fechas, setFechas] = useState({ desde: filtros.desde, hasta: filtros.hasta });
  const comprometidas = useRef({ desde: filtros.desde, hasta: filtros.hasta });
  const errorRango = fechas.desde && fechas.hasta && fechas.desde > fechas.hasta
    ? 'La fecha final no puede ser anterior a la inicial'
    : null;

  useEffect(() => {
    // Cambio externo de la URL (p. ej. «Limpiar filtros» o «atrás»): los campos lo reflejan.
    if (comprometidas.current.desde === filtros.desde && comprometidas.current.hasta === filtros.hasta) return;
    comprometidas.current = { desde: filtros.desde, hasta: filtros.hasta };
    setFechas({ desde: filtros.desde, hasta: filtros.hasta });
  }, [filtros.desde, filtros.hasta]);

  function cambiarFecha(nombre, valor) {
    const siguiente = { ...fechas, [nombre]: valor };
    setFechas(siguiente);
    if (siguiente.desde && siguiente.hasta && siguiente.desde > siguiente.hasta) return;
    comprometidas.current = siguiente;
    setFiltros({ desde: siguiente.desde, hasta: siguiente.hasta });
  }

  const [formAbierto, setFormAbierto] = useState(false);

  const vacioProps = hayFiltros
    ? {
      titulo: 'Ningún resultado con estos filtros',
      descripcion: 'Prueba con otras fechas u otro paquete, o quita los filtros.',
      accion: <Button variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Button>,
    }
    : {
      titulo: 'Aún no hay salidas',
      descripcion: esAdmin
        ? 'Programa la primera para abrir cupos en uno de tus paquetes.'
        : 'El administrador de tu agencia aún no ha programado salidas.',
      accion: esAdmin ? <Button escritura icono="mas" onClick={() => setFormAbierto(true)}>Nueva salida</Button> : undefined,
    };

  return (
    <>
      <PageHeader
        titulo="Salidas"
        descripcion="Fechas de viaje de cada paquete y el cupo que queda."
        acciones={esAdmin ? <Button escritura icono="mas" onClick={() => setFormAbierto(true)}>Nueva salida</Button> : undefined}
      />

      <FiltrosBar hayFiltros={hayFiltros} alLimpiar={limpiarFiltros}>
        <Select
          className="sal-filtro-paquete"
          etiqueta="Paquete"
          nombre="paqueteId"
          valor={filtros.paqueteId}
          alCambiar={setFiltro}
          opciones={opcionesPaquete}
          vacio="Todos"
        />
        <Select
          className="sal-filtro-corto"
          etiqueta="Estado"
          nombre="estado"
          valor={filtros.estado}
          alCambiar={setFiltro}
          opciones={ESTADOS_SALIDA}
          vacio="Todos"
        />
        <Select
          className="sal-filtro-corto"
          etiqueta="Cupo"
          nombre="conCupo"
          valor={filtros.conCupo}
          alCambiar={setFiltro}
          opciones={OPCIONES_CUPO}
          vacio="Todas"
        />
        <Input
          className="sal-filtro-fecha"
          etiqueta="Salidas desde"
          nombre="desde"
          type="date"
          valor={fechas.desde}
          alCambiar={cambiarFecha}
        />
        <Input
          className="sal-filtro-fecha"
          etiqueta="Salidas hasta"
          nombre="hasta"
          type="date"
          valor={fechas.hasta}
          alCambiar={cambiarFecha}
          error={errorRango}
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
        <SalidasTabla salidas={items} titulo="Salidas" cargando={loading && !primeraCarga} alCambio={recargar} />
        <Pagination meta={meta} alCambiarPagina={setPagina} alCambiarLimite={setLimite} />
      </ListaEstado>

      <SalidaFormModal
        abierto={formAbierto}
        alCerrar={() => setFormAbierto(false)}
        alGuardar={() => {
          setFormAbierto(false);
          recargar();
        }}
      />
    </>
  );
}
