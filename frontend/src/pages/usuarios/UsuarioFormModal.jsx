import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ErrorState } from '../../components/ui/ErrorState.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Select } from '../../components/ui/Select.jsx';
import { Spinner } from '../../components/ui/Spinner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useFormulario } from '../../hooks/useFormulario.js';
import { useMutacion } from '../../hooks/useMutacion.js';
import { actualizarUsuario, crearUsuario, obtenerUsuario } from '../../services/usuariosService.js';
import { ROLES } from '../../utils/estados.js';
import { email as validarEmail, largoMax, passwordNueva, requerido } from '../../utils/validacion.js';
import './usuarios.css';

// SUPER_ADMIN nunca se ofrece: el backend solo asigna estos dos roles.
const ROLES_ASIGNABLES = ROLES.filter((r) => r.valor !== 'SUPER_ADMIN');
const ID_FORMULARIO = 'usu-formulario';

function Formulario({ usuario, alCerrar, alGuardar }) {
  const { usuario: yo, logout, refrescarPerfil } = useAuth();
  const { notificar } = useToast();
  const esEdicion = Boolean(usuario);
  const esPropio = esEdicion && yo?.id === usuario.id;

  const inicial = {
    nombre: usuario?.nombre ?? '',
    email: usuario?.email ?? '',
    rol: usuario?.rol ?? '',
    password: '',
    passwordActual: '',
  };

  const validar = (v) => {
    const errores = {
      nombre: requerido(v.nombre, 'Escribe el nombre') || largoMax(v.nombre, 120),
      email: requerido(v.email, 'Escribe el correo') || validarEmail(v.email),
      rol: v.rol ? null : 'Elige un rol',
    };
    if (!esEdicion) {
      errores.password = passwordNueva(v.password);
    } else if (v.password) {
      errores.password = passwordNueva(v.password);
      if (esPropio) errores.passwordActual = requerido(v.passwordActual, 'Escribe tu contraseña actual');
    }
    return errores;
  };

  const { valores, errores, setValor, validarTodo, aplicarErrorApi, cambiados } = useFormulario(inicial, validar);
  const { ejecutar, enviando } = useMutacion((cuerpo) => (esEdicion ? actualizarUsuario(usuario.id, cuerpo) : crearUsuario(cuerpo)));
  const [mensajeGeneral, setMensajeGeneral] = useState(null);
  const [verPassword, setVerPassword] = useState(false);
  const [abrirPassword, setAbrirPassword] = useState(false);

  const enviar = async (e) => {
    e.preventDefault();
    setMensajeGeneral(null);
    if (!validarTodo()) {
      if (esEdicion && (valores.password || valores.passwordActual)) setAbrirPassword(true);
      return;
    }

    let cuerpo;
    if (!esEdicion) {
      cuerpo = {
        nombre: valores.nombre.trim(),
        email: valores.email.trim(),
        password: valores.password,
        rol: valores.rol,
      };
    } else {
      // Solo los cambios. `passwordActual` viaja únicamente junto con `password` y solo en la fila propia.
      const cambios = cambiados();
      cuerpo = {};
      if (cambios.nombre !== undefined && valores.nombre.trim() !== usuario.nombre) cuerpo.nombre = valores.nombre.trim();
      if (cambios.email !== undefined && valores.email.trim().toLowerCase() !== usuario.email) cuerpo.email = valores.email.trim();
      if (!esPropio && cambios.rol !== undefined) cuerpo.rol = valores.rol;
      if (valores.password) {
        cuerpo.password = valores.password;
        if (esPropio) cuerpo.passwordActual = valores.passwordActual;
      }
      if (Object.keys(cuerpo).length === 0) {
        notificar({ tipo: 'info', mensaje: 'No hay cambios que guardar.' });
        alCerrar();
        return;
      }
    }

    try {
      const respuesta = await ejecutar(cuerpo);
      if (!esEdicion) {
        notificar({ tipo: 'exito', mensaje: 'Usuario creado' });
        alGuardar();
        return;
      }
      if (respuesta?.aviso) notificar({ tipo: 'info', mensaje: respuesta.aviso });
      if (esPropio && cuerpo.password) {
        // El backend invalidó el token propio y no devuelve uno nuevo: se cierra la sesión.
        logout('Tu contraseña cambió. Inicia sesión de nuevo.');
        return;
      }
      if (esPropio && (cuerpo.nombre !== undefined || cuerpo.email !== undefined)) {
        try {
          await refrescarPerfil();
        } catch {
          // El perfil se refresca al recargar; no se bloquea el guardado.
        }
      }
      notificar({ tipo: 'exito', mensaje: 'Cambios guardados' });
      alGuardar();
    } catch (err) {
      if (err.campos && (err.campos.password || err.campos.passwordActual)) setAbrirPassword(true);
      setMensajeGeneral(aplicarErrorApi(err, { EMAIL_DUPLICADO: 'email' }));
    }
  };

  const tipoClave = verPassword ? 'text' : 'password';
  const botonMostrar = (
    <Button variante="fantasma" tamano="sm" onClick={() => setVerPassword((v) => !v)} aria-pressed={verPassword}>
      {verPassword ? 'Ocultar' : 'Mostrar'}
    </Button>
  );

  return (
    <Modal
      abierto
      titulo={esEdicion ? 'Editar usuario' : 'Nuevo usuario'}
      alCerrar={alCerrar}
      bloquearCierre={enviando}
      pie={(
        <>
          <Button variante="secundario" onClick={alCerrar} disabled={enviando}>Cancelar</Button>
          <Button type="submit" form={ID_FORMULARIO} cargando={enviando} escritura>
            {esEdicion ? 'Guardar cambios' : 'Crear usuario'}
          </Button>
        </>
      )}
    >
      <form id={ID_FORMULARIO} className="usu-formulario" onSubmit={enviar} noValidate>
        {mensajeGeneral && <Alert tono="peligro">{mensajeGeneral}</Alert>}
        <Input etiqueta="Nombre" nombre="nombre" valor={valores.nombre} alCambiar={setValor} error={errores.nombre} maxLength={120} requerido autoComplete="off" />
        <Input etiqueta="Correo" nombre="email" type="email" valor={valores.email} alCambiar={setValor} error={errores.email} maxLength={120} requerido autoComplete="off" />
        <Select
          etiqueta="Rol"
          nombre="rol"
          valor={valores.rol}
          alCambiar={setValor}
          error={errores.rol}
          opciones={ROLES_ASIGNABLES}
          requerido
          disabled={esPropio}
          ayuda={esPropio ? 'No puedes cambiar tu propio rol' : undefined}
        />

        {!esEdicion && (
          <Input
            etiqueta="Contraseña"
            nombre="password"
            type={tipoClave}
            valor={valores.password}
            alCambiar={setValor}
            error={errores.password}
            ayuda="8 a 72 caracteres, con letras y números"
            requerido
            autoComplete="new-password"
            sufijo={botonMostrar}
          />
        )}

        {esEdicion && (
          <div className="usu-plegable">
            <button
              type="button"
              className="usu-plegable__boton"
              aria-expanded={abrirPassword}
              aria-controls="usu-seccion-clave"
              onClick={() => {
                if (abrirPassword) {
                  // Al plegar se descarta lo escrito: nada oculto se envía.
                  setValor('password', '');
                  setValor('passwordActual', '');
                }
                setAbrirPassword((v) => !v);
              }}
            >
              Cambiar contraseña
            </button>
            {abrirPassword && (
              <div id="usu-seccion-clave" className="usu-plegable__cuerpo">
                {esPropio && (
                  <Alert tono="aviso">
                    Al cambiar tu contraseña aquí se cerrará tu sesión. Para mantenerla usa{' '}
                    <Link to="/perfil" onClick={alCerrar}>Mi perfil</Link>.
                  </Alert>
                )}
                {esPropio && (
                  <Input
                    etiqueta="Contraseña actual"
                    nombre="passwordActual"
                    type={tipoClave}
                    valor={valores.passwordActual}
                    alCambiar={setValor}
                    error={errores.passwordActual}
                    requerido={Boolean(valores.password)}
                    autoComplete="current-password"
                  />
                )}
                <Input
                  etiqueta="Contraseña nueva"
                  nombre="password"
                  type={tipoClave}
                  valor={valores.password}
                  alCambiar={setValor}
                  error={errores.password}
                  ayuda="8 a 72 caracteres, con letras y números. Déjala vacía para conservar la actual."
                  autoComplete="new-password"
                  sufijo={botonMostrar}
                />
              </div>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}

// Carga el usuario antes de mostrar el formulario de edición (el formulario nace con sus valores reales).
function CargaEdicion({ id, alCerrar, alGuardar }) {
  const { data, error, recargar } = useFetch((signal) => obtenerUsuario(id, { signal }), [id]);
  if (data) return <Formulario usuario={data} alCerrar={alCerrar} alGuardar={alGuardar} />;
  return (
    <Modal abierto titulo="Editar usuario" alCerrar={alCerrar}>
      {error ? <ErrorState error={error} alReintentar={recargar} /> : <Spinner etiqueta="Cargando usuario" />}
    </Modal>
  );
}

// Crear (id = null) o editar (id = número). `alGuardar` se llama tras un guardado correcto (la página recarga la lista).
export function UsuarioFormModal({ abierto, id = null, alCerrar, alGuardar }) {
  if (!abierto) return null;
  if (id === null || id === undefined) return <Formulario usuario={null} alCerrar={alCerrar} alGuardar={alGuardar} />;
  return <CargaEdicion key={id} id={id} alCerrar={alCerrar} alGuardar={alGuardar} />;
}
