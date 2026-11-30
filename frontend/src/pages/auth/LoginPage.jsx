import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { requerido } from '../../utils/validacion.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import './auth.css';

const validar = (v) => ({
  email: requerido(v.email, 'Escribe tu correo'),
  password: requerido(v.password, 'Escribe tu contraseña'),
});

export default function LoginPage() {
  useTituloPagina('Iniciar sesión');
  const location = useLocation();
  const { login } = useAuth();
  const { valores, errores, setValor, validarTodo, aplicarErrorApi } = useFormulario({ email: '', password: '' }, validar);
  const { ejecutar, enviando } = useMutacion((email, password) => login(email, password));
  const [mensajeGeneral, setMensajeGeneral] = useState(null);
  const [verPassword, setVerPassword] = useState(false);
  const aviso = location.state?.aviso;

  const enviar = async (e) => {
    e.preventDefault();
    setMensajeGeneral(null);
    if (!validarTodo()) return;
    try {
      // Al autenticarse, PublicOnlyRoute lleva a la ruta pendiente o a la de inicio.
      await ejecutar(valores.email.trim(), valores.password);
    } catch (err) {
      setMensajeGeneral(aplicarErrorApi(err));
    }
  };

  return (
    <PublicLayout>
      <h1 className="aut-titulo">Inicia sesión</h1>
      <form className="aut-formulario" onSubmit={enviar} noValidate>
        {aviso && <Alert tono="info">{aviso}</Alert>}
        {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}
        <Input
          etiqueta="Correo"
          nombre="email"
          type="email"
          autoComplete="username"
          valor={valores.email}
          alCambiar={setValor}
          error={errores.email}
          requerido
        />
        <Input
          etiqueta="Contraseña"
          nombre="password"
          type={verPassword ? 'text' : 'password'}
          autoComplete="current-password"
          valor={valores.password}
          alCambiar={setValor}
          error={errores.password}
          requerido
          sufijo={(
            <Button variante="fantasma" tamano="sm" onClick={() => setVerPassword((v) => !v)} aria-pressed={verPassword}>
              {verPassword ? 'Ocultar' : 'Mostrar'}
            </Button>
          )}
        />
        <Button type="submit" cargando={enviando} className="aut-enviar">Iniciar sesión</Button>
      </form>
      <p className="aut-pie">
        ¿Tu agencia aún no usa ViajaGest? <Link to="/registro">Registrar mi agencia</Link>
      </p>
    </PublicLayout>
  );
}
