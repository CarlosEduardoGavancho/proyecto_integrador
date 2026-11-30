import { useState } from 'react';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Checkbox } from '../../components/ui/Checkbox.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { PageHeader } from '../../components/ui/PageHeader.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { useTituloPagina } from '../../hooks/useTituloPagina.js';
import { cambiarPassword } from '../../services/authService.js';
import { passwordNueva, requerido } from '../../utils/validacion.js';
import './perfil.css';

const INICIAL = { passwordActual: '', passwordNueva: '', confirmarPassword: '' };

function validar(v) {
  const errores = {
    passwordActual: requerido(v.passwordActual, 'Escribe tu contraseña actual'),
    passwordNueva: passwordNueva(v.passwordNueva),
    confirmarPassword: null,
  };
  if (!errores.passwordNueva && v.passwordActual && v.passwordNueva === v.passwordActual) {
    errores.passwordNueva = 'La contraseña nueva debe ser distinta de la actual';
  }
  if (v.confirmarPassword !== v.passwordNueva) errores.confirmarPassword = 'Las contraseñas no coinciden';
  return errores;
}

export default function PerfilPage() {
  useTituloPagina('Mi perfil');
  const { usuario, actualizarToken } = useAuth();
  const { notificar } = useToast();
  const { valores, errores, setValor, validarTodo, aplicarErrorApi, reset } = useFormulario(INICIAL, validar);
  const { ejecutar, enviando } = useMutacion(cambiarPassword);
  const [mensajeGeneral, setMensajeGeneral] = useState(null);
  const [verClaves, setVerClaves] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setMensajeGeneral(null);
    if (!validarTodo()) return;
    try {
      const sesion = await ejecutar({ passwordActual: valores.passwordActual, passwordNueva: valores.passwordNueva });
      // El backend invalidó el token anterior: el nuevo se guarda antes de cualquier otra petición.
      actualizarToken(sesion);
      reset(INICIAL);
      setVerClaves(false);
      notificar({ tipo: 'exito', mensaje: 'Contraseña actualizada. Las otras sesiones abiertas se cerraron.' });
    } catch (err) {
      setMensajeGeneral(aplicarErrorApi(err));
    }
  };

  const tipo = verClaves ? 'text' : 'password';

  return (
    <>
      <PageHeader titulo="Mi perfil" descripcion="Tus datos de acceso y la seguridad de tu cuenta." />
      <div className="per-pagina">
        <section className="per-panel" aria-labelledby="per-datos">
          <h2 id="per-datos">Tus datos</h2>
          {usuario && (
            <dl className="per-datos">
              <div className="per-dato"><dt>Nombre</dt><dd>{usuario.nombre}</dd></div>
              <div className="per-dato"><dt>Correo</dt><dd>{usuario.email}</dd></div>
              <div className="per-dato">
                <dt>Rol</dt>
                <dd><StatusBadge dominio="rol" valor={usuario.rol} /></dd>
              </div>
              <div className="per-dato"><dt>Agencia</dt><dd>{usuario.agencia ? usuario.agencia.nombre : 'Plataforma ViajaGest'}</dd></div>
            </dl>
          )}
        </section>

        <section className="per-panel" aria-labelledby="per-clave">
          <h2 id="per-clave">Cambiar contraseña</h2>
          <p className="per-ayuda">Al cambiarla, esta sesión sigue abierta y se cierran las demás.</p>
          <form className="per-formulario" onSubmit={enviar} noValidate>
            {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}
            <Input
              etiqueta="Contraseña actual"
              nombre="passwordActual"
              type={tipo}
              autoComplete="current-password"
              valor={valores.passwordActual}
              alCambiar={setValor}
              error={errores.passwordActual}
              requerido
            />
            <Input
              etiqueta="Contraseña nueva"
              nombre="passwordNueva"
              type={tipo}
              autoComplete="new-password"
              valor={valores.passwordNueva}
              alCambiar={setValor}
              error={errores.passwordNueva}
              ayuda="8 a 72 caracteres, con letras y números"
              requerido
            />
            <Input
              etiqueta="Repite la contraseña nueva"
              nombre="confirmarPassword"
              type={tipo}
              autoComplete="new-password"
              valor={valores.confirmarPassword}
              alCambiar={setValor}
              error={errores.confirmarPassword}
              requerido
            />
            <Checkbox etiqueta="Mostrar contraseñas" nombre="verClaves" marcado={verClaves} alCambiar={(_n, marcado) => setVerClaves(marcado)} />
            <div className="per-acciones">
              <Button type="submit" cargando={enviando}>Cambiar contraseña</Button>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
