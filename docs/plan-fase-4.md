# Plan de la Fase 4 · Frontend React de ViajaGest (sesiones 11 y 12, Hito 4)

Documento operativo para los agentes que implementan. Se sigue al pie de la letra; si algo del plan choca con
el código del backend, manda el backend y se avisa al orquestador (no se improvisa). Raíz de trabajo:
`/mnt/user-data/outputs/viajagest/frontend/` (el backend de referencia está en
`/mnt/user-data/uploads/Proyecto-integrador/viajagest/backend/`).

Restricciones del entorno: aquí no hay MySQL, el backend no corre. Se verifica con `npm run build`,
`npm run lint` y `npm test`. Prohibido simular la API (nada de arrays de clientes, reservas, etc. en el
código de la app, ni MSW, ni `json-server`). Los únicos datos fijos permitidos son los enums del backend
(estados, tipos, métodos de pago, roles) y los textos de la UI.

---

## 1. Dirección de diseño y tokens

### 1.1 Concepto: «Altiplano»

Herramienta de trabajo diario para el counter de una agencia de los Andes peruanos: se usa ocho horas
seguidas, con mucho dato tabular (documentos, fechas, montos en soles). Tono: sobrio, mineral y frío como la
luz de altura, con **un solo gesto memorable**: una franja tejida de **awayu** (manta andina de franjas)
de 6 px, hecha con CSS (`repeating-linear-gradient`), que aparece solo en dos lugares: el borde superior del
bloque de marca del menú lateral y el borde superior de la tarjeta de login/registro. Nada más se decora.

- Fondo gris piedra frío (no crema), superficies blancas, tinta pizarra.
- Primario «lago» (azul petróleo del Titicaca) para acciones e interacción.
- Acento «cochinilla» (el tinte carmín andino) solo para marca, franja awayu e indicador de la opción activa
  del menú. Nunca en botones ni en errores (el rojo de peligro es otro).
- Menú lateral oscuro (lago profundo); contenido alineado a la izquierda, ancho máximo 1200 px.
- Densidad media-alta: filas de tabla de 44 px, cuerpo de 15 px, cifras tabulares.
- Sin degradados de fondo, sin sombras en tarjetas (borde de 1 px), sombra solo en elementos flotantes
  (modal, toast, menú desplegable). Radios con jerarquía: 4 px controles, 8 px paneles/modales, 999 px badges.
- Texto en frase normal (sin MAYÚSCULAS sostenidas, sin etiquetas «eyebrow» sobre los títulos, sin
  `→` en botones, sin fuente monoespaciada para datos: los códigos RES-… usan `font-variant-numeric: tabular-nums`).

Por qué no es plantilla: la paleta sale de materiales del lugar (lago, piedra, cochinilla, maíz, muña), el
único ornamento es un patrón textil real del rubro y la tipografía no es Inter/Roboto.

### 1.2 Tipografía

Una sola familia: **Schibsted Grotesk** (Google Fonts, variable 400–700), grotesca con carácter editorial,
buena en tamaños pequeños y con cifras tabulares. Se carga en `index.html`:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
```

Pila de reserva: `"Schibsted Grotesk", "Segoe UI", system-ui, -apple-system, sans-serif` (si no hay red, la
app sigue siendo legible). Títulos con 600–700 y `letter-spacing: -0.01em`; cuerpo 400; etiquetas 500.

### 1.3 Tokens (`src/styles/tokens.css`, copiar tal cual)

```css
:root {
  /* Color base */
  --vg-piedra: #F2F4F3;        /* fondo de la app */
  --vg-superficie: #FFFFFF;     /* paneles, tablas, modales */
  --vg-superficie-2: #F7F9F8;   /* cabecera de tabla, filas hover */
  --vg-borde: #D6DCD9;          /* bordes de 1 px */
  --vg-borde-fuerte: #AEB8B4;   /* bordes de inputs */
  --vg-tinta: #1B2630;          /* texto principal (contraste 15:1 sobre blanco) */
  --vg-tinta-2: #4A5863;        /* texto secundario (7.3:1) */
  --vg-tinta-3: #66737D;        /* ayudas y placeholders (4.8:1) */

  /* Marca */
  --vg-lago: #1D5C73;           /* primario: botones, enlaces, foco (7.4:1) */
  --vg-lago-hover: #164A5D;
  --vg-lago-suave: #E3EEF2;     /* fondos seleccionados */
  --vg-lago-profundo: #12303C;  /* menú lateral */
  --vg-lago-profundo-2: #1C4352;/* hover/activo en menú */
  --vg-sobre-oscuro: #E6EEF1;   /* texto en menú lateral (12:1 sobre lago profundo) */
  --vg-cochinilla: #9B1D5A;     /* acento de marca: franja, indicador activo */
  --vg-maiz: #E0A526;           /* solo en la franja awayu */
  --vg-muna: #3F7D4E;           /* solo en la franja awayu */

  /* Semánticos (texto / fondo / borde) */
  --vg-exito: #2E6B3E;   --vg-exito-fondo: #E5F1E8;   --vg-exito-borde: #A9CDB3;
  --vg-aviso: #8A5A00;   --vg-aviso-fondo: #FBF1DC;   --vg-aviso-borde: #E9C987;
  --vg-peligro: #B42318; --vg-peligro-fondo: #FDECEA; --vg-peligro-borde: #F1B2AC;
  --vg-info: #1D5C73;    --vg-info-fondo: #E3EEF2;    --vg-info-borde: #A7C6D2;
  --vg-neutro: #4A5863;  --vg-neutro-fondo: #ECEFEE;  --vg-neutro-borde: #C9D0CD;

  /* Foco */
  --vg-foco: #1D5C73;
  --vg-foco-oscuro: #F2C14E;    /* foco sobre el menú oscuro */
  --vg-anillo: 0 0 0 2px var(--vg-superficie), 0 0 0 4px var(--vg-foco);

  /* Franja awayu (6 px) */
  --vg-awayu: repeating-linear-gradient(90deg,
    var(--vg-cochinilla) 0 18px, var(--vg-maiz) 18px 24px, var(--vg-lago) 24px 42px,
    var(--vg-muna) 42px 48px, var(--vg-piedra) 48px 51px);

  /* Tipografía */
  --vg-fuente: "Schibsted Grotesk", "Segoe UI", system-ui, -apple-system, sans-serif;
  --vg-texto-xs: 0.75rem;   /* 12 px: notas de pie */
  --vg-texto-sm: 0.8125rem; /* 13 px: ayudas, badges, celdas secundarias */
  --vg-texto-md: 0.9375rem; /* 15 px: cuerpo (html font-size 100 %) */
  --vg-texto-lg: 1.0625rem; /* 17 px: títulos de panel */
  --vg-texto-xl: 1.25rem;   /* 20 px: títulos de modal */
  --vg-texto-2xl: 1.5rem;   /* 24 px: título de página */
  --vg-texto-3xl: 1.875rem; /* 30 px: cifras de StatCard */
  --vg-alto-linea: 1.5;
  --vg-alto-linea-titulo: 1.2;
  --vg-peso-normal: 400; --vg-peso-medio: 500; --vg-peso-semi: 600; --vg-peso-fuerte: 700;

  /* Espaciado (base 4 px) */
  --vg-e-1: 4px; --vg-e-2: 8px; --vg-e-3: 12px; --vg-e-4: 16px; --vg-e-5: 20px;
  --vg-e-6: 24px; --vg-e-8: 32px; --vg-e-10: 40px; --vg-e-12: 48px; --vg-e-16: 64px;

  /* Radios */
  --vg-r-control: 4px; --vg-r-panel: 8px; --vg-r-pildora: 999px;

  /* Sombras (solo flotantes) */
  --vg-sombra-flotante: 0 12px 32px rgba(18, 48, 60, 0.18), 0 2px 6px rgba(18, 48, 60, 0.08);
  --vg-sombra-menu: 0 6px 18px rgba(18, 48, 60, 0.14);

  /* Medidas de layout */
  --vg-sidebar: 240px; --vg-topbar: 56px; --vg-contenido-max: 1200px;
  --vg-control-alto: 36px; --vg-fila-alto: 44px;

  /* Movimiento */
  --vg-transicion: 120ms ease-out;
}
@media (prefers-reduced-motion: reduce) { :root { --vg-transicion: 0ms; } }
```

Puntos de quiebre: `--móvil` < 720 px (tablas a tarjetas, formularios a una columna), `--tableta` < 1024 px
(menú lateral fuera de pantalla con botón «Menú»). En CSS: `@media (max-width: 719px)` y `@media (max-width: 1023px)`.

### 1.4 Colores por estado (fuente única: `src/utils/estados.js`)

| Dominio | Valor | Texto UI | Tono (variante de Badge) |
|---|---|---|---|
| Reserva | PENDIENTE | Pendiente | aviso |
| Reserva | CONFIRMADA | Confirmada | info |
| Reserva | COMPLETADA | Completada | exito |
| Reserva | CANCELADA | Cancelada | neutro |
| Salida | ABIERTA | Abierta | exito |
| Salida | CERRADA | Cerrada | neutro |
| Suscripción | ACTIVA y `vigente: true` | Vigente | exito |
| Suscripción | ACTIVA y `vigente: false` | Vencida por fecha | aviso |
| Suscripción | VENCIDA | Vencida | peligro |
| Suscripción | SUSPENDIDA | Suspendida | neutro |
| Activo (cliente, paquete, usuario, plan) | true / false | Activo / Inactivo | exito / neutro |
| Agencia `activa` | true / false | Activa / Desactivada | exito / neutro |
| Rol | SUPER_ADMIN / ADMIN_AGENCIA / AGENTE | Superadministrador / Administrador / Agente | — |
| Tipo paquete | NACIONAL / INTERNACIONAL | Nacional / Internacional | — |
| Método pago | EFECTIVO / TRANSFERENCIA / TARJETA / BILLETERA_DIGITAL | Efectivo / Transferencia / Tarjeta / Billetera digital | — |
| Tipo documento | DNI / CE / PASAPORTE | DNI / Carné de extranjería / Pasaporte | — |

Los badges siempre llevan texto (el color nunca es la única señal) y un punto de 6 px del color del tono.

### 1.5 Layout

```text
≥1024 px                                         <1024 px
┌──────────┬─────────────────────────────────┐   ┌─────────────────────────────┐
│▀▀awayu▀▀▀│ Topbar: agencia · usuario/rol ▾ │   │ ☰ Menú   ViajaGest   usuario│
│ ViajaGest│─────────────────────────────────│   │ [banner solo lectura]       │
│          │ [banner solo lectura]           │   │ Título            [Acción]  │
│ Panel    │ Título de página      [Acción]  │   │ filtros apilados            │
│ Reservas │ filtros en una fila             │   │ tarjetas (filas de tabla)   │
│ Clientes │ tabla                            │   │ paginación                  │
│ ...      │ paginación                       │   └─────────────────────────────┘
└──────────┴─────────────────────────────────┘
```

Login/registro: fondo `--vg-piedra`, tarjeta blanca centrada de 400 px (registro 640 px) con la franja awayu
arriba, nombre «ViajaGest» y una línea: «Gestión de reservas para agencias de viaje».

### 1.6 Escritura de la UI

Español de Perú, tuteo, frase normal, verbos concretos: «Guardar cambios», «Registrar pago», «Crear reserva».
Una acción conserva su nombre en todo el flujo (botón «Confirmar reserva» → toast «Reserva confirmada»).
Errores: qué pasó y cómo seguir, sin disculpas. Vacíos: invitación a actuar («Aún no hay clientes. Registra
el primero.» + botón). Montos «S/ 1,500.00»; fechas «12 dic 2026».

---

## 2. Stack, dependencias y estructura

### 2.1 Dependencias (lista cerrada; no se añade nada más sin permiso del orquestador)

`dependencies`: `react@^18.3.1`, `react-dom@^18.3.1`, `react-router-dom@^6.28.0`, `axios@^1.7.9`.

`devDependencies`: `vite@^5.4.11`, `@vitejs/plugin-react@^4.3.4`, `eslint@^9.17.0`, `@eslint/js@^9.17.0`,
`globals@^15.14.0`, `eslint-plugin-react-hooks@^5.1.0`, `eslint-plugin-react-refresh@^0.4.16`,
`vitest@^2.1.8`, `jsdom@^25.0.1`, `@testing-library/react@^16.1.0`, `@testing-library/dom@^10.4.0`,
`@testing-library/jest-dom@^6.6.3`, `@testing-library/user-event@^14.5.2`.

Sin Tailwind, sin librerías de UI, sin librerías de formularios, de fechas ni de gráficos. CSS plano con las
variables de `tokens.css`. `"type": "module"`. Node 20+.

Scripts de `package.json`: `"dev": "vite"`, `"build": "vite build"`, `"preview": "vite preview"`,
`"lint": "eslint . --max-warnings 0"`, `"test": "vitest run"`, `"test:watch": "vitest"`.

`vite.config.js`: `server: { port: 5173, strictPort: true }` (CORS del backend solo admite 5173) y
`test: { environment: 'jsdom', setupFiles: './src/test/setup.js', globals: false, css: false }`.

`eslint.config.js`: configuración plana como la plantilla de Vite (`@eslint/js` recommended + `react-hooks`
recommended + `react-refresh/only-export-components` en `warn`), `ignores: ['dist', 'coverage']`, globals de
browser y, para `**/*.test.{js,jsx}` y `src/test/**`, globals de node. Regla `no-unused-vars` con
`varsIgnorePattern: '^[A-Z_]'`. Lint debe quedar con **0 errores y 0 advertencias**.

### 2.2 Estructura de carpetas (exacta)

```text
frontend/
├── .env.example            VITE_API_URL=http://localhost:3000/api/v1
├── .gitignore              node_modules/ dist/ coverage/ .env .env.* !.env.example
├── index.html              lang="es", fuentes, <div id="root">
├── package.json  vite.config.js  eslint.config.js  README.md
└── src/
    ├── main.jsx            BrowserRouter > ToastProvider > AuthProvider > App
    ├── App.jsx             <AppRoutes/>
    ├── api/
    │   ├── cliente.js      instancia Axios + interceptores
    │   ├── sesion.js       guardar/leer/borrar token en sessionStorage
    │   ├── errores.js      normalizarError + tabla de mensajes por código
    │   └── eventos.js      nombres y emisores de eventos globales
    ├── services/           un archivo por recurso, una función por endpoint (sección 3.6)
    ├── context/
    │   ├── AuthContext.jsx AuthProvider + useAuth
    │   └── ToastContext.jsx ToastProvider + useToast
    ├── routes/
    │   ├── AppRoutes.jsx   todas las rutas declaradas
    │   ├── ProtectedRoute.jsx
    │   ├── PublicOnlyRoute.jsx
    │   ├── menu.js         ítems del menú por rol
    │   └── permisos.js     puede(usuario, accion) y rutaInicio(rol)
    ├── hooks/              useFetch, usePaginatedList, useDebounce, useFormulario, useMutacion
    ├── utils/              formato.js, fechas.js, dinero.js, estados.js, query.js, validacion.js
    ├── styles/             tokens.css, base.css, layout.css
    ├── components/
    │   ├── ui/             componentes compartidos (sección 6), cada uno con su .css
    │   ├── layout/         AppLayout, Sidebar, Topbar, AwayuStripe, PublicLayout
    │   └── clientes/ClienteFormModal.jsx   (lo usan Clientes y el asistente de reservas)
    ├── pages/
    │   ├── auth/ panel/ clientes/ paquetes/ salidas/ reservas/ usuarios/
    │   ├── miAgencia/ perfil/ plataforma/ sistema/
    │   └── (cada carpeta con su <area>.css con prefijo de clase propio)
    └── test/setup.js       import '@testing-library/jest-dom/vitest'
```

Pruebas junto al archivo: `X.test.js` / `X.test.jsx`.

---

## 3. Capa HTTP

### 3.1 Formato del backend (verificado en `utils/respuesta.js`, `errorHandler.js`, `paginacion.js`)

- Éxito: `{ data }`; listados `{ data: [...], meta: { page, limit, total, totalPages } }` (`totalPages = 0`
  si `total = 0`). DELETE responde 204 sin cuerpo.
- Error: `{ error: { code, message, details? } }`. 422: `details = [{ campo, mensaje }]`. Algunos 409 traen
  `details` como objeto (p. ej. `LIMITE_PLAN` → `{ recurso, limite, usados }`).
- Cuerpos JSON **estrictos**: cualquier campo de más da 422. Nunca enviar `id`, `createdAt`, campos de
  confirmación, ni `id` de pasajeros.
- Query **estricta**: un parámetro desconocido da 422. Solo se envían los filtros listados en cada endpoint.

### 3.2 `api/sesion.js`: almacenamiento del token

Decisión: **`sessionStorage`** (claves `vg.token` y `vg.expiraEn`), con copia en memoria.

Justificación: el token dura 8 h y no hay refresh; `sessionStorage` sobrevive a recargar la página (requisito
práctico) pero muere al cerrar la pestaña, lo que acota la exposición en PCs compartidas de counter. El riesgo
XSS es igual que con `localStorage` (ambos legibles por JS); se mitiga no usando `dangerouslySetInnerHTML` y
porque el backend revoca tokens (`tokenVersion`). Coste asumido: cada pestaña nueva pide login (se documenta
en el README). Cookies no son opción: el backend solo acepta `Authorization: Bearer`.

API: `guardarSesion({ token, expiraEn })`, `leerToken()` (devuelve null si `expiraEn` ya pasó y limpia),
`leerExpiracion()`, `borrarSesion()`.

### 3.3 `api/cliente.js`

```js
export const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';
const api = axios.create({ baseURL: BASE_URL, timeout: 15000, headers: { 'Content-Type': 'application/json' } });
```

- **Petición**: si `leerToken()` devuelve token, `config.headers.Authorization = \`Bearer ${token}\``.
- **Respuesta (error)**: `Promise.reject(normalizarError(error))`, y antes:
  - Si `status === 401`, la petición llevaba `Authorization` y la URL **no** termina en `/auth/login` →
    `borrarSesion()` y `emitir(EVENTOS.SESION_EXPIRADA, { motivo: 'expirada' })`.
  - Si `status === 403` y `code` ∈ {`SUSCRIPCION_NO_VIGENTE`, `AGENCIA_INACTIVA`} → `emitir(EVENTOS.SOLO_LECTURA)`.
- `export default api`. Los servicios importan solo esta instancia.

`api/eventos.js`: `EVENTOS = { SESION_EXPIRADA: 'vg:sesion-expirada', SOLO_LECTURA: 'vg:solo-lectura' }`,
`emitir(nombre, detalle)` con `window.dispatchEvent(new CustomEvent(...))`. AuthContext escucha (evita
dependencia circular cliente ↔ contexto y es fácil de probar).

### 3.4 `api/errores.js`: error normalizado

```js
// Forma única que reciben páginas y hooks
{ status, code, message, details, campos, esRed, cancelado }
```

- `cancelado: true` si `axios.isCancel(e)` o `e.code === 'ERR_CANCELED'` (los hooks lo ignoran).
- Sin respuesta: `status: 0, code: 'RED', esRed: true`, mensaje «No se pudo conectar con el servidor. Revisa
  que la API esté encendida en {BASE_URL}.» Timeout (`ECONNABORTED`): «El servidor tardó demasiado…».
- `campos`: solo en 422, objeto `{ [campoNormalizado]: mensaje }` (primer mensaje por campo). Normalizar:
  `"pasajeros[0].documento"` → `"pasajeros.0.documento"`; `campo` vacío/ausente → clave `_general`.
  **No verificado** (el `validate.js` del backend no está en el material): se asume `path.join('.')` de Zod;
  el normalizador acepta ambas notaciones.
- `message`: `MENSAJES[code]` (string o función que recibe `details`) → si no existe, `message` del backend →
  si no, genérico por status (400 «La solicitud no es válida», 403 «No tienes permiso para esta acción», 404
  «No encontramos lo que buscas; puede que ya no exista», 409 «La operación entra en conflicto con el estado
  actual», 500 «Error interno del servidor; intenta de nuevo»).

Tabla `MENSAJES` (completa, copiar):

| Código | HTTP | Mensaje en la UI |
|---|---|---|
| INVALID_JSON | 400 | La solicitud enviada no es válida. Recarga la página e intenta de nuevo. |
| BAD_REQUEST | 400 | La solicitud no es válida. |
| INVALID_ID | 400 | El identificador de la dirección no es válido. |
| UNAUTHENTICATED | 401 | Tu sesión terminó. Inicia sesión de nuevo. |
| CREDENCIALES_INVALIDAS | 401 | Correo o contraseña incorrectos. |
| FORBIDDEN | 403 | No tienes permiso para esta acción. |
| USUARIO_INACTIVO | 403 | Tu usuario está desactivado. Pide al administrador de tu agencia que lo active. |
| AGENCIA_INACTIVA | 403 | Tu agencia está desactivada: solo puedes consultar información. |
| SUSCRIPCION_NO_VIGENTE | 403 | La suscripción de tu agencia no está vigente: solo puedes consultar información. |
| NOT_FOUND | 404 | No encontramos el registro; puede que se haya eliminado. |
| PAYLOAD_TOO_LARGE | 413 | El contenido es demasiado grande. Acorta los textos. |
| VALIDATION_ERROR | 422 | Revisa los campos marcados. |
| DEMASIADAS_SOLICITUDES | 429 | Demasiados intentos desde este equipo. Espera 15 minutos e intenta de nuevo. |
| DUPLICADO | 409 | Ya existe un registro con esos datos (por ejemplo, el mismo documento). |
| EMAIL_DUPLICADO | 409 | Ese correo ya está registrado en ViajaGest. |
| RUC_DUPLICADO | 409 | Ya existe una agencia con ese RUC. |
| PLAN_DUPLICADO | 409 | Ya existe un plan con ese nombre. |
| PLAN_EN_USO | 409 | El plan tiene suscripciones y no se puede eliminar. Desactívalo en su lugar. |
| PLAN_INACTIVO | 409 | El plan elegido está inactivo. Elige otro. |
| PLAN_NO_DISPONIBLE | 409 | El registro público no está disponible ahora. Contacta al administrador de ViajaGest. |
| LIMITE_PLAN | 409 | `(d) => \`Llegaste al límite de tu plan: ${d.limite} ${ETIQ[d.recurso]} (usados: ${d.usados}).\`` con `ETIQ = { usuarios: 'usuarios activos', reservasMes: 'reservas este mes', paquetes: 'paquetes activos' }`; sin details, el texto del backend. |
| AUTOGESTION_NO_PERMITIDA | 409 | No puedes desactivar tu propio usuario ni cambiar tu propio rol. |
| ULTIMO_ADMIN | 409 | La agencia debe conservar al menos un administrador activo. |
| SUSCRIPCION_ACTIVA_EXISTENTE | 409 | La agencia ya tiene otra suscripción activa. |
| SUSCRIPCION_EXPIRADA | 409 | La suscripción ya venció: renuévala en lugar de reactivarla. |
| TRANSICION_INVALIDA | 409 | Ese cambio de estado no está permitido. |
| TIENE_RELACIONES | 409 | El registro tiene datos relacionados y no se puede eliminar. |
| TIENE_RESERVAS | 409 | Tiene reservas asociadas y no se puede eliminar. Desactívalo en su lugar. |
| CUPO_MENOR_OCUPADOS | 409 | `(d) => \`El cupo no puede ser menor que los ${d.ocupados} pasajeros ya reservados.\`` |
| SALIDA_NO_DISPONIBLE | 409 | La salida está cerrada o su paquete está inactivo. Elige otra salida. |
| CUPO_INSUFICIENTE | 409 | `(d) => \`No hay cupo suficiente: quedan ${d.disponibles} y pediste ${d.solicitados}.\`` |
| CLIENTE_INACTIVO | 409 | El cliente está desactivado. Actívalo antes de reservar. |
| ADELANTO_INSUFICIENTE | 409 | `(d) => \`Para confirmar se necesita al menos ${soles(d.adelantoMinimo)} pagado (van ${soles(d.pagado)}).\`` |
| PAGO_EXCEDE_TOTAL | 409 | `(d) => \`El pago supera el saldo pendiente de ${soles(d.saldo)}.\`` |
| RESERVA_CANCELADA | 409 | La reserva está cancelada: no admite pagos. |
| SALDO_PENDIENTE | 409 | `(d) => \`No se puede completar: queda un saldo de ${soles(d.saldo)}.\`` |
| RESERVA_NO_EDITABLE | 409 | Solo se editan o eliminan reservas pendientes y sin pagos. Cancélala en su lugar. |
| TOTAL_MENOR_PAGADO | 409 | `(d) => \`Con esos pasajeros el total (${soles(d.total)}) queda por debajo de lo ya pagado (${soles(d.pagado)}).\`` |
| CONFLICTO_CONCURRENCIA | 409 | Otra operación modificó estos datos al mismo tiempo. Intenta de nuevo. |
| INTERNAL_ERROR | 500 | Error interno del servidor. Intenta de nuevo en unos minutos. |

Cada función del mensaje debe tolerar `details` ausente (vuelve al texto del backend). `soles` =
`formatearSoles` de `utils/formato.js`.

Conflictos que se pintan en un campo (además del aviso general), vía `aplicarErrorApi(err, mapaConflictos)`:
`DUPLICADO → documento` (cliente), `EMAIL_DUPLICADO → email` (o `admin.email`), `RUC_DUPLICADO → ruc` (o
`agencia.ruc`), `PLAN_DUPLICADO → nombre`, `CUPO_MENOR_OCUPADOS → cupoTotal`, `PAGO_EXCEDE_TOTAL → monto`.

### 3.5 Utilidades (`src/utils/`)

| Archivo | Exporta | Reglas |
|---|---|---|
| `formato.js` | `formatearSoles(v)`, `formatearNumero(n)`, `nombreCompleto({nombres, apellidos})`, `formatearLimite(n)` | `formatearSoles` acepta string decimal (`"1500"`, `"1500.5"`, `"1500.00"`) o número; `Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' })` → `S/ 1,500.00`; `null/undefined/''` → `—`. `formatearLimite(null)` → `Ilimitado`. |
| `dinero.js` | `aCentimos(str)`, `deCentimos(int)`, `multiplicar(precio, n)`, `restar(a, b)`, `compararMontos(a, b)`, `esMontoValido(str)` | Aritmética en céntimos enteros, nunca con floats. `deCentimos(150050)` → `"1500.50"`. `esMontoValido`: `/^\d+(\.\d{1,2})?$/`, > 0, ≤ `99999999.99`. |
| `fechas.js` | `hoyLima()`, `mananaLima()`, `formatearFecha('YYYY-MM-DD')`, `formatearFechaHora(iso)`, `diasHasta('YYYY-MM-DD')` | `hoyLima` con `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' })` → `YYYY-MM-DD`. Las fechas `YYYY-MM-DD` **no** pasan por `new Date(str)` (desfase UTC): se parten y se formatean «12 dic 2026». Timestamps ISO (`createdAt`, `fechaPago`) con `timeZone: 'America/Lima'`. |
| `estados.js` | `ESTADOS_RESERVA`, `ESTADOS_SALIDA`, `TIPOS_PAQUETE`, `METODOS_PAGO`, `TIPOS_DOCUMENTO`, `ROLES`, `etiqueta(dominio, valor)`, `tono(dominio, valor)`, `estadoSuscripcion(s)` → `{ texto, tono }` | Tabla 1.4. Arrays de `{ valor, texto }` para selects. |
| `query.js` | `limpiarParams(obj)` | Quita `undefined`, `null`, `''`; recorta strings; booleanos a `'true'/'false'`; números a string. |
| `validacion.js` | validadores que devuelven mensaje o `null` | Sección 3.7. |

### 3.6 Servicios (contratos por endpoint)

Convención: cada función recibe `(…args, { signal } = {})` cuando es GET y pasa `signal` a Axios; las de lista
devuelven `{ items: body.data, meta: body.meta }`; las de un recurso devuelven `body.data`; DELETE devuelve
`undefined`. Parámetros de lista siempre pasan por `limpiarParams`. Paginación: `page` ≥ 1, `limit` 1–100
(UI: 10, 20 o 50).

| Archivo | Función | Método y ruta | Roles | Query / cuerpo | Devuelve (`data`) |
|---|---|---|---|---|---|
| authService | `login({email,password})` | POST /auth/login | público | `email` ≤120, `password` 1–72 | `{ token, tipo:'Bearer', expiraEn, usuario: UsuarioPublico & { agencia: {id,nombre,activa}\|null } }` |
| authService | `registrarAgencia({agencia,admin})` | POST /auth/register-agencia | público | ver Registro | `{ token, tipo, expiraEn, usuario: UsuarioPublico (sin agencia anidada), agencia: Agencia, suscripcion: Suscripcion }` |
| authService | `obtenerPerfil()` | GET /auth/me | todos | — | `UsuarioPublico & { agencia\|null, soloLectura }` |
| authService | `cambiarPassword({passwordActual,passwordNueva})` | PATCH /auth/password | todos | ver Perfil | `{ token, tipo, expiraEn }` |
| clientesService | `listarClientes(params)` | GET /clientes | ADMIN, AGENTE | `page, limit, q`(≤100), `activo` | `Cliente[]` + meta |
| clientesService | `obtenerCliente(id)` | GET /clientes/:id | ADMIN, AGENTE | — | `Cliente` |
| clientesService | `crearCliente(datos)` | POST /clientes | ADMIN, AGENTE | ver Clientes | `Cliente` |
| clientesService | `actualizarCliente(id, datos)` | PUT /clientes/:id | ADMIN, AGENTE | parcial, ≥1 campo | `Cliente` |
| clientesService | `eliminarCliente(id)` | DELETE /clientes/:id | ADMIN | — | 204 |
| paquetesService | `listarPaquetes(params)` | GET /paquetes | ADMIN, AGENTE | `page, limit, destino, tipo, activo, precioMin, precioMax, q` | `Paquete[]` + meta |
| paquetesService | `obtenerPaquete(id)` | GET /paquetes/:id | ADMIN, AGENTE | — | `Paquete` |
| paquetesService | `crearPaquete(datos)` | POST /paquetes | ADMIN | ver Paquetes | `Paquete` |
| paquetesService | `actualizarPaquete(id, datos)` | PUT /paquetes/:id | ADMIN | parcial | `Paquete` |
| paquetesService | `eliminarPaquete(id)` | DELETE /paquetes/:id | ADMIN | — | 204 |
| salidasService | `listarSalidas(params)` | GET /salidas | ADMIN, AGENTE | `page, limit, estado, paqueteId, desde, hasta, conCupo` | `Salida[]` + meta |
| salidasService | `listarSalidasDePaquete(paqueteId, params)` | GET /paquetes/:id/salidas | ADMIN, AGENTE | `page, limit, estado, desde, hasta, conCupo` (sin paqueteId) | `Salida[]` + meta |
| salidasService | `obtenerSalida(id)` | GET /salidas/:id | ADMIN, AGENTE | — | `Salida` |
| salidasService | `crearSalida(paqueteId, datos)` | POST /paquetes/:id/salidas | ADMIN | ver Salidas | `Salida` |
| salidasService | `actualizarSalida(id, datos)` | PUT /salidas/:id | ADMIN | parcial | `Salida` |
| salidasService | `eliminarSalida(id)` | DELETE /salidas/:id | ADMIN | — | 204 |
| reservasService | `listarReservas(params)` | GET /reservas | ADMIN, AGENTE (solo las suyas) | `page, limit, estado, clienteId, salidaId, q`(1–20, busca en código), `desde, hasta` (fecha de creación) | `ReservaLista[]` + meta |
| reservasService | `obtenerReserva(id)` | GET /reservas/:id | ADMIN, AGENTE | — | `ReservaDetalle` |
| reservasService | `crearReserva(datos)` | POST /reservas | ADMIN, AGENTE | ver Reservas | `ReservaDetalle` |
| reservasService | `actualizarReserva(id, datos)` | PUT /reservas/:id | ADMIN, AGENTE | `observaciones` y/o `pasajeros` | `ReservaDetalle` |
| reservasService | `eliminarReserva(id)` | DELETE /reservas/:id | ADMIN, AGENTE | — | 204 |
| reservasService | `cambiarEstadoReserva(id, estado)` | PATCH /reservas/:id/estado | ADMIN, AGENTE (COMPLETADA solo ADMIN) | `{ estado }` | `ReservaDetalle` |
| pagosService | `listarPagos(reservaId)` | GET /reservas/:id/pagos | ADMIN, AGENTE | — | `{ pagos: Pago[], total, pagado, saldo }` |
| pagosService | `registrarPago(reservaId, datos)` | POST /reservas/:id/pagos | ADMIN, AGENTE | ver Pagos | `{ pago, total, pagado, saldo, estadoReserva }` |
| panelService | `obtenerResumen()` | GET /panel/resumen | ADMIN, AGENTE | — | ver Panel |
| usuariosService | `listarUsuarios(params)` | GET /usuarios | ADMIN | `page, limit, q`(≤100), `rol`(ADMIN_AGENCIA\|AGENTE), `activo` | `UsuarioPublico[]` + meta |
| usuariosService | `obtenerUsuario(id)` | GET /usuarios/:id | ADMIN | — | `UsuarioPublico` |
| usuariosService | `crearUsuario(datos)` | POST /usuarios | ADMIN | ver Usuarios | `UsuarioPublico` |
| usuariosService | `actualizarUsuario(id, datos)` | PUT /usuarios/:id | ADMIN | ver Usuarios | **`{ usuario: body.data, aviso: body.meta?.aviso ?? null }`** |
| miAgenciaService | `obtenerMiAgencia()` | GET /mi-agencia | ADMIN | — | `{ agencia, suscripcion\|null, consumo, soloLectura }` |
| planesService | `listarPlanes(params)` | GET /planes | SUPER_ADMIN | `page, limit, activo` | `Plan[]` + meta (orden precio asc) |
| planesService | `obtenerPlan(id)` | GET /planes/:id | SUPER_ADMIN | — | `Plan & { agenciasConSuscripcionActiva }` |
| planesService | `crearPlan(datos)` | POST /planes | SUPER_ADMIN | ver Planes | `Plan` |
| planesService | `actualizarPlan(id, datos)` | PUT /planes/:id | SUPER_ADMIN | parcial | `Plan` |
| planesService | `eliminarPlan(id)` | DELETE /planes/:id | SUPER_ADMIN | — | 204 |
| agenciasService | `listarAgencias(params)` | GET /agencias | SUPER_ADMIN | `page, limit, q`(1–100: nombre, RUC, email), `activa` | `(Agencia & { usuariosActivos })[]` + meta |
| agenciasService | `obtenerAgencia(id)` | GET /agencias/:id | SUPER_ADMIN | — | `Agencia & { suscripciones: Suscripcion[], consumo }` |
| agenciasService | `crearAgencia(datos)` | POST /agencias | SUPER_ADMIN | ver Agencias | `{ agencia, admin, suscripcion }` (ver nota) |
| agenciasService | `actualizarAgencia(id, datos)` | PUT /agencias/:id | SUPER_ADMIN | `nombre, email, telefono, activa` (parcial) | `Agencia` |
| suscripcionesService | `asignarSuscripcion(agenciaId, {planId, dias})` | POST /agencias/:id/suscripciones | SUPER_ADMIN | `planId`, `dias` 1–366 opcional (defecto 30) | Suscripción (forma no verificada) |
| suscripcionesService | `cambiarEstadoSuscripcion(id, estado)` | PATCH /suscripciones/:id | SUPER_ADMIN | `{ estado: 'SUSPENDIDA'\|'ACTIVA' }` | Suscripción (forma no verificada) |
| plataformaService | `obtenerPanelPlataforma()` | GET /panel/plataforma | SUPER_ADMIN | — | ver Panel de plataforma |

Notas de verificación: los controladores, `suscripciones.service.js`, `catalogo/cupos.js` y `utils/dinero.js`
no están en el material. Por eso: (a) tras crear agencia se navega con `data.agencia?.id ?? data.id`;
(b) tras asignar/cambiar suscripción se **recarga** el detalle de la agencia y no se usa el cuerpo devuelto;
(c) los montos pueden llegar como `"1500"` o `"1500.00"` (Decimal de Prisma serializado): todo formateo pasa por
`formatearSoles`/`dinero.js`, nunca se muestra el string crudo; (d) `cupoOcupado` y `cupoDisponible` en `Salida`
se deducen de `panel.service.js` (usa `s.cupoOcupado` y `s.cupoDisponible` de `conDisponibilidad`).

### 3.7 DTOs de respuesta (campos reales)

- **UsuarioPublico**: `id, agenciaId|null, nombre, email, rol, activo, createdAt, updatedAt`.
- **Cliente**: `id, agenciaId, tipoDocumento, documento, nombres, apellidos, email|null, telefono|null, activo, createdAt, updatedAt`. Orden: apellidos, nombres.
- **Paquete**: `id, agenciaId, nombre, destino, descripcion|null, tipo, duracionDias, precioPersona (string), activo, createdAt, updatedAt`.
- **Salida**: `id, agenciaId, paqueteId, fechaSalida 'YYYY-MM-DD', fechaRegreso 'YYYY-MM-DD', cupoTotal, estado, createdAt, updatedAt, paquete: { id, nombre, destino, precioPersona }, cupoOcupado, cupoDisponible`. Orden: fechaSalida asc.
- **ReservaLista**: `id, codigo, estado, total, pagado, saldo, cantidadPasajeros, cliente: { id, nombres, apellidos, documento }, salida: { id, fechaSalida, paquete: { id, nombre, destino } }, creadaPor: { id, nombre }, createdAt`. Orden: createdAt desc.
- **ReservaDetalle**: lo anterior + `precioPersona, observaciones|null, adelantoMinimo, pasajeros: [{ id, tipoDocumento, documento, nombres, apellidos, fechaNacimiento|null }], pagos: Pago[]`.
- **Pago**: `id, agenciaId, reservaId, registradoPorId, monto, metodo, referencia|null, fechaPago (ISO, timestamp), createdAt`.
- **Plan**: `id, nombre, precioMensual, maxUsuarios|null, maxReservasMes|null, maxPaquetes|null, activo, createdAt, updatedAt` (null = ilimitado).
- **Suscripcion**: `id, agenciaId, estado, fechaInicio, fechaFin ('YYYY-MM-DD'), vigente (bool), plan: { id, nombre, precioMensual, maxUsuarios, maxReservasMes, maxPaquetes }, createdAt`.
- **Agencia**: `id, nombre, ruc, email, telefono|null, activa, createdAt, updatedAt, suscripcionActual: Suscripcion|null`.
- **Consumo**: `{ usuarios: { usados, limite|null }, reservasMes: {…}, paquetes: {…} }` (`limite` null = ilimitado **o** sin suscripción vigente).
- **Resumen panel**: `{ reservasPorEstado: { PENDIENTE, CONFIRMADA, COMPLETADA, CANCELADA } (números), ingresosMes: "0.00", salidasProximas: [{ id, fechaSalida, fechaRegreso, cupoTotal, cupoOcupado, cupoDisponible, paquete: { id, nombre, destino, precioPersona } }] }` (abiertas, próximos 30 días, cupo disponible ≤ 5, máx. 10). Para AGENTE, reservas e ingresos son solo los suyos; salidas, de toda la agencia.
- **Panel plataforma**: `{ agencias: { total, activas, inactivas }, suscripciones: { vigentes, activasVencidasPorFecha, suspendidas, vencidas }, planes: [{ id, nombre, precioMensual, agenciasVigentes }], usuariosActivos, ingresoMensualEstimado: "0.00" }`.

### 3.8 Validación del lado del cliente (`utils/validacion.js`)

Solo formato y ayuda; el backend decide. Mensajes en español. Funciones (devuelven `string | null`):

| Función | Regla (alineada con Zod) |
|---|---|
| `requerido(v, msg?)` | no vacío tras `trim` |
| `largoMax(v, n)` | `trim().length ≤ n` |
| `email(v)` | patrón simple `^[^\s@]+@[^\s@]+\.[^\s@]+$`, ≤ 120 |
| `dni(tipo, doc)` | si `tipo === 'DNI'`: `/^\d{8}$/` → «El DNI debe tener 8 dígitos» |
| `ruc(v)` | `/^\d{11}$/` → «El RUC debe tener 11 dígitos» |
| `passwordNueva(v)` | 8–72 caracteres, ≤ 72 bytes (`new TextEncoder().encode(v).length`), al menos una letra `[A-Za-z]` y un dígito |
| `monto(v)` | `esMontoValido` |
| `entero(v, min, max)` | `/^\d+$/` y rango |
| `fecha(v)` | `/^\d{4}-\d{2}-\d{2}$/` y fecha real |

Regla de envío para opcionales: **string vacío → no enviar** el campo en POST; en PUT, si el campo admite
`null` (`email`, `telefono` de cliente/agencia; `descripcion` de paquete; `observaciones` de reserva) y el
usuario lo vació, enviar `null`. `referencia` de pago y `fechaNacimiento` de pasajero **no** admiten null:
se omiten. Enteros (`duracionDias`, `cupoTotal`, `dias`, límites de plan, `planId`, `clienteId`, `salidaId`)
se envían como **number**; montos como **string**.

---

## 4. Autenticación, rutas y roles

### 4.1 `AuthContext`

Estado expuesto por `useAuth()`:

```js
{ estado: 'cargando' | 'autenticado' | 'anonimo', usuario, rol, soloLectura,
  errorArranque,                 // error de red al rehidratar (no borra el token)
  login, registrar, logout, refrescarPerfil, actualizarToken, marcarSoloLectura }
```

- **Arranque**: si `leerToken()` → `estado: 'cargando'` → `obtenerPerfil()`. Éxito → `autenticado`. 401 → el
  interceptor ya borró la sesión → `anonimo`. Error de red → `errorArranque` y pantalla completa `ErrorState`
  con «Reintentar» (no se borra el token). Sin token → `anonimo`.
- **`login(email, password)`**: `authService.login` → `guardarSesion` → `obtenerPerfil()` (para tener
  `soloLectura`) → `autenticado`; devuelve el usuario. Errores se relanzan para el formulario.
- **`registrar({agencia, admin})`**: igual que login, con `registrarAgencia`; devuelve también `suscripcion`
  para el toast.
- **`logout(aviso?)`**: `borrarSesion()`, `usuario = null`, `navigate('/login', { replace: true, state: { aviso } })`.
  No hay endpoint de logout (JWT sin estado).
- **Vencimiento**: `setTimeout` hasta `expiraEn` (máx. 2^31−1 ms) → `logout('Tu sesión venció. Inicia sesión de nuevo.')`.
- **Eventos**: escucha `vg:sesion-expirada` → `logout('Tu sesión terminó o fue cerrada desde otro lugar. Inicia sesión de nuevo.')`;
  escucha `vg:solo-lectura` → `soloLectura = true`.
- **`actualizarToken({token, expiraEn})`**: tras `PATCH /auth/password`; reprograma el temporizador.
- **`refrescarPerfil()`**: vuelve a pedir `/auth/me` (tras editar el propio nombre/email).

### 4.2 Rutas (`AppRoutes.jsx`, lote 0 las declara todas)

| Ruta | Página (archivo) | Roles | Lote |
|---|---|---|---|
| `/login` | `pages/auth/LoginPage.jsx` | público (PublicOnlyRoute) | 0 |
| `/registro` | `pages/auth/RegistroPage.jsx` | público (PublicOnlyRoute) | 0 |
| `/` | redirección a `rutaInicio(rol)` | autenticado | 0 |
| `/panel` | `pages/panel/PanelPage.jsx` | ADMIN_AGENCIA, AGENTE | 2 |
| `/clientes` | `pages/clientes/ClientesPage.jsx` | ADMIN_AGENCIA, AGENTE | 1 |
| `/clientes/:id` | `pages/clientes/ClienteDetallePage.jsx` | ADMIN_AGENCIA, AGENTE | 1 |
| `/paquetes` | `pages/paquetes/PaquetesPage.jsx` | ADMIN_AGENCIA, AGENTE | 1 |
| `/paquetes/:id` | `pages/paquetes/PaqueteDetallePage.jsx` | ADMIN_AGENCIA, AGENTE | 1 |
| `/salidas` | `pages/salidas/SalidasPage.jsx` | ADMIN_AGENCIA, AGENTE | 1 |
| `/reservas` | `pages/reservas/ReservasPage.jsx` | ADMIN_AGENCIA, AGENTE | 2 |
| `/reservas/nueva` | `pages/reservas/NuevaReservaPage.jsx` | ADMIN_AGENCIA, AGENTE | 2 |
| `/reservas/:id` | `pages/reservas/ReservaDetallePage.jsx` | ADMIN_AGENCIA, AGENTE | 2 |
| `/reservas/:id/editar` | `pages/reservas/EditarReservaPage.jsx` | ADMIN_AGENCIA, AGENTE | 2 |
| `/usuarios` | `pages/usuarios/UsuariosPage.jsx` | ADMIN_AGENCIA | 3 |
| `/mi-agencia` | `pages/miAgencia/MiAgenciaPage.jsx` | ADMIN_AGENCIA | 3 |
| `/perfil` | `pages/perfil/PerfilPage.jsx` | todos | 3 |
| `/plataforma` | `pages/plataforma/PlataformaPanelPage.jsx` | SUPER_ADMIN | H2 |
| `/plataforma/planes` | `pages/plataforma/PlanesPage.jsx` | SUPER_ADMIN | H2 |
| `/plataforma/agencias` | `pages/plataforma/AgenciasPage.jsx` | SUPER_ADMIN | 3 |
| `/plataforma/agencias/nueva` | `pages/plataforma/AgenciaNuevaPage.jsx` | SUPER_ADMIN | 3 |
| `/plataforma/agencias/:id` | `pages/plataforma/AgenciaDetallePage.jsx` | SUPER_ADMIN | 3 |
| `/sin-permiso` | `pages/sistema/SinPermisoPage.jsx` | autenticado | 0 |
| `*` | `pages/sistema/NoEncontradoPage.jsx` | — | 0 |

Las rutas privadas van dentro de `<ProtectedRoute>` → `<AppLayout>` (con `<Outlet/>`). Las páginas se importan
con `React.lazy` + `<Suspense fallback={<Spinner pantalla/>}>` (aligera el build).

`ProtectedRoute({ roles, children })`: `cargando` → `<Spinner pantalla etiqueta="Cargando tu sesión"/>`;
`anonimo` → `<Navigate to="/login" state={{ from: location }} replace/>`; rol fuera de `roles` →
`<Navigate to="/sin-permiso" replace/>`. `PublicOnlyRoute`: autenticado → `rutaInicio(rol)`.

`permisos.js`: `rutaInicio(rol)` → `SUPER_ADMIN: '/plataforma'`, otros `'/panel'`. `puede(usuario, accion)`
con las acciones de la matriz 4.4 (p. ej. `'clientes.eliminar'`, `'paquetes.escribir'`, `'reservas.completar'`,
`'usuarios.gestionar'`). Tras login: si `location.state.from` es una ruta permitida para el rol, ir ahí; si no,
`rutaInicio`.

### 4.3 Menú lateral (`menu.js`)

| Rol | Ítems (en orden) |
|---|---|
| SUPER_ADMIN | Panel de plataforma (`/plataforma`), Agencias, Planes, Mi perfil |
| ADMIN_AGENCIA | Panel, Reservas, Clientes, Paquetes, Salidas, Usuarios, Mi agencia, Mi perfil |
| AGENTE | Panel, Mis reservas (`/reservas`), Clientes, Paquetes, Salidas, Mi perfil |

Topbar: nombre de la agencia (o «Plataforma ViajaGest»), nombre del usuario, etiqueta de rol y botón
«Cerrar sesión». Ítem activo: barra izquierda de 3 px `--vg-cochinilla` + fondo `--vg-lago-profundo-2`,
`aria-current="page"` (NavLink).

### 4.4 Matriz pantalla × rol × acción

«Escritura» = deshabilitada (no oculta) con `title` y `aria-describedby` al banner cuando `soloLectura`.

| Pantalla / acción | SUPER_ADMIN | ADMIN_AGENCIA | AGENTE |
|---|---|---|---|
| Panel de agencia | — (redirige) | Ve todo | Ve solo sus reservas/ingresos |
| Clientes: ver, buscar, crear, editar, activar/desactivar | — | Sí (escritura) | Sí (escritura) |
| Clientes: eliminar | — | Sí (escritura) | **Oculto** |
| Paquetes y salidas: ver y filtrar | — | Sí | Sí |
| Paquetes y salidas: crear, editar, activar, cerrar, eliminar | — | Sí (escritura) | **Oculto** |
| Reservas: ver | — | Todas | Solo las suyas (título «Mis reservas»; columna «Creada por» oculta) |
| Reservas: crear, editar (PENDIENTE), eliminar (PENDIENTE sin pagos), confirmar, cancelar | — | Sí (escritura) | Sí (escritura) |
| Reservas: completar | — | Sí (escritura) | **Oculto** |
| Pagos: ver y registrar | — | Sí (registrar = escritura) | Sí |
| Usuarios | — | Sí (escritura) | Sin menú; ruta → /sin-permiso |
| Mi agencia | — | Sí (solo lectura por diseño) | Sin menú; ruta → /sin-permiso |
| Mi perfil y cambiar contraseña | Sí | Sí (**permitido** aunque `soloLectura`) | Sí (ídem) |
| Plataforma: panel, planes, agencias, suscripciones | Sí | Sin menú; → /sin-permiso | Ídem |

### 4.5 Banner de solo lectura

Se muestra bajo el topbar cuando `soloLectura` (tono aviso, `role="status"`, `id="vg-banner-solo-lectura"`):
«Tu agencia está en modo consulta: la suscripción no está vigente o la agencia está desactivada. Puedes ver la
información, pero no registrar cambios.» ADMIN añade enlace «Ver Mi agencia». No se puede cerrar.

---

## 5. Pantallas

Comunes a toda lista: filtros y página en la URL (`useSearchParams`, sobreviven al «atrás»); cambiar un filtro
vuelve a `page=1`; búsqueda de texto con `SearchInput` (debounce 300 ms); primera carga con `Skeleton` de 5
filas; recargas conservan los datos con un `Spinner` pequeño en el encabezado; error → `ErrorState` con
«Reintentar»; vacío sin filtros → `EmptyState` con acción de crear (si el rol puede); vacío con filtros →
«Ningún resultado con estos filtros» + «Limpiar filtros»; `Pagination` con `meta`. Toda mutación: botón con
`cargando`, toast de éxito con el mismo verbo, errores 422 en campos y el resto en un `Alert` dentro del modal/
formulario (o toast si la acción no tiene formulario). Al eliminar el último ítem de una página > 1, ir a la
página anterior. Eliminar siempre pide `ConfirmDialog` con el nombre del registro.

### 5.1 Login (`/login`)

- Campos: `email` (type email, autocomplete `username`, requerido), `password` (autocomplete `current-password`,
  requerido, con botón «Mostrar»). Validación cliente: requeridos.
- Enviar → `login`. Errores: 401 `CREDENCIALES_INVALIDAS` y 403 `USUARIO_INACTIVO` en `Alert` arriba del
  formulario; 429 con su mensaje; red con mensaje de red. 422 por campo.
- Muestra `location.state.aviso` (sesión vencida, contraseña cambiada) en un `Alert` info.
- Enlace «Registrar mi agencia» → `/registro`. Sin datos de prueba precargados.

### 5.2 Registro de agencia (`/registro`)

- Dos grupos (`fieldset` + `legend`): «Datos de la agencia» → `agencia.nombre` (1–120), `agencia.ruc`
  (11 dígitos), `agencia.email` (email ≤120), `agencia.telefono` (≤20, opcional; vacío → omitir).
  «Tu usuario administrador» → `admin.nombre` (1–120), `admin.email`, `admin.password` (política), y
  `confirmarPassword` (solo cliente, no se envía). Ayuda bajo la contraseña: «8 a 72 caracteres, con letras y números».
- Cuerpo: `{ agencia: { nombre, ruc, email, telefono? }, admin: { nombre, email, password } }`.
- Éxito → `registrar` → `/panel` con toast «Agencia registrada. Tu suscripción de prueba vence el {formatearFecha(suscripcion.fechaFin)}.»
- Errores: 422 → campos con claves `agencia.ruc`, `admin.email`, etc.; 409 `RUC_DUPLICADO` → `agencia.ruc`,
  `EMAIL_DUPLICADO` → `admin.email`, `PLAN_NO_DISPONIBLE` → Alert; 429.

### 5.3 Panel de agencia (`/panel`) — lote 2

- `obtenerResumen()`. Título «Panel» y subtítulo con el mes actual («Diciembre 2026»).
- Fila de `StatCard`: «Ingresos del mes» (`ingresosMes`, cifra grande) y una por estado de reserva con su
  conteo; cada tarjeta de estado enlaza a `/reservas?estado=X`. Para AGENTE las etiquetas dicen «Tus reservas…».
- Barra apilada horizontal (CSS, 12 px de alto, `role="img"` con `aria-label` que enumera los conteos) con
  la proporción por estado y leyenda con texto + cifra. Si el total es 0, no se dibuja la barra: `EmptyState`
  breve «Aún no hay reservas» + «Crear reserva».
- «Salidas próximas con pocos cupos»: tabla (paquete, destino, salida, regreso, `ProgressBar` ocupado/total,
  «Quedan N»); fila enlaza a `/paquetes/{paquete.id}`. Vacío: «No hay salidas con pocos cupos en los próximos 30 días.»
- Estados: skeleton de tarjetas, ErrorState, vacío por bloque.

### 5.4 Clientes (`/clientes`, `/clientes/:id`) — lote 1

- Lista: columnas Nombre (apellidos, nombres), Documento (tipo + número), Email, Teléfono, Estado (Badge),
  Acciones (Editar, Activar/Desactivar, Eliminar solo ADMIN). Filtros: `q` (busca nombre, apellido, documento
  o email), `activo` (Todos / Activos / Inactivos). Fila → `/clientes/:id`.
- `ClienteFormModal` (crear y editar; archivo `components/clientes/ClienteFormModal.jsx`) — contrato fijo:
  `<ClienteFormModal abierto cliente={Cliente|null} alCerrar={fn} alGuardar={(clienteGuardado) => {}} />`.
  Campos: `tipoDocumento` (select, defecto DNI), `documento` (1–20; DNI 8 dígitos), `nombres` (1–80),
  `apellidos` (1–80), `email` (opcional, formato, ≤120), `telefono` (opcional ≤20). Crear: POST sin vacíos.
  Editar: PUT solo con campos cambiados (si no cambió nada, cerrar sin petición); vaciado de email/teléfono → `null`.
  409 `DUPLICADO` → campo `documento` «Ya existe un cliente con ese documento».
- Activar/Desactivar: `PUT { activo: !activo }` con toast «Cliente desactivado/activado».
- Eliminar (ADMIN): ConfirmDialog; 409 `TIENE_RESERVAS` → el diálogo muestra el mensaje y ofrece
  «Desactivar cliente» (PUT `{ activo:false }`).
- Detalle: datos del cliente (`obtenerCliente`) + «Reservas del cliente» con `listarReservas({ clienteId, page, limit: 10 })`
  (para AGENTE solo las suyas; texto de ayuda lo aclara) + botón «Nueva reserva» → `/reservas/nueva?clienteId=:id`
  (deshabilitado si el cliente está inactivo, con explicación). 404 → `ErrorState` «Cliente no encontrado» + volver.

### 5.5 Paquetes (`/paquetes`, `/paquetes/:id`) — lote 1

- Lista: Nombre, Destino, Tipo, Duración («5 días»), Precio por persona, Estado. Filtros: `q`, `destino`
  (texto, debounce), `tipo`, `activo`, `precioMin`, `precioMax` (inputs numéricos con `inputMode="decimal"`;
  validar formato y min ≤ max antes de pedir; si no, mensaje junto al filtro y no se dispara la petición).
- `PaqueteFormModal` (solo ADMIN): `nombre` (1–120), `destino` (1–80), `descripcion` (textarea ≤5000,
  contador), `tipo` (NACIONAL/INTERNACIONAL, requerido), `duracionDias` (entero ≥1 → number), `precioPersona`
  (monto > 0, ≤ 99,999,999.99, string), `activo` (checkbox, defecto true). PUT parcial con cambios.
  409 `LIMITE_PLAN` en Alert (crear o reactivar).
- Activar/Desactivar (ADMIN): PUT `{ activo }` (reactivar puede dar `LIMITE_PLAN`).
- Eliminar (ADMIN): confirmación avisa que **también se eliminan sus salidas sin reservas**; 409 `TIENE_RESERVAS`
  → ofrecer «Desactivar paquete».
- Detalle: ficha del paquete + sección «Salidas» con `listarSalidasDePaquete(id, { page, limit, estado })`
  (tabla igual a la de Salidas sin columna paquete) + «Nueva salida» (ADMIN, solo si el paquete está activo) que
  abre `SalidaFormModal` con el paquete fijo. Cada salida ABIERTA con cupo: enlace «Reservar» →
  `/reservas/nueva?salidaId=:sid` (todos los roles de agencia).

### 5.6 Salidas (`/salidas`) — lote 1

- Columnas: Paquete (nombre + destino), Salida, Regreso, Cupo (`ProgressBar` `cupoOcupado/cupoTotal` +
  «N libres»), Estado, Acciones (ADMIN: Editar, Cerrar/Abrir, Eliminar).
- Filtros: `estado`, `desde`, `hasta` (date; validar desde ≤ hasta), `conCupo` (Todas / Con cupo / Sin cupo),
  `paqueteId` (select con `listarPaquetes({ limit: 100 })`, opción «Todos»).
- `SalidaFormModal` (ADMIN; contrato `<SalidaFormModal abierto salida={Salida|null} paqueteFijo={Paquete|null} alCerrar alGuardar/>`):
  crear → select de paquete (activos, `limit 100`) salvo `paqueteFijo`; `fechaSalida` (date, `min = mananaLima()`,
  «debe ser futura»), `fechaRegreso` (≥ fechaSalida), `cupoTotal` (entero 1–100000), `estado` (defecto ABIERTA).
  Editar: PUT con cambios; si la fecha de salida no cambia no se exige futura; `cupoTotal` con ayuda «Ocupados: N;
  no puede bajar de ahí» (`min = max(1, cupoOcupado)`). 422 `fechaSalida`/`fechaRegreso`; 409 `CUPO_MENOR_OCUPADOS` → `cupoTotal`.
- Cerrar/Abrir: PUT `{ estado }`. Eliminar: confirmación; 409 `TIENE_RESERVAS` → sugerir «Cerrar salida».

### 5.7 Reservas — lote 2

**Lista (`/reservas`)**: Código, Cliente, Paquete y fecha de salida, Pasajeros, Total, Saldo, Estado,
Creada por (solo ADMIN), Creada (fecha). Filtros: `q` (código, 1–20 caracteres; recortar a 20), `estado`,
`desde`/`hasta` (fecha de creación; ayuda «Fecha en que se registró la reserva»). Acepta `clienteId` y
`salidaId` desde la URL y muestra un chip «Cliente #id ✕» para quitarlo. Botón «Nueva reserva» (escritura).

**Asistente nueva reserva (`/reservas/nueva`)** — pasos reales en secuencia (aquí sí procede numerarlos):
1. **Cliente**: `SearchInput` → `listarClientes({ q, activo: true, limit: 10 })`; lista seleccionable (radio).
   Botón «Registrar cliente nuevo» abre `ClienteFormModal`; al guardar queda seleccionado. Si llega
   `?clienteId=`, se precarga con `obtenerCliente`.
2. **Salida**: filtro de paquete (select activos) y lista de `listarSalidas({ estado: 'ABIERTA', conCupo: true, desde: mananaLima(), paqueteId?, limit: 10, page })`
   con fecha, paquete, precio por persona y cupo libre. Si llega `?salidaId=`, precargar con `obtenerSalida`
   (si está cerrada o sin cupo, avisar y pedir otra).
3. **Pasajeros**: `PasajerosEditor` (componente del lote 2, reutilizado en editar). Filas dinámicas: `tipoDocumento`,
   `documento`, `nombres`, `apellidos`, `fechaNacimiento` (opcional, date, `max = hoyLima()`). Mínimo 1, máximo
   `min(20, cupoDisponible)`; botón «Agregar pasajero» deshabilitado al tope con el motivo. «Usar datos del
   cliente» rellena la primera fila. Validación por fila (DNI 8 dígitos, requeridos, largos) y documento repetido
   (`tipo:DOCUMENTO` en mayúsculas) → «Documento repetido en la reserva». Total en vivo:
   `multiplicar(salida.paquete.precioPersona, n)` con texto «{n} × S/ X = S/ Y» (`aria-live="polite"`).
4. **Revisión**: resumen, `observaciones` (textarea opcional ≤1000; vacío → omitir), total, aviso «El total final
   lo calcula el sistema con el precio vigente del paquete». «Crear reserva».
- Cuerpo: `{ clienteId, salidaId, observaciones?, pasajeros: [{ tipoDocumento, documento, nombres, apellidos, fechaNacimiento? }] }`.
- Éxito → `/reservas/:id` + toast «Reserva {codigo} creada».
- Errores: 422 con `pasajeros.{i}.{campo}` → volver al paso 3 y marcar la fila; 409 `CUPO_INSUFICIENTE` (volver
  al paso 2 y recargar salidas), `SALIDA_NO_DISPONIBLE`, `CLIENTE_INACTIVO`, `LIMITE_PLAN`; 404 cliente/salida.
- Navegación entre pasos con «Atrás/Siguiente»; el indicador de pasos usa `aria-current="step"`; al cambiar de
  paso, el foco va al título del paso.

**Detalle (`/reservas/:id`)**: cabecera con código, Badge de estado, cliente (enlace), paquete y fechas, creada
por y fecha. Bloques: «Pasajeros» (tabla), «Resumen de pago» (total, pagado, saldo, adelanto mínimo para
confirmar y cuánto falta; `ProgressBar` pagado/total con marca en el adelanto), «Pagos» (`PagosPanel`),
«Observaciones». Acciones según estado (`CambioEstadoAcciones`):

| Estado | Acciones visibles | Condición para habilitar |
|---|---|---|
| PENDIENTE | Registrar pago, Confirmar reserva, Editar, Cancelar reserva, Eliminar | Confirmar: `pagado ≥ adelantoMinimo` (si no, deshabilitado con «Falta S/ X de adelanto»); Eliminar: sin pagos (si hay, oculto y nota «Tiene pagos: cancélala en su lugar») |
| CONFIRMADA | Registrar pago (si saldo > 0), Completar reserva (solo ADMIN), Cancelar reserva | Completar: `saldo == 0` (si no, deshabilitado con «Queda saldo de S/ X») |
| COMPLETADA, CANCELADA | ninguna (texto «Reserva cerrada») | — |

Confirmar, Completar y Cancelar → `ConfirmDialog` (Cancelar en variante peligro: «Los cupos se liberan y los
pagos registrados se conservan») → `cambiarEstadoReserva` → el detalle se reemplaza por la respuesta; toast
«Reserva confirmada/completada/cancelada». 409 `TRANSICION_INVALIDA`, `ADELANTO_INSUFICIENTE`, `SALDO_PENDIENTE`
→ toast de error + recargar detalle. Eliminar → `eliminarReserva` → `/reservas` + toast «Reserva eliminada».
404 (incluida reserva de otro agente) → «Reserva no encontrada».

**Editar (`/reservas/:id/editar`)**: solo si `estado === 'PENDIENTE'` (si no, mensaje y enlace al detalle).
`observaciones` (vaciar → `null`) y `PasajerosEditor` precargado **sin `id`**; máximo de filas
`min(20, cantidadPasajeros + cupoDisponible)` con `obtenerSalida(reserva.salida.id)`. Total en vivo con
`reserva.precioPersona` (precio guardado, no el del paquete). Si los pasajeros no cambiaron, no enviarlos.
Errores 409 `CUPO_INSUFICIENTE`, `TOTAL_MENOR_PAGADO`, `RESERVA_NO_EDITABLE`.

### 5.8 Pagos (dentro del detalle) — lote 2

- `PagosPanel({ reservaId, reserva, alCambiar })`: carga `listarPagos(reservaId)`; tabla Fecha
  (`formatearFechaHora(fechaPago)`), Método, Referencia, Monto; pie con total pagado y saldo. Texto «Los pagos
  no se pueden editar ni eliminar». Vacío: «Aún no hay pagos registrados».
- `PagoFormModal`: `monto` (monto válido y ≤ saldo con `compararMontos`; botón «Pagar saldo» rellena el saldo y
  «Pagar adelanto» rellena lo que falta para el adelanto si estado PENDIENTE), `metodo` (requerido), `referencia`
  (opcional ≤80; omitir si vacío), `fechaPago` (date opcional, `max = hoyLima()`, ayuda «Si lo dejas vacío se usa
  hoy»). Envío `{ monto: string, metodo, referencia?, fechaPago? }`. Éxito → toast «Pago de S/ X registrado» y
  `alCambiar()` (recarga detalle y pagos). Si con el pago se alcanza el adelanto y la reserva está PENDIENTE,
  el toast añade «Ya puedes confirmar la reserva». Errores: 409 `PAGO_EXCEDE_TOTAL` (campo monto),
  `RESERVA_CANCELADA`.
- Registrar pago no se ofrece en CANCELADA ni COMPLETADA, ni con saldo 0.

### 5.9 Usuarios de la agencia (`/usuarios`) — lote 3

- Lista: Nombre, Email, Rol, Estado, Acciones (Editar, Activar/Desactivar). Filtros: `q` (nombre o email),
  `rol` (Todos/Administrador/Agente), `activo`. La fila propia muestra «(tú)».
- `UsuarioFormModal`: crear → `nombre` (1–120), `email`, `password` (política), `rol` (ADMIN_AGENCIA|AGENTE);
  cuerpo exacto `{ nombre, email, password, rol }` (nunca `activo`). Editar → carga `obtenerUsuario(id)`;
  `nombre`, `email`, `rol`, sección plegada «Cambiar contraseña» con `password` nueva; si es **el propio
  usuario**: el select de rol está deshabilitado («No puedes cambiar tu propio rol»), aparece `passwordActual`
  (requerida si hay `password`) y un aviso «Al cambiar tu contraseña aquí se cerrará tu sesión. Para mantenerla
  usa Mi perfil» con enlace. Enviar solo cambios; `passwordActual` solo junto con `password` y solo si es propio.
- Respuesta de PUT: si `aviso` → toast info con el texto. Si se cambió la propia contraseña → `logout('Tu
  contraseña cambió. Inicia sesión de nuevo.')`. Si se editó el propio nombre/email → `refrescarPerfil()`.
- Activar/Desactivar: PUT `{ activo }`; en la fila propia el botón está deshabilitado («No puedes desactivarte»).
  Desactivar pide confirmación: «Se cerrarán sus sesiones abiertas».
- Errores: 409 `EMAIL_DUPLICADO` → email; `ULTIMO_ADMIN`, `AUTOGESTION_NO_PERMITIDA`, `LIMITE_PLAN` → Alert;
  422 `passwordActual`.
- No hay DELETE de usuarios (no existe en la API): no se muestra.

### 5.10 Mi agencia (`/mi-agencia`) — lote 3

- `obtenerMiAgencia()`. Bloques: «Datos» (nombre, RUC, email, teléfono, Badge activa/desactivada; texto «Para
  cambiar estos datos contacta al administrador de ViajaGest»), «Suscripción» (plan, precio mensual, inicio,
  fin, `estadoSuscripcion`, «Quedan N días» o «Venció hace N días»; sin suscripción: EmptyState «Tu agencia no
  tiene suscripción»), «Consumo del plan» con tres `ProgressBar` (Usuarios activos, Reservas este mes, Paquetes
  activos): `usados / limite`; `limite === null` → texto «{usados} · Ilimitado» sin barra (si además no hay
  suscripción vigente: «Sin límite vigente»). Barra en tono aviso ≥ 80 %, peligro al 100 %.

### 5.11 Mi perfil (`/perfil`) — lote 3

- Datos de `useAuth().usuario` (nombre, email, rol, agencia). Formulario «Cambiar contraseña»:
  `passwordActual` (requerida), `passwordNueva` (política y distinta de la actual), `confirmarPassword` (solo
  cliente). `cambiarPassword` → `actualizarToken(respuesta)` → limpiar formulario → toast «Contraseña
  actualizada. Las otras sesiones abiertas se cerraron.» 422 `passwordActual` («La contraseña actual no es
  correcta») y `passwordNueva`. No se bloquea con `soloLectura`.

### 5.12 Zona SUPER_ADMIN

**Panel de plataforma (`/plataforma`) — H2**: `obtenerPanelPlataforma()`. StatCards: Agencias (total como valor y,
como detalle, dos líneas separadas: «N activas» y «M desactivadas»),
Suscripciones vigentes, Vencidas por fecha, Suspendidas, Vencidas, Usuarios activos, Ingreso mensual estimado.
Tabla «Planes»: nombre, precio mensual, agencias vigentes con barra proporcional al máximo. Enlaces a Agencias y Planes.

**Planes (`/plataforma/planes`) — H2**: lista (Nombre, Precio mensual, Usuarios, Reservas/mes, Paquetes
— `formatearLimite`, Estado) con filtro `activo`. `PlanFormModal`: `nombre` (1–50), `precioMensual` (monto),
tres límites, cada uno con input entero (1–2147483647) + checkbox «Ilimitado» (marcado → `null` y input
deshabilitado), `activo`. **Crear exige enviar los tres límites** (number o `null`); editar envía cambios.
Eliminar: antes de confirmar, `obtenerPlan(id)` para mostrar «N agencias con suscripción activa»; 409
`PLAN_EN_USO` → ofrecer «Desactivar plan» (PUT `{ activo:false }`). 409 `PLAN_DUPLICADO` → nombre.

**Agencias (`/plataforma/agencias`) — lote 3**: lista (Nombre, RUC, Plan actual, Suscripción con
`estadoSuscripcion` y fecha fin, Usuarios activos, Estado) con filtros `q` y `activa`; fila → detalle; botón
«Nueva agencia».

**Nueva agencia (`/plataforma/agencias/nueva`) — lote 3**: tres `fieldset`: Agencia (`agencia.nombre`,
`agencia.ruc`, `agencia.email`, `agencia.telefono`), Administrador (`admin.nombre`, `admin.email`,
`admin.password`), Suscripción (`suscripcion.planId` select de `listarPlanes({ activo: true, limit: 100 })`
mostrando precio y límites; `suscripcion.dias` entero 1–366, defecto 30). Cuerpo
`{ agencia, admin, suscripcion: { planId, dias } }`. Éxito → detalle + toast «Agencia creada». Errores:
`RUC_DUPLICADO` → `agencia.ruc`, `EMAIL_DUPLICADO` → `admin.email`, `PLAN_INACTIVO`, 404 plan.

**Detalle de agencia (`/plataforma/agencias/:id`) — lote 3**: datos + Badge; «Editar datos» (modal:
`nombre`, `email`, `telefono`; el RUC se muestra pero no se edita); «Desactivar/Activar agencia» (confirmación:
«Sus usuarios quedarán en modo consulta») → PUT `{ activa }`. «Consumo del plan» (mismas barras que Mi
agencia; componente `ConsumoPlan` del lote 3 compartido por ambas páginas). Sección **Suscripciones**
(`SuscripcionesSeccion`): historial (`suscripciones`, más reciente primero: plan, inicio, fin, estado) con
acciones por fila: ACTIVA → «Suspender» (PATCH `SUSPENDIDA`); SUSPENDIDA → «Reactivar» (PATCH `ACTIVA`);
VENCIDA → ninguna. Formulario «Asignar o renovar plan» (`planId`, `dias` 1–366; ayuda «Si la suscripción
vigente es del mismo plan, se suman los días que quedan»). Tras cada acción: recargar el detalle. Errores 409
`SUSCRIPCION_ACTIVA_EXISTENTE`, `SUSCRIPCION_EXPIRADA`, `TRANSICION_INVALIDA`, `PLAN_INACTIVO`.

### 5.13 Sistema

`SinPermisoPage`: «No tienes acceso a esta sección con tu rol» + botón «Ir al inicio» (`rutaInicio`).
`NoEncontradoPage`: «Esta página no existe» + «Ir al inicio».

---

## 6. Componentes compartidos y hooks (lote 0)

Todos en `src/components/ui/` con su `.css` (prefijo `vg-`). Props en español.

| Componente | Props | Notas |
|---|---|---|
| `Button` | `variante: 'primario'\|'secundario'\|'peligro'\|'fantasma'`, `tamano: 'md'\|'sm'`, `cargando`, `escritura` (bool), `icono`, `type='button'`, resto a `<button>` | `cargando` → `aria-busy`, spinner y deshabilitado. `escritura && soloLectura` → deshabilitado + `title` + `aria-describedby="vg-banner-solo-lectura"`. `ButtonLink` (mismo estilo, envuelve `Link`). Alto 36 px (sm 30). |
| `Field` | `etiqueta`, `nombre`, `error`, `ayuda`, `requerido`, `children` (render prop opcional) | Genera `id`, `aria-invalid`, `aria-describedby` (ayuda y error), asterisco visual + «(obligatorio)» en `sr-only`. |
| `Input`, `Textarea`, `Select` | `etiqueta`, `nombre`, `valor`, `alCambiar(nombre, valor)`, `error`, `ayuda`, `requerido`, `opciones` (Select: `[{valor, texto}]`, `vacio='Selecciona…'`), `maxLength`, `contador` (Textarea) + resto | Construidos sobre `Field`. |
| `Checkbox` | `etiqueta`, `nombre`, `marcado`, `alCambiar`, `ayuda` | |
| `Modal` | `abierto`, `titulo`, `alCerrar`, `children`, `pie`, `ancho: 'sm'\|'md'\|'lg'` | Portal en `document.body`, `role="dialog"`, `aria-modal`, `aria-labelledby`, foco inicial en el primer campo, trampa de foco, Esc y clic en fondo cierran (salvo `bloquearCierre` durante envío), devuelve el foco al disparador. |
| `ConfirmDialog` | `abierto`, `titulo`, `mensaje`, `textoConfirmar`, `variante: 'normal'\|'peligro'`, `cargando`, `error`, `alConfirmar`, `alCerrar`, `accionSecundaria: { texto, alHacer }` | Usa `Modal` (sm). `error` en Alert dentro (para 409 con alternativa). |
| `Alert` | `tono: 'info'\|'exito'\|'aviso'\|'peligro'`, `titulo`, `children` | `role="alert"` si peligro, `status` si no. |
| `DataTable` | `columnas: [{ clave, titulo, render?(fila), alinear?: 'izq'\|'der', ocultarEnMovil? }]`, `filas`, `claveFila(fila)`, `alClicFila?`, `titulo` (caption sr-only), `cargando` (overlay) | `<table>` semántica; `th scope="col"`; montos a la derecha con tabular-nums. < 720 px: cada fila es tarjeta (`td::before { content: attr(data-etiqueta) }`). Fila clicable también con Enter (el primer dato es un `Link`, no un `tr` con onClick solo). |
| `ListaEstado` | `cargando`, `error`, `vacio`, `alReintentar`, `skeleton` (filas), `vacioProps`, `children` | Orquesta Skeleton / ErrorState / EmptyState / contenido. |
| `Pagination` | `meta`, `alCambiarPagina`, `alCambiarLimite`, `limites=[10,20,50]` | `<nav aria-label="Paginación">`; «Anterior/Siguiente», «Página X de Y», «N resultados». Oculta si `totalPages ≤ 1` pero mantiene el total. |
| `StatusBadge` | `dominio`, `valor` (o `texto` + `tono`) | Usa `utils/estados.js`. |
| `EmptyState` | `titulo`, `descripcion`, `accion` (nodo) | |
| `ErrorState` | `error` (normalizado), `alReintentar`, `titulo?` | Muestra `error.message`; 403 sin reintento con enlace al inicio. |
| `Spinner` | `tamano`, `etiqueta` (sr-only, defecto «Cargando»), `pantalla` (centrado a pantalla completa) | `role="status"`. |
| `Skeleton` | `filas`, `columnas`, `variante: 'tabla'\|'tarjetas'` | `aria-hidden`; sin animación con reduced-motion. |
| `PageHeader` | `titulo`, `descripcion?`, `acciones?`, `migas?: [{texto, a}]` | `h1` único por página. |
| `StatCard` | `etiqueta`, `valor`, `detalle?`, `tono?`, `a?` (enlace) | Valor en `--vg-texto-3xl` tabular. |
| `ProgressBar` | `valor`, `maximo`, `etiqueta`, `mostrarTexto`, `marca?` (posición del adelanto), `umbrales={aviso:0.8, peligro:1}` o `invertido` (cupo: el peligro es estar lleno) | `role="progressbar"` con `aria-valuenow/min/max` y `aria-valuetext`. |
| `ReadOnlyBanner` | — | Lee `useAuth()`. |
| `SearchInput` | `valor`, `alCambiar(valor)` (ya con debounce), `etiqueta`, `placeholder`, `retardo=300` | Estado local + `useDebounce`; botón limpiar; `type="search"`. |
| `FiltrosBar` | `children`, `alLimpiar`, `hayFiltros` | Fila con wrap; en móvil columna. |
| Toasts | `useToast().notificar({ tipo, mensaje, duracion=5000 })` | Región `aria-live` (polite; errores assertive), máx. 3, cierre manual. |

Layout (`components/layout/`): `AppLayout` (skip link «Saltar al contenido» → `#contenido`, Sidebar, Topbar,
ReadOnlyBanner, `<main id="contenido" tabIndex={-1}>`), `Sidebar` (menú por rol, cajón en < 1024 px con
`aria-expanded`, se cierra al navegar y con Esc), `Topbar`, `AwayuStripe` (div decorativo `aria-hidden`),
`PublicLayout` (login/registro).

Hooks (`src/hooks/`):

| Hook | Firma | Comportamiento |
|---|---|---|
| `useFetch` | `useFetch(fn, deps, { inmediato = true })` → `{ data, loading, error, recargar, setData }` | `fn(signal)`. Cada ejecución crea `AbortController` y aborta la anterior; cleanup aborta al desmontar; ignora `error.cancelado`; usa un contador de petición para descartar respuestas viejas. Nunca `setState` tras desmontar. |
| `usePaginatedList` | `usePaginatedList(servicio, { filtrosPorDefecto, limite = 10, extraParams })` → `{ items, meta, loading, error, filtros, setFiltro(nombre, valor), setFiltros(obj), limpiarFiltros, pagina, setPagina, limite, setLimite, recargar, hayFiltros }` | Lee/escribe `page`, `limit` y filtros en la URL (`setSearchParams` con `replace`); cambiar filtro → page 1; llama `servicio(limpiarParams({...}), { signal })` vía `useFetch`. |
| `useDebounce` | `useDebounce(valor, ms = 300)` | |
| `useFormulario` | `useFormulario(inicial, validar?)` → `{ valores, errores, setValor(nombre, v), setValores, setErrores, validarTodo() → bool, aplicarErrorApi(err, mapaConflictos?) → mensajeGeneral\|null, reset, cambiados() }` | Claves con puntos (`agencia.ruc`, `pasajeros.0.documento`) como claves planas del objeto de errores. Tras `validarTodo` fallido o 422, enfoca el primer campo con error (`[aria-invalid="true"]`). `cambiados()` devuelve solo los campos distintos del inicial. |
| `useMutacion` | `useMutacion(fn)` → `{ ejecutar(...args), enviando, error, limpiarError }` | Evita doble envío; ignora resultados tras desmontar. |

---

## 7. Convenciones de código

- JavaScript ES2022, componentes funcionales, nombres en español como el backend (`listarClientes`,
  `alGuardar`, `cupoDisponible`). Componentes en PascalCase `.jsx`; utilidades camelCase `.js`.
- Un archivo por servicio; las páginas **nunca** llaman a `axios` ni a `api` directamente.
- Sin lógica de negocio duplicada: el cliente valida formato y ayuda (topes visibles, totales estimados,
  botones deshabilitados con explicación); el backend decide y su respuesta reemplaza el estado local.
- Tras cada mutación, la fuente de verdad es la respuesta del backend o una recarga; nada de actualizaciones
  optimistas.
- Sin `console.log` en `src/` (salvo pruebas). Sin `dangerouslySetInnerHTML`. Sin datos de ejemplo.
- Clases CSS con prefijo por área: `vg-` (compartidos), `cli-`, `paq-`, `sal-`, `res-`, `pan-`, `usu-`,
  `age-`, `pla-`, `per-`, `aut-`. Solo variables de `tokens.css` para color, espacio, radio y tipografía.
- Accesibilidad: todo control con etiqueta visible; foco visible (`:focus-visible { box-shadow: var(--vg-anillo) }`,
  en el menú oscuro con `--vg-foco-oscuro`); objetivos táctiles ≥ 36 px; contraste AA; `lang="es"`; títulos de
  documento por página (`document.title = 'Clientes · ViajaGest'`, helper `useTituloPagina`).
- `.env` nunca se sube; solo `.env.example`.

---

## 8. Reparto del trabajo

Orden: **H1 ∥ Lote 0** → **Lotes 1 ∥ 2 ∥ 3 ∥ H2** → **H3** → revisión de Opus.
Ningún lote modifica archivos de otro. Si un lote necesita algo de la base que falta, lo pide al orquestador
(no lo parchea). Todos terminan ejecutando `npm run build && npm run lint && npm test` en verde.

### H1 · Haiku · utilidades (en paralelo con el lote 0)

Crea: `src/utils/formato.js`, `dinero.js`, `fechas.js`, `estados.js`, `query.js` y sus pruebas
`*.test.js`. Contratos: sección 3.5 y tabla 1.4. Criterios: `formatearSoles('1500')`, `('1500.5')`,
`('1500.00')`, `(1500)` → `S/ 1,500.00` (comparar tras normalizar espacios no separables ` `);
`multiplicar('1250.50', 3) === '3751.50'`; `deCentimos(5) === '0.05'`; `formatearFecha('2026-12-01')` →
«1 dic 2026» sin desfase; `hoyLima()` con `vi.useFakeTimers().setSystemTime('2026-12-01T03:00:00Z')` →
`'2026-11-30'`; `limpiarParams({ a:'', b:null, c:' x ', d:false })` → `{ c:'x', d:'false' }`. No toca
nada fuera de `src/utils/` (salvo que el lote 0 aún no haya creado `package.json`: entonces espera).

### Lote 0 · Sonnet · base (secuencial; todo depende de él)

Crea:
- Raíz: `package.json`, `vite.config.js`, `eslint.config.js`, `index.html`, `.env.example`, `.gitignore`
  (el `README.md` lo hace H3; mover `README.old.md` no: se deja hasta H3).
- `src/main.jsx`, `src/App.jsx`, `src/test/setup.js`, `src/styles/{tokens,base,layout}.css`.
- `src/api/{cliente,sesion,errores,eventos}.js` + `cliente.test.js`, `errores.test.js`, `sesion.test.js`.
- `src/services/*.js`: **los 13 servicios completos** de la tabla 3.6 (`authService`, `clientesService`,
  `paquetesService`, `salidasService`, `reservasService`, `pagosService`, `panelService`, `usuariosService`,
  `miAgenciaService`, `planesService`, `agenciasService`, `suscripcionesService`, `plataformaService`).
- `src/context/{AuthContext,ToastContext}.jsx`.
- `src/routes/{AppRoutes.jsx,ProtectedRoute.jsx,PublicOnlyRoute.jsx,menu.js,permisos.js}` + `ProtectedRoute.test.jsx`, `permisos.test.js`.
- `src/hooks/{useFetch,usePaginatedList,useDebounce,useFormulario,useMutacion,useTituloPagina}.js`.
- `src/utils/validacion.js` + `validacion.test.js`.
- `src/components/ui/*` (tabla de la sección 6) + `Pagination.test.jsx`, `ConfirmDialog.test.jsx`, `Field.test.jsx`.
- `src/components/layout/*`.
- `src/pages/auth/{LoginPage,RegistroPage}.jsx` + `auth.css` (completas), `src/pages/sistema/{SinPermisoPage,NoEncontradoPage}.jsx`.
- **Stubs** con el nombre final (exportan un componente que renderiza `PageHeader` con el título y el texto
  «En construcción»): todas las páginas de la tabla 4.2 de los lotes 1, 2, 3 y H2, y
  `src/components/clientes/ClienteFormModal.jsx` (stub que devuelve `null`) con el contrato de 5.4 en un comentario.

Pruebas mínimas: cliente añade `Bearer`; 401 con token emite `vg:sesion-expirada` y borra la sesión; 401 en
`/auth/login` no emite; 403 `SUSCRIPCION_NO_VIGENTE` emite `vg:solo-lectura`; `normalizarError` para 422
(campos con `pasajeros[0].documento` → `pasajeros.0.documento`), 409 con función de mensaje, red y cancelado
(usar `config.adapter` propio en las pruebas, sin librerías de mock HTTP); `ProtectedRoute` (cargando,
anónimo → /login, rol incorrecto → /sin-permiso, rol correcto → contenido); `Pagination` llama con la página
correcta y deshabilita extremos; `ConfirmDialog` confirma/cancela y muestra error; `Field` enlaza
`aria-describedby` con el error.

Criterios de aceptación: build/lint/test verdes; navegar a cualquier ruta de 4.2 no rompe (stubs); el menú
cambia por rol; `Button escritura` se deshabilita con `soloLectura`; tokens idénticos a 1.3; ninguna página
stub hace peticiones. No toca: `src/utils/{formato,dinero,fechas,estados,query}.js` (H1).

### Lote 1 · Sonnet · Clientes, Paquetes, Salidas

Crea / reemplaza stubs: `src/pages/clientes/{ClientesPage,ClienteDetallePage}.jsx`, `clientes.css`;
`src/components/clientes/ClienteFormModal.jsx` (contrato 5.4 sin cambiar la firma);
`src/pages/paquetes/{PaquetesPage,PaqueteDetallePage,PaqueteFormModal}.jsx`, `paquetes.css`;
`src/pages/salidas/{SalidasPage,SalidaFormModal}.jsx`, `salidas.css`; prueba
`ClienteFormModal.test.jsx` (valida DNI, omite email vacío al crear, pinta 422 y `DUPLICADO` en documento con
el servicio mockeado con `vi.mock`). Usa: servicios de clientes, paquetes, salidas y `listarReservas`.
Criterios: secciones 5.4–5.6 completas; AGENTE no ve eliminar clientes ni escritura de catálogo; cada lista
con loading/empty/error/paginación; filtros en la URL. No toca: `routes/`, `services/`, `components/ui/`,
`hooks/`, `api/`, `context/`, otras carpetas de `pages/`.

### Lote 2 · Sonnet · Reservas, Pagos, Panel de agencia

Crea / reemplaza stubs: `src/pages/reservas/{ReservasPage,NuevaReservaPage,ReservaDetallePage,EditarReservaPage,PasajerosEditor,PagosPanel,PagoFormModal,CambioEstadoAcciones}.jsx`,
`reservas.css`; `src/pages/panel/PanelPage.jsx`, `panel.css`; pruebas `PasajerosEditor.test.jsx` (total en
vivo, tope de filas, documento repetido, DNI) y `CambioEstadoAcciones.test.jsx` (acciones por estado y rol de
la tabla 5.7). Usa: servicios de reservas, pagos, panel, clientes (lectura), salidas (lectura), paquetes
(lectura) y `ClienteFormModal` (importa la ruta final; mientras el lote 1 no termine, es el stub).
Criterios: secciones 5.3, 5.7 y 5.8; nunca envía `id` de pasajeros; aritmética con `dinero.js`; AGENTE no ve
«Completar» ni la columna «Creada por». No toca lo mismo que el lote 1, ni `components/clientes/`.

### Lote 3 · Sonnet · Usuarios, Mi agencia, Perfil, Agencias y Suscripciones

Crea / reemplaza stubs: `src/pages/usuarios/{UsuariosPage,UsuarioFormModal}.jsx`, `usuarios.css`;
`src/pages/miAgencia/{MiAgenciaPage,ConsumoPlan}.jsx`, `miAgencia.css`; `src/pages/perfil/PerfilPage.jsx`,
`perfil.css`; `src/pages/plataforma/{AgenciasPage,AgenciaNuevaPage,AgenciaDetallePage,AgenciaFormModal,SuscripcionesSeccion}.jsx`,
`agencias.css`; prueba `UsuarioFormModal.test.jsx` (fila propia: rol deshabilitado y `passwordActual`
requerida si hay password; otro usuario: sin `passwordActual`). Usa: servicios de usuarios, mi-agencia, auth
(`cambiarPassword`), agencias, suscripciones, planes (lectura). Criterios: secciones 5.9–5.11 y las partes de
Agencias de 5.12; `ConsumoPlan({ consumo })` se reutiliza en Mi agencia y en Detalle de agencia; token nuevo
guardado tras cambiar contraseña. No toca: `PlataformaPanelPage.jsx`, `PlanesPage.jsx`, `PlanFormModal.jsx`,
`plataforma.css` (H2), ni lo prohibido al lote 1.

### H2 · Haiku · Panel de plataforma y Planes (en paralelo con lotes 1–3)

Crea / reemplaza stubs: `src/pages/plataforma/{PlataformaPanelPage,PlanesPage,PlanFormModal}.jsx`,
`plataforma.css`. Usa: `plataformaService`, `planesService`, componentes `ui/`. Criterios: sección 5.12
(Panel y Planes): crear plan envía siempre los tres límites (number o `null`); «Ilimitado» funciona;
`PLAN_EN_USO` ofrece desactivar; loading/empty/error/paginación. No toca nada fuera de esos 4 archivos.

### H3 · Haiku · documentación (al final)

Crea `frontend/README.md` (reemplaza a `README.old.md`, que se borra): requisitos (Node 20+, backend en
marcha con CORS 5173), instalación (`npm install`, `cp .env.example .env`, `npm run dev`), variables
(`VITE_API_URL`), scripts, estructura de carpetas (2.2), roles y qué ve cada uno (4.4 resumida), usuarios de
prueba (tabla del seed; contraseña = `SEED_PASSWORD` del `.env` del backend, **nunca escrita**), notas
(sesión por pestaña, límite de 10 intentos de login cada 15 min, Selva en solo lectura), y cómo ejecutar
build/lint/test. No toca código.

---

## 9. Checklist de revisión de Opus

1. **Contratos**: para cada función de `services/`, método, ruta, query permitida y cuerpo coinciden con la
   tabla 3.6 y los esquemas Zod (sin campos extra: grep de `id:`/`createdAt` en cuerpos, `pasajeros` sin `id`;
   enteros como number; montos como string; vacíos omitidos/`null` según 3.8; crear plan con los tres límites).
2. **Respuestas**: los campos leídos existen en los DTO de 3.7 (`cupoDisponible`, `adelantoMinimo`,
   `meta.aviso`, `suscripcionActual.vigente`, `consumo.*.limite`); montos siempre por `formatearSoles`.
3. **Matriz de roles** 4.4: probar mentalmente cada pantalla con los tres roles; rutas protegidas; menú.
4. **Errores**: 401 cierra sesión salvo login; 403 rol → mensaje/sin-permiso; 403 suscripción → banner;
   409 de la tabla con mensaje y, donde aplica, campo o alternativa; 422 por campo (incluidos anidados y
   `_general`); 429 en login/registro; red.
5. **Estados** loading/empty (con y sin filtros)/error/success en cada lista y detalle; paginación con
   `meta.totalPages`; filtros en URL; AbortController en cambios de filtro.
6. **Accesibilidad**: etiquetas, `aria-invalid`/`describedby`, foco en modales y tras errores, foco visible,
   tablas a tarjetas en móvil, contraste, `prefers-reduced-motion`.
7. **Diseño**: tokens 1.3 sin colores sueltos (grep de `#` fuera de `tokens.css`), franja awayu solo en sus dos
   lugares, fuente cargada, sin MAYÚSCULAS sostenidas ni `→` en botones.
8. **Sin datos simulados**: grep de `mock|fake|dummy|ejemplo|faker|lorem` fuera de `*.test.*`; ningún array de
   entidades.
9. **Seguridad**: `.env` ignorado; token solo en `sessionStorage`; sin `dangerouslySetInnerHTML`; sin
   contraseñas en README ni en código.
10. `npm run build`, `npm run lint` (0 avisos) y `npm test` verdes; tamaño del build razonable (lazy routes).

---

## 10. Riesgos y decisiones abiertas

| Tema | Riesgo | Decisión / mitigación |
|---|---|---|
| Límite de login (10 intentos/15 min por IP) | En pruebas manuales el usuario se bloquea rápido (todos los roles comparten IP) | Mensaje 429 claro; README lo advierte; la app no reintenta logins solos. |
| Token en `sessionStorage` | XSS lo puede leer; una pestaña nueva pide login | Sin HTML inyectado; revocación en backend; documentado. |
| Tokens invalidados (cambio de contraseña, rol, desactivación) | Peticiones en vuelo dan 401 | Interceptor cierra sesión con aviso; `PATCH /auth/password` guarda el token nuevo antes de cualquier otra petición. |
| Cambio de la propia contraseña por `PUT /usuarios/:id` | Cierra la sesión sin token nuevo | Aviso previo en el modal, enlace a Mi perfil y `logout` controlado tras el éxito. |
| Zona horaria America/Lima | `new Date('2026-12-01')` muestra el 30 de noviembre | `fechas.js` no parsea fechas sin hora; «hoy» siempre con `hoyLima()`; `fechaPago` se envía como `YYYY-MM-DD`. |
| Montos como string (Decimal de Prisma, quizá sin 2 decimales) | Errores de coma flotante o «S/ 1500» mal formateado | Céntimos enteros en `dinero.js`; formateo único. Verificar en la primera prueba real. |
| Formato de `campo` en 422 (validate.js no revisado) | Errores anidados no se pintan | Normalizador acepta `a.0.b` y `a[0].b`; fallback `_general` en Alert. Verificar con un pasajero inválido. |
| Respuestas de suscripciones y de `POST /agencias` (controladores no revisados) | Navegación o estado incorrectos | Recarga del detalle; id con fallback. |
| `conCupo` pagina en memoria en el backend | Listados grandes lentos | Aceptado (volumen académico). |
| No hay `GET /suscripciones` ni DELETE de usuarios/agencias | Pantallas esperadas por el enunciado | Suscripciones viven en el detalle de agencia; usuarios/agencias se desactivan. Documentarlo en el informe. |
| SUPER_ADMIN y `/auth/me` | `agencia: null` | Topbar muestra «Plataforma ViajaGest»; `soloLectura` siempre false. |
| Salida de paquete inactivo | Aparece en el asistente pero el backend da `SALIDA_NO_DISPONIBLE` | Se filtran paquetes activos en el select y se maneja el 409. |
| Backend no ejecutable aquí | Errores de integración solo aparecen en el PC del usuario | Contratos verificados contra el código; checklist de prueba manual en el README (H3) por rol con los usuarios del seed. |
| Fuente de Google sin red | Tipografía de reserva | Pila de fuentes definida; no bloquea. |

---

## Anexo A · Verificaciones del lote 0

Escrito por el lote 0 tras leer el código real del backend (`/mnt/user-data/uploads/Proyecto-integrador/viajagest/backend/src/`). Manda el código; los lotes 1-3 y H2/H3 deben leer este anexo antes de empezar.

### A.1 Diferencias entre el plan y el backend real

| # | Tema | Plan | Código real | Qué hacer |
|---|---|---|---|---|
| 1 | `POST /agencias` | «forma no verificada», id con fallback | `201 { data: { agencia, admin, suscripcion } }` (`agencia` es la Agencia con `suscripcionActual`; `admin` es UsuarioPublico; sin token) | Navegar con `data.agencia.id`. |
| 2 | `POST /agencias/:id/suscripciones` | «forma no verificada», se recarga el detalle | `201 { data: Suscripcion }` plana: `{ id, agenciaId, estado, fechaInicio, fechaFin, vigente, plan: { id, nombre, precioMensual, maxUsuarios, maxReservasMes, maxPaquetes }, createdAt }` | `asignarSuscripcion` devuelve esa Suscripcion. Aun así recargar el detalle (la anterior pasa a VENCIDA). |
| 3 | `PATCH /suscripciones/:id` | ídem | `200 { data: Suscripcion }` igual que arriba. Errores: 404 (no existe), 409 `TRANSICION_INVALIDA` con `details { actual, nuevo }`, 409 `SUSCRIPCION_ACTIVA_EXISTENTE`, 409 `SUSCRIPCION_EXPIRADA` | Ídem; recargar el detalle. |
| 4 | Renovar (5.12, ayuda del formulario) | «Si la suscripción vigente es del mismo plan, se suman los días que quedan» | `renovar` suma los días que quedan si la ACTIVA sigue vigente **sin comparar el plan** (base = `fechaFin` de la vigente, si no, hoy; nueva `fechaInicio` = hoy). La ACTIVA anterior queda siempre VENCIDA, aunque el plan cambie | Texto de ayuda: «Si la agencia tiene una suscripción vigente, se suman los días que le quedan, aunque cambies de plan». Errores posibles: 404 agencia o plan, 409 `PLAN_INACTIVO`. |
| 5 | `expiraEn` | tipo no indicado | String ISO 8601 (README del backend) | Ya manejado por `api/sesion.js`/`AuthContext` (`Date.parse`). |
| 6 | `POST /auth/register-agencia` | `usuario` sin agencia anidada | Confirmado: `{ token, tipo, expiraEn, usuario: UsuarioPublico, agencia: Agencia (con suscripcionActual), suscripcion: Suscripcion }` | Sin cambios. `AuthContext.registrar` devuelve `{ usuario, suscripcion }`. |
| 7 | `PATCH /auth/password` | 422 `passwordActual` y `passwordNueva` | Confirmado: contraseña actual errónea → 422 con `campo: 'passwordActual'` («La contraseña actual no es correcta»); nueva igual a la actual → 422 `campo: 'passwordNueva'`. Devuelve `{ token, tipo, expiraEn }` | Sin cambios. |
| 8 | Pagos (montos) | Decimal «normalmente sin ceros finales» | Confirmado: `GET /reservas/:id/pagos` → `{ pagos, total, pagado, saldo }` y `POST` → `201 { pago, total, pagado, saldo, estadoReserva }`, todos los montos son Decimal serializados como string sin ceros finales (`"1500"`, `"1500.5"`). `Pago` trae todas las columnas (`id, agenciaId, reservaId, registradoPorId, monto, metodo, referencia, fechaPago ISO, createdAt`). Pagos ordenados por `fechaPago` asc, luego `id` | Todo monto pasa por `formatearSoles`/`dinero.js`. |
| 9 | `estadoReserva` en la respuesta de `POST` pagos | no aclarado | Es el estado de la reserva **sin cambios**: registrar un pago nunca cambia el estado | Para «Ya puedes confirmar la reserva», comparar `pagado` con `adelantoMinimo` de la reserva y `estadoReserva === 'PENDIENTE'`. |
| 10 | Montos con 2 decimales fijos | no aclarado | Solo `panel.ingresosMes` y `plataforma.ingresoMensualEstimado` salen con `toFixed(2)` (`"0.00"`); `precioMensual`, `precioPersona`, `total`, `pagado`, `saldo`, `adelantoMinimo` salen sin ceros finales | Sin cambios de código (formateo único). |
| 11 | `meta.aviso` en `PUT /usuarios/:id` | `{ usuario: body.data, aviso: body.meta?.aviso ?? null }` | `usuarios.controller.js` **no está en el material**; `usuarios.service.actualizar` devuelve solo el UsuarioPublico | Implementado tolerante (`aviso` = `null` si no hay `meta.aviso`). No se pudo verificar que el backend lo envíe. |
| 12 | Reglas de `passwordActual` en `PUT /usuarios/:id` | (5.9) | Confirmado en el servicio: sin `password` el schema da 422 en `passwordActual`; al editar a **otro**, `passwordActual` da 422 («Solo se usa al cambiar la propia contraseña»); al editar el **propio** con `password` y sin `passwordActual`, 422; si es incorrecta, 422 «La contraseña actual no es correcta». Todos con `campo: 'passwordActual'`. Reactivar un usuario puede dar 409 `LIMITE_PLAN` | Sin cambios. |
| 12b | `campo` de 422 | «se asume `path.join('.')`» | **Verificado** (`validate.js`): `i.path.join('.')`, p. ej. `pasajeros.0.documento`. Un campo de más en un cuerpo estricto da `campo: ''` (→ `_general`). Los 422 que lanza un servicio a mano usan el nombre plano (`passwordActual`) | Sin cambios; el normalizador acepta ambas notaciones. |

Archivos del backend que **no** están en el material (no se pudieron leer): `utils/asyncHandler`, `utils/fechas`, `utils/vigencia`, `middlewares/{authorize,tenant,notFound}`, `config/prisma`, `modules/auth/tokens`, `modules/usuarios/usuarios.controller`, `docs/openapi`.

Verificado sin diferencias: formato `{ data, meta }`; 204 en DELETE; esquemas Zod (cuerpos y queries estrictos) de clientes, paquetes, salidas, reservas, pagos, usuarios, planes, agencias y suscripciones; `LIMITE_PLAN.details = { recurso, limite, usados }`; `Consumo`; `GET /mi-agencia` → `{ agencia: { id, nombre, ruc, email, telefono, activa }, suscripcion, consumo, soloLectura }` (la `agencia` de Mi agencia **no** trae `createdAt`, `updatedAt` ni `suscripcionActual`); panel de plataforma (`usuariosActivos` excluye SUPER_ADMIN); `POST /pagos` solo acepta `fechaPago` no futura (422).

### A.2 Contratos de la base que no estaban en el plan

**Entorno de trabajo (importante).** `/mnt/user-data/outputs` es un montaje rclone: no admite enlaces simbólicos ni `rmdir` fiables, así que **`node_modules` no puede vivir ahí** (`npm install` falla con `ENOSYS`/`EIO`). Se trabaja en una copia local con dependencias instaladas, `/home/claude/vg-frontend/` (`npm install` ya hecho), y se sincroniza con `outputs`:

```bash
# local → outputs (excluye node_modules, dist y README.old.md)
cd /home/claude/vg-frontend && tar --exclude=node_modules --exclude=dist -cf - . | (cd /mnt/user-data/outputs/viajagest/frontend && tar -xf -)
# outputs → local (traer archivos de otros lotes antes de ejecutar build/lint/test)
cd /mnt/user-data/outputs/viajagest/frontend && tar --exclude=node_modules --exclude=dist -cf - . | (cd /home/claude/vg-frontend && tar -xf -)
```

Cada lote edita solo sus archivos (en `outputs` o en la copia local, pero que la sincronización no pise archivos de otro lote: sincronizar **solo las rutas propias**, p. ej. `tar -cf - src/pages/clientes src/components/clientes | …`). El usuario ejecutará `npm install` en su equipo.

**Importaciones.** Componentes compartidos: `import { Button, Field, … } from '../../components/ui'` (barril `components/ui/index.js`; también valen las rutas directas `…/ui/Button.jsx`). Pages: `export default`. Hooks: exportaciones con nombre (`import { useFetch } from '../../hooks/useFetch.js'`). Servicios: funciones con nombre. `useToast`/`ToastProvider` en `context/ToastContext.jsx`; `useAuth` en `context/AuthContext.jsx`.

**`useAuth()`** → `{ estado, usuario, rol, soloLectura, errorArranque, login(email, password) → usuario, registrar({ agencia, admin }) → { usuario, suscripcion }, logout(aviso?: string), refrescarPerfil() → perfil, actualizarToken({ token, expiraEn }), marcarSoloLectura() }`. `usuario` es la respuesta de `/auth/me` **sin** `soloLectura` (UsuarioPublico + `agencia: { id, nombre, activa } | null`); `soloLectura` va aparte. Sin proveedor devuelve un valor por defecto (anónimo, sin lectura), útil en pruebas; para simular otro estado en una prueba: `<AuthContext.Provider value={{ estado: 'autenticado', rol: 'AGENTE', usuario: {…}, soloLectura: false, logout: vi.fn() }}>` (`AuthContext` se exporta).

**`useToast()`** → `{ notificar({ tipo: 'exito'|'error'|'info'|'aviso', mensaje, duracion = 5000 }), exito(msg), error(msg) (8 s), info(msg) }`.

**`useFetch(fn, deps = [], { inmediato = true })`** → `{ data, loading, error, recargar(), setData(valor | fn) }`. `fn` recibe el `signal`: `useFetch((signal) => obtenerCliente(id, { signal }), [id])`. `error` ya es un error normalizado. `recargar()` devuelve una promesa con el resultado. Conserva `data` durante recargas.

**`usePaginatedList(servicio, { filtrosPorDefecto, limite = 10, extraParams })`**: `filtrosPorDefecto` **debe listar todos los filtros** de la pantalla con su valor por defecto en string (`{ q: '', activo: '', estado: '' }`); son las únicas claves que se leen/escriben en la URL. Los valores de `filtros` son siempre strings (`activo` = `''`/`'true'`/`'false'`). `extraParams` (p. ej. `{ paqueteId }` fijo, o `clienteId`) se envía pero no va a la URL. Llama `servicio(paramsLimpios, { signal })`, de modo que sirven tal cual `listarClientes` y, con una lambda, `(p, o) => listarSalidasDePaquete(id, p, o)`. Devuelve además `primeraCarga` (= `loading && aún sin datos`): úsalo como `cargando` de `ListaEstado`; para el spinner de recarga usa `loading && !primeraCarga`. Si la página actual queda vacía (p. ej. tras eliminar) retrocede sola.

**`useMutacion(fn)`** → `{ ejecutar(...args), enviando, error, limpiarError }`. `ejecutar` devuelve el resultado y, si falla, guarda el error normalizado en `error` **y lo relanza** (`try { await ejecutar(...) } catch (err) { … }`). Un segundo clic durante el envío devuelve `undefined` sin llamar a `fn`.

**`useFormulario(inicial, validar?)`**: claves planas con puntos (`'agencia.ruc'`). `validar(valores)` devuelve `{ campo: mensaje | null }`. `validarTodo()` pinta errores, enfoca el primero y devuelve boolean. `aplicarErrorApi(err, mapa?)` devuelve el mensaje general para un `Alert` (o `null` si el 422 quedó todo en campos); `mapa` = `{ CODIGO: 'campo' }` o `{ CODIGO: { campo, mensaje } }`; en un conflicto pinta el campo **y** devuelve el mensaje general (plan 3.4). `reset(nuevo?)` redefine el «inicial» para `cambiados()` (úsalo al abrir un modal de edición con otro registro).

**Validadores** (`utils/validacion.js`): `email(v)` trata el vacío como válido (combínalo con `requerido` si es obligatorio). `monto(v)` espera el string tal cual se escribe.

**Componentes (detalles que la tabla 6 no fija)**
- `Button`: `icono` es el nombre de un icono de `Icono` (`panel, reservas, clientes, paquetes, salidas, usuarios, agencia, planes, perfil, menu, cerrar, buscar, mas, salir, ojo, check`). `ButtonLink` usa `to`. `escritura` deshabilita con `title` y `aria-describedby`; `ID_BANNER_SOLO_LECTURA` se exporta. Un `Button` con `type="submit"` fuera de un `<form>` no hace nada: envolver en `<form noValidate onSubmit>` o usar `onClick`.
- `Input`: `sufijo` (nodo dentro del control, p. ej. «Mostrar»); acepta `type`, `maxLength`, `inputMode`, `autoComplete`, `placeholder`, `min`, `max`. `Select`: `vacio={null}` quita la opción vacía. `Textarea`: `contador` + `maxLength`. `Checkbox`: `alCambiar(nombre, marcado)`. Los controles **no** usan el atributo `required` (el formulario va con `noValidate`); la obligatoriedad se expresa con `requerido` (asterisco + `aria-required`).
- `Modal`: foco inicial en `[data-autofocus]`, si no el primer campo del cuerpo. El `pie` es el sitio de los botones. Para enviar con Enter desde el pie, el formulario debe envolver el `Modal` interior: usa `<form id="x">` dentro del cuerpo y `<Button type="submit" form="x">` en el pie.
- `ConfirmDialog`: `error` acepta string o error normalizado; `accionSecundaria: { texto, alHacer }`; el foco inicial es «Cancelar».
- `DataTable`: la clase `vg-celda-doble` con `vg-celda-doble__principal` / `__secundaria` da celdas de dos líneas; la columna que enlaza al detalle debe renderizar un `Link` (el clic en la fila solo se ignora sobre elementos interactivos).
- `ListaEstado`: props extra `variante` (`'tabla'|'tarjetas'`) y `columnas` (para el skeleton). Pasa `cargando={primeraCarga}`.
- `StatusBadge`: dominios de `estados.js`: `reserva, salida, activo, agencia, rol, tipoPaquete, metodoPago, tipoDocumento`; más `dominio="suscripcion"` con `valor={suscripcionObj}` (usa `estado` y `vigente`).
- `StatCard`: `detalle` acepta string o arreglo (una línea por elemento); `tono` pinta un punto en la etiqueta.
- `ProgressBar`: `textoValor` sustituye al texto por defecto («{valor} de {maximo}»). Por defecto el tono pasa a aviso al 80 % y a peligro al 100 % (consumo y **cupo ocupado**: `valor = cupoOcupado`, `maximo = cupoTotal`). `invertido` significa que `valor` es lo que **queda libre** (peligro en 0, aviso con ≤ 20 % libre); no hace falta para el cupo ocupado. `marca` va en las unidades de `maximo`.
- `ErrorState` acepta `pantalla` (centrado a pantalla completa). `Spinner`: `tamano` `'sm'|'md'|'lg'`.
- `SearchInput`: se reinicia solo cuando cambia `valor` desde fuera (p. ej. «Limpiar filtros»); `alCambiar('')` al pulsar la X es inmediato.
- `AppLayout` envuelve el `<Outlet/>` en su propio `Suspense` (spinner dentro del contenido, no a pantalla completa) y mueve el foco a `#contenido` al cambiar de ruta.

**Rutas y permisos.** `routes/permisos.js` exporta `puede(usuarioORol, accion)` con las acciones: `clientes.escribir`, `clientes.eliminar`, `paquetes.escribir`, `salidas.escribir`, `reservas.escribir`, `reservas.completar`, `reservas.verTodas` (columna «Creada por»), `pagos.registrar`, `usuarios.gestionar`, `miAgencia.ver`, `plataforma.gestionar`, `perfil.ver`; además `rutaInicio`, `rutaPermitida(rol, pathname)`, `ROLES_AGENCIA` y `ROLES_POR_RUTA`. `routes/menu.js` → `menuPara(rol)`. Los lotes **no** tocan `routes/`: ya declara las 19 rutas privadas con `React.lazy` hacia los archivos de la tabla 4.2.

**Redirección tras login/registro.** La hace `PublicOnlyRoute` al pasar a `autenticado` (ruta pendiente de `location.state.from` si el rol la permite; si no, `rutaInicio`). Las páginas de login y registro no navegan; el registro solo lanza el toast.

**Stubs.** Cada página pendiente es un `export default` con `useTituloPagina`, `PageHeader` y «En construcción»; reemplazar el archivo entero. `ClienteFormModal` es `export function ClienteFormModal()` (exportación con nombre) y devuelve `null`; conservar la exportación con nombre y la firma del plan 5.4.

**Estado de la base al cerrar el lote 0:** `npm run build`, `npm run lint` (0 avisos) y `npm test` en verde; ninguna página stub hace peticiones.
