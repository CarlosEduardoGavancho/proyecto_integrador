import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button, ButtonLink } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Spinner } from '../../components/ui/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { crearAgencia } from '../../services/agenciasService.js';
import { listarPlanes } from '../../services/planesService.js';
import { formatearLimite, formatearSoles } from '../../utils/formato.js';
import { email as validarEmail, entero, largoMax, passwordNueva, requerido, ruc } from '../../utils/validacion.js';
import './agencias.css';

const INICIAL = {
  'agencia.nombre': '',
  'agencia.ruc': '',
  'agencia.email': '',
  'agencia.telefono': '',
  'admin.nombre': '',
  'admin.email': '',
  'admin.password': '',
  'suscripcion.planId': '',
  'suscripcion.dias': '30',
};

const CONFLICTOS = {
  RUC_DUPLICADO: 'agencia.ruc',
  EMAIL_DUPLICADO: 'admin.email',
  PLAN_INACTIVO: 'suscripcion.planId',
};

function validar(v) {
  return {
    'agencia.nombre': requerido(v['agencia.nombre'], 'Escribe el nombre de la agencia') || largoMax(v['agencia.nombre'], 120),
    'agencia.ruc': ruc(v['agencia.ruc']),
    'agencia.email': requerido(v['agencia.email'], 'Escribe el correo de la agencia') || validarEmail(v['agencia.email']),
    'agencia.telefono': largoMax(v['agencia.telefono'], 20),
    'admin.nombre': requerido(v['admin.nombre'], 'Escribe el nombre del administrador') || largoMax(v['admin.nombre'], 120),
    'admin.email': requerido(v['admin.email'], 'Escribe el correo del administrador') || validarEmail(v['admin.email']),
    'admin.password': passwordNueva(v['admin.password']),
    'suscripcion.planId': v['suscripcion.planId'] ? null : 'Elige un plan',
    'suscripcion.dias': entero(v['suscripcion.dias'], 1, 366),
  };
}

const textoPlan = (p) => `${p.nombre}, ${formatearSoles(p.precioMensual)} al mes`;

export default function AgenciaNuevaPage() {
  useTituloPagina('Nueva agencia');
  const navigate = useNavigate();
  const { notificar } = useToast();
  const planes = useFetch((signal) => listarPlanes({ activo: true, limit: 100 }, { signal }), []);
  const { valores, errores, setValor, validarTodo, aplicarErrorApi } = useFormulario(INICIAL, validar);
  const { ejecutar, enviando } = useMutacion(crearAgencia);
  const [mensajeGeneral, setMensajeGeneral] = useState(null);
  const [verPassword, setVerPassword] = useState(false);

  const lista = planes.data ? planes.data.items : [];
  const planElegido = lista.find((p) => String(p.id) === valores['suscripcion.planId']);

  const enviar = async (e) => {
    e.preventDefault();
    setMensajeGeneral(null);
    if (!validarTodo()) return;
    const agencia = {
      nombre: valores['agencia.nombre'].trim(),
      ruc: valores['agencia.ruc'].trim(),
      email: valores['agencia.email'].trim(),
    };
    const telefono = valores['agencia.telefono'].trim();
    if (telefono) agencia.telefono = telefono;
    const cuerpo = {
      agencia,
      admin: {
        nombre: valores['admin.nombre'].trim(),
        email: valores['admin.email'].trim(),
        password: valores['admin.password'],
      },
      suscripcion: {
        planId: Number(valores['suscripcion.planId']),
        dias: Number(valores['suscripcion.dias']),
      },
    };
    try {
      const creada = await ejecutar(cuerpo);
      notificar({ tipo: 'exito', mensaje: 'Agencia creada' });
      navigate(`/plataforma/agencias/${creada.agencia.id}`);
    } catch (err) {
      setMensajeGeneral(aplicarErrorApi(err, CONFLICTOS));
    }
  };

  const campo = (nombre, etiqueta, extra = {}) => (
    <Input etiqueta={etiqueta} nombre={nombre} valor={valores[nombre]} alCambiar={setValor} error={errores[nombre]} {...extra} />
  );

  let cuerpo;
  if (planes.error && !planes.data) {
    cuerpo = <ErrorState error={planes.error} alReintentar={planes.recargar} titulo="No pudimos cargar los planes" />;
  } else if (!planes.data) {
    cuerpo = <Spinner etiqueta="Cargando planes" />;
  } else if (lista.length === 0) {
    cuerpo = (
      <EmptyState
        titulo="No hay planes activos"
        descripcion="Una agencia necesita un plan para empezar. Crea o activa un plan primero."
        accion={<ButtonLink to="/plataforma/planes" variante="secundario">Ir a Planes</ButtonLink>}
      />
    );
  } else {
    cuerpo = (
      <form className="age-formulario age-formulario--ancho" onSubmit={enviar} noValidate>
        {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}

        <fieldset className="age-grupo">
          <legend className="age-grupo__titulo">Agencia</legend>
          <div className="age-rejilla">
            {campo('agencia.nombre', 'Nombre de la agencia', { requerido: true, maxLength: 120 })}
            {campo('agencia.ruc', 'RUC', { requerido: true, inputMode: 'numeric', maxLength: 11, ayuda: '11 dígitos' })}
            {campo('agencia.email', 'Correo de la agencia', { requerido: true, type: 'email', maxLength: 120 })}
            {campo('agencia.telefono', 'Teléfono', { type: 'tel', maxLength: 20 })}
          </div>
        </fieldset>

        <fieldset className="age-grupo">
          <legend className="age-grupo__titulo">Administrador</legend>
          <div className="age-rejilla">
            {campo('admin.nombre', 'Nombre', { requerido: true, maxLength: 120, autoComplete: 'off' })}
            {campo('admin.email', 'Correo', { requerido: true, type: 'email', maxLength: 120, autoComplete: 'off' })}
            {campo('admin.password', 'Contraseña inicial', {
              requerido: true,
              type: verPassword ? 'text' : 'password',
              autoComplete: 'new-password',
              ayuda: '8 a 72 caracteres, con letras y números',
              sufijo: (
                <Button variante="fantasma" tamano="sm" onClick={() => setVerPassword((v) => !v)} aria-pressed={verPassword}>
                  {verPassword ? 'Ocultar' : 'Mostrar'}
                </Button>
              ),
            })}
          </div>
        </fieldset>

        <fieldset className="age-grupo">
          <legend className="age-grupo__titulo">Suscripción</legend>
          <div className="age-rejilla">
            <Select
              etiqueta="Plan"
              nombre="suscripcion.planId"
              valor={valores['suscripcion.planId']}
              alCambiar={setValor}
              error={errores['suscripcion.planId']}
              opciones={lista.map((p) => ({ valor: String(p.id), texto: textoPlan(p) }))}
              vacio="Elige un plan"
              requerido
            />
            {campo('suscripcion.dias', 'Días de suscripción', { requerido: true, inputMode: 'numeric', maxLength: 3, ayuda: 'Entre 1 y 366 días' })}
          </div>
          {planElegido && (
            <dl className="age-limites" aria-label={`Límites del plan ${planElegido.nombre}`}>
              <div><dt>Usuarios</dt><dd>{formatearLimite(planElegido.maxUsuarios)}</dd></div>
              <div><dt>Reservas al mes</dt><dd>{formatearLimite(planElegido.maxReservasMes)}</dd></div>
              <div><dt>Paquetes</dt><dd>{formatearLimite(planElegido.maxPaquetes)}</dd></div>
            </dl>
          )}
        </fieldset>

        <div className="age-acciones">
          <ButtonLink to="/plataforma/agencias" variante="secundario">Cancelar</ButtonLink>
          <Button type="submit" cargando={enviando}>Crear agencia</Button>
        </div>
      </form>
    );
  }

  return (
    <>
      <PageHeader
        titulo="Nueva agencia"
        descripcion="Registra la agencia, su administrador y el plan con el que empieza."
        migas={[{ texto: 'Agencias', a: '/plataforma/agencias' }, { texto: 'Nueva agencia' }]}
      />
      {cuerpo}
    </>
  );
}
