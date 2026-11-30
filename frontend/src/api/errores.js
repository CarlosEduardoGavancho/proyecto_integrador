// Error normalizado que reciben páginas y hooks: { status, code, message, details, campos, esRed, cancelado }.
import axios from 'axios';
import { formatearSoles } from '../utils/formato.js';

const BASE_URL_MENSAJE = import.meta.env?.VITE_API_URL || 'http://localhost:3000/api/v1';

const ETIQ = {
  usuarios: 'usuarios activos',
  reservasMes: 'reservas este mes',
  paquetes: 'paquetes activos',
};

// Cada entrada es un texto o una función (details) => texto | null (null = usar el texto del backend).
export const MENSAJES = {
  INVALID_JSON: 'La solicitud enviada no es válida. Recarga la página e intenta de nuevo.',
  BAD_REQUEST: 'La solicitud no es válida.',
  INVALID_ID: 'El identificador de la dirección no es válido.',
  UNAUTHENTICATED: 'Tu sesión terminó. Inicia sesión de nuevo.',
  CREDENCIALES_INVALIDAS: 'Correo o contraseña incorrectos.',
  FORBIDDEN: 'No tienes permiso para esta acción.',
  USUARIO_INACTIVO: 'Tu usuario está desactivado. Pide al administrador de tu agencia que lo active.',
  AGENCIA_INACTIVA: 'Tu agencia está desactivada: solo puedes consultar información.',
  SUSCRIPCION_NO_VIGENTE: 'La suscripción de tu agencia no está vigente: solo puedes consultar información.',
  NOT_FOUND: 'No encontramos el registro; puede que se haya eliminado.',
  PAYLOAD_TOO_LARGE: 'El contenido es demasiado grande. Acorta los textos.',
  VALIDATION_ERROR: 'Revisa los campos marcados.',
  DEMASIADAS_SOLICITUDES: 'Demasiados intentos desde este equipo. Espera 15 minutos e intenta de nuevo.',
  DUPLICADO: 'Ya existe un registro con esos datos (por ejemplo, el mismo documento).',
  EMAIL_DUPLICADO: 'Ese correo ya está registrado en ViajaGest.',
  RUC_DUPLICADO: 'Ya existe una agencia con ese RUC.',
  PLAN_DUPLICADO: 'Ya existe un plan con ese nombre.',
  PLAN_EN_USO: 'El plan tiene suscripciones y no se puede eliminar. Desactívalo en su lugar.',
  PLAN_INACTIVO: 'El plan elegido está inactivo. Elige otro.',
  PLAN_NO_DISPONIBLE: 'El registro público no está disponible ahora. Contacta al administrador de ViajaGest.',
  LIMITE_PLAN: (d) => (d && d.limite !== undefined && d.recurso
    ? `Llegaste al límite de tu plan: ${d.limite} ${ETIQ[d.recurso] ?? d.recurso} (usados: ${d.usados}).`
    : null),
  AUTOGESTION_NO_PERMITIDA: 'No puedes desactivar tu propio usuario ni cambiar tu propio rol.',
  ULTIMO_ADMIN: 'La agencia debe conservar al menos un administrador activo.',
  SUSCRIPCION_ACTIVA_EXISTENTE: 'La agencia ya tiene otra suscripción activa.',
  SUSCRIPCION_EXPIRADA: 'La suscripción ya venció: renuévala en lugar de reactivarla.',
  TRANSICION_INVALIDA: 'Ese cambio de estado no está permitido.',
  TIENE_RELACIONES: 'El registro tiene datos relacionados y no se puede eliminar.',
  TIENE_RESERVAS: 'Tiene reservas asociadas y no se puede eliminar. Desactívalo en su lugar.',
  CUPO_MENOR_OCUPADOS: (d) => (d && d.ocupados !== undefined
    ? `El cupo no puede ser menor que los ${d.ocupados} pasajeros ya reservados.`
    : null),
  SALIDA_NO_DISPONIBLE: 'La salida está cerrada o su paquete está inactivo. Elige otra salida.',
  CUPO_INSUFICIENTE: (d) => (d && d.disponibles !== undefined && d.solicitados !== undefined
    ? `No hay cupo suficiente: quedan ${d.disponibles} y pediste ${d.solicitados}.`
    : null),
  CLIENTE_INACTIVO: 'El cliente está desactivado. Actívalo antes de reservar.',
  ADELANTO_INSUFICIENTE: (d) => (d && d.adelantoMinimo !== undefined && d.pagado !== undefined
    ? `Para confirmar se necesita al menos ${formatearSoles(d.adelantoMinimo)} pagado (van ${formatearSoles(d.pagado)}).`
    : null),
  PAGO_EXCEDE_TOTAL: (d) => (d && d.saldo !== undefined
    ? `El pago supera el saldo pendiente de ${formatearSoles(d.saldo)}.`
    : null),
  RESERVA_CANCELADA: 'La reserva está cancelada: no admite pagos.',
  SALDO_PENDIENTE: (d) => (d && d.saldo !== undefined
    ? `No se puede completar: queda un saldo de ${formatearSoles(d.saldo)}.`
    : null),
  RESERVA_NO_EDITABLE: 'Solo se editan o eliminan reservas pendientes y sin pagos. Cancélala en su lugar.',
  TOTAL_MENOR_PAGADO: (d) => (d && d.total !== undefined && d.pagado !== undefined
    ? `Con esos pasajeros el total (${formatearSoles(d.total)}) queda por debajo de lo ya pagado (${formatearSoles(d.pagado)}).`
    : null),
  CONFLICTO_CONCURRENCIA: 'Otra operación modificó estos datos al mismo tiempo. Intenta de nuevo.',
  INTERNAL_ERROR: 'Error interno del servidor. Intenta de nuevo en unos minutos.',
};

const GENERICOS = {
  400: 'La solicitud no es válida',
  403: 'No tienes permiso para esta acción',
  404: 'No encontramos lo que buscas; puede que ya no exista',
  409: 'La operación entra en conflicto con el estado actual',
  500: 'Error interno del servidor; intenta de nuevo',
};

// "pasajeros[0].documento" -> "pasajeros.0.documento"; vacío -> "_general".
export function normalizarCampo(campo) {
  if (campo === undefined || campo === null) return '_general';
  const limpio = String(campo)
    .replace(/\[(\d+)\]/g, '.$1')
    .replace(/\["?([^\]"]+)"?\]/g, '.$1')
    .replace(/^\./, '')
    .trim();
  return limpio === '' ? '_general' : limpio;
}

function construirCampos(details) {
  if (!Array.isArray(details)) return {};
  const campos = {};
  for (const d of details) {
    if (!d || typeof d.mensaje !== 'string') continue;
    const clave = normalizarCampo(d.campo);
    if (campos[clave] === undefined) campos[clave] = d.mensaje;
  }
  return campos;
}

function mensajeDe(code, status, details, mensajeBackend) {
  const entrada = code ? MENSAJES[code] : undefined;
  if (typeof entrada === 'string') return entrada;
  if (typeof entrada === 'function') {
    const texto = entrada(details);
    if (texto) return texto;
  }
  if (mensajeBackend) return mensajeBackend;
  if (status === 401) return MENSAJES.UNAUTHENTICATED;
  return GENERICOS[status] ?? (status >= 500 ? GENERICOS[500] : 'No se pudo completar la operación');
}

export function normalizarError(e) {
  if (e && e.normalizado) return e;

  if (axios.isCancel(e) || (e && e.code === 'ERR_CANCELED')) {
    return {
      normalizado: true, status: 0, code: 'CANCELADO', message: '', details: undefined,
      campos: {}, esRed: false, cancelado: true,
    };
  }

  const respuesta = e && e.response;
  if (!respuesta) {
    const timeout = e && e.code === 'ECONNABORTED';
    return {
      normalizado: true,
      status: 0,
      code: timeout ? 'TIMEOUT' : 'RED',
      message: timeout
        ? 'El servidor tardó demasiado en responder. Intenta de nuevo.'
        : `No se pudo conectar con el servidor. Revisa que la API esté encendida en ${BASE_URL_MENSAJE}.`,
      details: undefined,
      campos: {},
      esRed: true,
      cancelado: false,
    };
  }

  const status = respuesta.status;
  const cuerpo = respuesta.data && typeof respuesta.data === 'object' ? respuesta.data.error : undefined;
  const code = cuerpo && cuerpo.code ? cuerpo.code : undefined;
  const details = cuerpo ? cuerpo.details : undefined;

  return {
    normalizado: true,
    status,
    code: code ?? `HTTP_${status}`,
    message: mensajeDe(code, status, details, cuerpo && cuerpo.message),
    details,
    campos: status === 422 ? construirCampos(details) : {},
    esRed: false,
    cancelado: false,
  };
}
