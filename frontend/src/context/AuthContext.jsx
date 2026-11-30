/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { borrarSesion, guardarSesion, leerExpiracion, leerToken } from '../api/sesion.js';
import { EVENTOS, escuchar } from '../api/eventos.js';
import { normalizarError } from '../api/errores.js';
import * as authService from '../services/authService.js';
import { ErrorState } from '../components/ui/ErrorState.jsx';

const MAX_TIMEOUT = 2 ** 31 - 1;
const SIN_FUNCION = async () => {};

// Valor por defecto: permite renderizar componentes (Button, ReadOnlyBanner…) sin proveedor, p. ej. en pruebas.
export const AuthContext = createContext({
  estado: 'anonimo',
  usuario: null,
  rol: null,
  soloLectura: false,
  errorArranque: null,
  login: SIN_FUNCION,
  registrar: SIN_FUNCION,
  logout: () => {},
  refrescarPerfil: SIN_FUNCION,
  actualizarToken: () => {},
  marcarSoloLectura: () => {},
});

// Estado de sesión: 'cargando' | 'autenticado' | 'anonimo'. `usuario` es la respuesta de /auth/me sin `soloLectura`.
export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [estado, setEstado] = useState(() => (leerToken() ? 'cargando' : 'anonimo'));
  const [usuario, setUsuario] = useState(null);
  const [soloLectura, setSoloLectura] = useState(false);
  const [errorArranque, setErrorArranque] = useState(null);
  const [expiraEn, setExpiraEn] = useState(() => leerExpiracion());
  const [intento, setIntento] = useState(0);
  const estadoRef = useRef(estado);
  const navigateRef = useRef(navigate);

  useEffect(() => {
    estadoRef.current = estado;
    navigateRef.current = navigate;
  });

  const aplicarPerfil = useCallback((perfil) => {
    const { soloLectura: lectura, ...datos } = perfil;
    setUsuario(datos);
    setSoloLectura(Boolean(lectura));
    setEstado('autenticado');
  }, []);

  const logout = useCallback((aviso) => {
    borrarSesion();
    setUsuario(null);
    setSoloLectura(false);
    setErrorArranque(null);
    setExpiraEn(null);
    setEstado('anonimo');
    estadoRef.current = 'anonimo';
    navigateRef.current('/login', {
      replace: true,
      state: { aviso: typeof aviso === 'string' ? aviso : undefined },
    });
  }, []);

  // Arranque: si hay token guardado, recupera el perfil.
  useEffect(() => {
    if (!leerToken()) return undefined;
    const control = new AbortController();
    setEstado('cargando');
    setErrorArranque(null);
    authService.obtenerPerfil({ signal: control.signal })
      .then((perfil) => {
        setExpiraEn(leerExpiracion());
        aplicarPerfil(perfil);
      })
      .catch((e) => {
        const error = normalizarError(e);
        if (error.cancelado) return;
        if (error.status === 401) {
          setEstado('anonimo');
          return;
        }
        setErrorArranque(error);
      });
    return () => control.abort();
  }, [intento, aplicarPerfil]);

  // Vencimiento del token (no hay refresh).
  useEffect(() => {
    if (estado !== 'autenticado' || !expiraEn) return undefined;
    const meta = Date.parse(expiraEn);
    if (Number.isNaN(meta)) return undefined;
    let temporizador;
    const programar = () => {
      const falta = meta - Date.now();
      if (falta <= 0) {
        logout('Tu sesión venció. Inicia sesión de nuevo.');
        return;
      }
      temporizador = setTimeout(programar, Math.min(falta, MAX_TIMEOUT));
    };
    programar();
    return () => clearTimeout(temporizador);
  }, [estado, expiraEn, logout]);

  // Eventos globales de la capa HTTP.
  useEffect(() => {
    const quitarExpirada = escuchar(EVENTOS.SESION_EXPIRADA, () => {
      if (estadoRef.current === 'anonimo') return;
      logout('Tu sesión terminó o fue cerrada desde otro lugar. Inicia sesión de nuevo.');
    });
    const quitarLectura = escuchar(EVENTOS.SOLO_LECTURA, () => setSoloLectura(true));
    return () => {
      quitarExpirada();
      quitarLectura();
    };
  }, [logout]);

  const iniciar = useCallback(async (sesion) => {
    guardarSesion({ token: sesion.token, expiraEn: sesion.expiraEn });
    try {
      const perfil = await authService.obtenerPerfil();
      setExpiraEn(sesion.expiraEn ?? null);
      aplicarPerfil(perfil);
      return perfil;
    } catch (e) {
      borrarSesion();
      throw e;
    }
  }, [aplicarPerfil]);

  const login = useCallback(async (email, password) => {
    const sesion = await authService.login({ email, password });
    const { soloLectura: _lectura, ...perfil } = await iniciar(sesion);
    return perfil;
  }, [iniciar]);

  // Devuelve { usuario, suscripcion } (la suscripción de prueba recién creada, para el aviso de bienvenida).
  const registrar = useCallback(async ({ agencia, admin }) => {
    const sesion = await authService.registrarAgencia({ agencia, admin });
    const { soloLectura: _lectura, ...perfil } = await iniciar(sesion);
    return { usuario: perfil, suscripcion: sesion.suscripcion };
  }, [iniciar]);

  const refrescarPerfil = useCallback(async () => {
    const perfil = await authService.obtenerPerfil();
    aplicarPerfil(perfil);
    return perfil;
  }, [aplicarPerfil]);

  const actualizarToken = useCallback(({ token, expiraEn: nueva }) => {
    guardarSesion({ token, expiraEn: nueva });
    setExpiraEn(nueva ?? null);
  }, []);

  const marcarSoloLectura = useCallback(() => setSoloLectura(true), []);

  const valor = useMemo(() => ({
    estado,
    usuario,
    rol: usuario ? usuario.rol : null,
    soloLectura,
    errorArranque,
    login,
    registrar,
    logout,
    refrescarPerfil,
    actualizarToken,
    marcarSoloLectura,
  }), [estado, usuario, soloLectura, errorArranque, login, registrar, logout, refrescarPerfil, actualizarToken, marcarSoloLectura]);

  if (errorArranque) {
    return (
      <ErrorState
        pantalla
        titulo="No pudimos recuperar tu sesión"
        error={errorArranque}
        alReintentar={() => setIntento((n) => n + 1)}
      />
    );
  }

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
