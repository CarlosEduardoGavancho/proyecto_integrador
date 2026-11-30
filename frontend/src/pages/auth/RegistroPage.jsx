import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { formatearFecha } from '../../utils/fechas.js';
import { email, largoMax, passwordNueva, requerido, ruc } from '../../utils/validacion.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import './auth.css';

const INICIAL = {
  'agencia.nombre': '',
  'agencia.ruc': '',
  'agencia.email': '',
  'agencia.telefono': '',
  'admin.nombre': '',
  'admin.email': '',
  'admin.password': '',
  confirmarPassword: '',
};

const CONFLICTOS = {
  RUC_DUPLICADO: 'agencia.ruc',
  EMAIL_DUPLICADO: 'admin.email',
};

const obligatorio = (v, msg) => requerido(v, msg) || null;

function validar(v) {
  return {
    'agencia.nombre': obligatorio(v['agencia.nombre'], 'Escribe el nombre de la agencia') || largoMax(v['agencia.nombre'], 120),
    'agencia.ruc': ruc(v['agencia.ruc']),
    'agencia.email': obligatorio(v['agencia.email'], 'Escribe el correo de la agencia') || email(v['agencia.email']),
    'agencia.telefono': largoMax(v['agencia.telefono'], 20),
    'admin.nombre': obligatorio(v['admin.nombre'], 'Escribe tu nombre') || largoMax(v['admin.nombre'], 120),
    'admin.email': obligatorio(v['admin.email'], 'Escribe tu correo') || email(v['admin.email']),
    'admin.password': passwordNueva(v['admin.password']),
    confirmarPassword: v.confirmarPassword !== v['admin.password'] ? 'Las contraseñas no coinciden' : null,
  };
}

export default function RegistroPage() {
  useTituloPagina('Registrar agencia');
  const { registrar } = useAuth();
  const { notificar } = useToast();
  const { valores, errores, setValor, validarTodo, aplicarErrorApi } = useFormulario(INICIAL, validar);
  const { ejecutar, enviando } = useMutacion(registrar);
  const [mensajeGeneral, setMensajeGeneral] = useState(null);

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
    const admin = {
      nombre: valores['admin.nombre'].trim(),
      email: valores['admin.email'].trim(),
      password: valores['admin.password'],
    };
    try {
      // La sesión queda iniciada; PublicOnlyRoute lleva a /panel.
      const { suscripcion } = await ejecutar({ agencia, admin });
      notificar({
        tipo: 'exito',
        mensaje: `Agencia registrada. Tu suscripción de prueba vence el ${formatearFecha(suscripcion?.fechaFin)}.`,
      });
    } catch (err) {
      setMensajeGeneral(aplicarErrorApi(err, CONFLICTOS));
    }
  };

  const campo = (nombre, etiqueta, extra = {}) => (
    <Input etiqueta={etiqueta} nombre={nombre} valor={valores[nombre]} alCambiar={setValor} error={errores[nombre]} {...extra} />
  );

  return (
    <PublicLayout ancho="lg">
      <h1 className="aut-titulo">Registra tu agencia</h1>
      <form className="aut-formulario" onSubmit={enviar} noValidate>
        {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}
        <fieldset className="aut-grupo">
          <legend className="aut-grupo__titulo">Datos de la agencia</legend>
          <div className="aut-rejilla">
            {campo('agencia.nombre', 'Nombre de la agencia', { requerido: true, maxLength: 120, autoComplete: 'organization' })}
            {campo('agencia.ruc', 'RUC', { requerido: true, inputMode: 'numeric', maxLength: 11, ayuda: '11 dígitos' })}
            {campo('agencia.email', 'Correo de la agencia', { requerido: true, type: 'email', maxLength: 120 })}
            {campo('agencia.telefono', 'Teléfono', { type: 'tel', maxLength: 20, autoComplete: 'tel' })}
          </div>
        </fieldset>
        <fieldset className="aut-grupo">
          <legend className="aut-grupo__titulo">Tu usuario administrador</legend>
          <div className="aut-rejilla">
            {campo('admin.nombre', 'Tu nombre', { requerido: true, maxLength: 120, autoComplete: 'name' })}
            {campo('admin.email', 'Tu correo', { requerido: true, type: 'email', maxLength: 120, autoComplete: 'username' })}
            {campo('admin.password', 'Contraseña', {
              requerido: true,
              type: 'password',
              autoComplete: 'new-password',
              ayuda: '8 a 72 caracteres, con letras y números',
            })}
            {campo('confirmarPassword', 'Repite la contraseña', { requerido: true, type: 'password', autoComplete: 'new-password' })}
          </div>
        </fieldset>
        <Button type="submit" cargando={enviando} className="aut-enviar">Registrar agencia</Button>
      </form>
      <p className="aut-pie">
        ¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link>
      </p>
    </PublicLayout>
  );
}
