# ViajaGest · Frontend

Aplicación web de ViajaGest, el SaaS multi-tenant para agencias de viajes. Es una SPA en React (JavaScript) que
consume la API REST del backend (`http://localhost:3000/api/v1`). Cada usuario ve solo las pantallas que su rol
permite, y cada agencia ve solo sus datos.

## Tecnologías

| Área | Tecnología |
|---|---|
| UI | React 18 y React Router 6 |
| Build y servidor de desarrollo | Vite 5 |
| Cliente HTTP | Axios, con interceptores para el token y los errores |
| Pruebas | Vitest, Testing Library y jsdom |
| Calidad de código | ESLint 9 (reglas de React Hooks y Fast Refresh) |

## Requisitos

- Node.js 20 LTS o superior, con npm.
- El backend en marcha en `http://localhost:3000`, con la base de datos migrada y sembrada (`npm run db:seed`).
  Ver el README del backend para la puesta en marcha.
- El backend debe permitir el origen del frontend: `CORS_ORIGIN=http://localhost:5173` (ese es su valor por
  defecto).

## Instalación y ejecución

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Crea el archivo de entorno a partir de la plantilla:

   ```bash
   cp .env.example .env
   ```

   En PowerShell usa `Copy-Item .env.example .env`.

3. Arranca el servidor de desarrollo:

   ```bash
   npm run dev
   ```

   La aplicación queda en `http://localhost:5173`. El puerto es fijo: si está ocupado, Vite no arranca en
   otro puerto y el backend dejaría de aceptar peticiones desde el navegador.

## Variables de entorno

| Variable | Valor de `.env.example` | Descripción |
|---|---|---|
| `VITE_API_URL` | `http://localhost:3000/api/v1` | URL base de la API que usa Axios |

Vite incorpora las variables `VITE_*` al arrancar. Si cambias `.env`, reinicia `npm run dev`.

El archivo `.env` está en `.gitignore` y no se sube al repositorio. La plantilla `.env.example` sí se versiona.

## Scripts

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo de Vite en `http://localhost:5173`, con recarga en caliente |
| `npm run build` | Compila la aplicación a `dist/` |
| `npm run preview` | Sirve la carpeta `dist/` ya compilada (puerto 4173). El backend solo permite CORS desde `http://localhost:5173`, así que con `preview` las peticiones a la API fallan; para usar la app con el backend usa `npm run dev` |
| `npm run lint` | Ejecuta ESLint sobre todo el proyecto; falla con cualquier aviso (`--max-warnings 0`) |
| `npm test` | Ejecuta todas las pruebas una vez (`vitest run`) |
| `npm run test:watch` | Ejecuta las pruebas en modo observación, y las repite al guardar cambios |

## Estructura de carpetas

```text
frontend/
├── .env.example            plantilla de variables (VITE_API_URL)
├── .gitignore
├── index.html
├── package.json
├── vite.config.js          puerto 5173 y configuración de pruebas (jsdom)
├── eslint.config.js
└── src/
    ├── main.jsx            punto de entrada: router, notificaciones y sesión
    ├── App.jsx             renderiza las rutas
    ├── api/                cliente Axios, almacenamiento del token, normalización de errores y eventos
    ├── services/           una función por endpoint de la API, agrupadas por recurso
    ├── context/            AuthContext (usuario y rol) y ToastContext (notificaciones)
    ├── routes/             rutas, protección por rol, menú lateral y reglas de permisos
    ├── hooks/              hooks reutilizables (listados paginados, formularios, peticiones, debounce)
    ├── utils/              formato, fechas, dinero, estados, query string y validación
    ├── styles/             tokens de diseño y estilos base del layout
    ├── components/
    │   ├── ui/             componentes compartidos, cada uno con su CSS
    │   ├── layout/         estructura de la app (barra lateral, barra superior, layouts)
    │   └── clientes/       formulario de cliente reutilizado por Clientes y por Reservas
    ├── pages/
    │   ├── auth/           inicio de sesión y registro de agencia
    │   ├── panel/          panel de resumen de la agencia
    │   ├── clientes/       listado y detalle de clientes
    │   ├── paquetes/       listado, detalle y formulario de paquetes
    │   ├── salidas/        listado de salidas y formulario
    │   ├── reservas/       listado, detalle, nueva y edición de reservas, pasajeros y pagos
    │   ├── usuarios/       usuarios de la agencia
    │   ├── miAgencia/      datos de la agencia y consumo del plan
    │   ├── perfil/         perfil propio y cambio de contraseña
    │   ├── plataforma/     panel, agencias, planes y suscripciones (SUPER_ADMIN)
    │   └── sistema/        pantallas de sistema
    └── test/setup.js       configuración global de Testing Library
```

Las pruebas están junto al archivo que prueban, con la extensión `.test.js` o `.test.jsx`.

## Roles y qué ve cada uno

La API decide los permisos. La interfaz oculta o deshabilita lo que el rol no puede hacer, pero la respuesta
final siempre viene del backend.

| Pantalla o acción | SUPER_ADMIN | ADMIN_AGENCIA | AGENTE |
|---|---|---|---|
| Plataforma: panel, agencias, planes y suscripciones | Sí | No (va a `/sin-permiso`) | No |
| Panel de la agencia | No | Ve todo | Ve solo sus reservas e ingresos |
| Clientes: ver, crear, editar, activar o desactivar | No | Sí | Sí |
| Clientes: eliminar | No | Sí | No (oculto) |
| Paquetes y salidas: ver | No | Sí | Sí |
| Paquetes y salidas: crear, editar, activar, cerrar o eliminar | No | Sí | No (oculto) |
| Reservas: ver | No | Todas | Solo las suyas |
| Reservas: crear, editar, confirmar, cancelar | No | Sí | Sí |
| Reservas: eliminar (solo pendientes y sin pagos) | No | Sí | Sí |
| Reservas: completar | No | Sí | No (oculto) |
| Pagos: ver y registrar | No | Sí | Sí |
| Usuarios de la agencia | No | Sí | No (va a `/sin-permiso`) |
| Mi agencia | No | Sí (solo lectura) | No (va a `/sin-permiso`) |
| Mi perfil y cambio de contraseña | Sí | Sí | Sí |

Si la agencia está en modo consulta (suscripción vencida o agencia desactivada), los botones de escritura
aparecen deshabilitados y no ocultos, y un banner bajo la barra superior explica el motivo. Las lecturas siguen
funcionando.

## Usuarios de prueba

Estos usuarios vienen del seed del backend. La contraseña es el valor de `SEED_PASSWORD` en el `.env` del
backend. No se incluye en este documento: consúltala ahí.

| Email | Rol | Agencia |
|---|---|---|
| superadmin@viajagest.pe | SUPER_ADMIN | Ninguna (gestiona la plataforma) |
| admin@andestravel.pe | ADMIN_AGENCIA | Andes Travel (plan Profesional, vigente) |
| agente@andestravel.pe | AGENTE | Andes Travel |
| agente2@andestravel.pe | AGENTE | Andes Travel |
| admin@costatours.pe | ADMIN_AGENCIA | Costa Tours (otra agencia, para comprobar el aislamiento) |
| admin@selvaexpediciones.pe | ADMIN_AGENCIA | Selva Expediciones (plan Básico vencido: modo consulta) |

## Guía de prueba manual por rol

### SUPER_ADMIN (`superadmin@viajagest.pe`)

1. Inicia sesión y entra al Panel de plataforma, el primer ítem del menú.
2. En Planes, crea un plan. Un límite vacío significa ilimitado.
3. En Agencias, crea una agencia con su administrador y una suscripción (plan y días).
4. En el detalle de la agencia, suspende la suscripción y vuelve a activarla. Una suscripción vencida no se
   reactiva: hay que renovarla.
5. Intenta abrir `/clientes`. La aplicación muestra la pantalla de sin permiso, porque el SUPER_ADMIN no opera
   datos de agencias.

### ADMIN_AGENCIA (`admin@andestravel.pe`)

1. En Clientes, crea un cliente con sus datos y guárdalo.
2. En Paquetes, crea un paquete. Desde su detalle, agrega una salida con fecha futura, fecha de regreso
   posterior y cupo de al menos 1.
3. En Reservas, crea una reserva para ese cliente en esa salida, con al menos un pasajero. Queda en estado
   pendiente.
4. Abre la reserva y registra un pago que cubra al menos el 30 % del total. Después cambia el estado a
   confirmada. El porcentaje mínimo puede variar según la configuración del backend (`ADELANTO_MINIMO_PCT`).
5. Registra el saldo restante. Cuando el saldo llegue a cero, cambia el estado a completada. El total y el saldo
   los calcula la API; la pantalla solo los muestra.

### AGENTE (`agente@andestravel.pe`)

1. Inicia sesión. El menú muestra «Mis reservas» y no muestra Usuarios ni Mi agencia.
2. En Reservas, comprueba que solo aparecen tus reservas.
3. Crea una reserva nueva, regístrale un pago y confírmala.
4. En Clientes, comprueba que no hay botón para eliminar. En Paquetes y Salidas, comprueba que no hay botones
   para crear, editar ni eliminar.
5. En una reserva, comprueba que no aparece la acción de completar. Si abres por URL una reserva de
   `agente2@andestravel.pe`, la API responde no encontrada (404), porque el agente solo ve sus reservas.

### ADMIN_AGENCIA en modo consulta (`admin@selvaexpediciones.pe`)

1. Inicia sesión. Aparece el banner de modo consulta bajo la barra superior.
2. Abre Clientes, Paquetes y Reservas. Los listados cargan sus datos, porque las lecturas están permitidas.
3. Comprueba que los botones de crear, editar, eliminar, registrar pagos y cambiar estado están deshabilitados.
   Al pasar el cursor sobre ellos, o al enfocarlos, se muestra el motivo.
4. Abre Mi agencia y comprueba que la suscripción figura como vencida.

## Notas

- La sesión se guarda en `sessionStorage`, así que es por pestaña. Cerrar la pestaña cierra la sesión, y abrir
  la aplicación en otra pestaña pide iniciar sesión de nuevo.
- El token dura 8 horas por defecto (`JWT_EXPIRES_IN` en el backend). Cuando vence, la API responde 401 y la
  aplicación cierra la sesión.
- El login permite 10 intentos cada 15 minutos por IP (valores por defecto del backend). Al superar el límite, la
  API responde 429 y la pantalla lo indica. El contador está en memoria del servidor.
- Los montos llegan de la API como cadenas con dos decimales y los calcula el backend. La interfaz solo los
  formatea.
- No hay datos simulados: todo lo que se muestra viene de la API. Si el backend no está en marcha, las pantallas
  muestran el error de conexión.

## Build, lint y pruebas

```bash
npm run build     # compila a dist/
npm run preview   # sirve dist/ (puerto 4173, sin CORS hacia el backend: úsalo solo para revisar el build)
npm run lint      # ESLint, sin avisos permitidos
npm test          # pruebas una vez
```

Cobertura actual de pruebas: 128 pruebas en 20 archivos, todas en verde en la última ejecución de `npm test`.
Las pruebas cubren utilidades (formato, fechas, dinero, estados, validación, query), la capa HTTP (cliente,
errores y sesión), las rutas y permisos, los hooks de formularios y listados, y componentes clave (diálogos,
paginación, campos, formulario de clientes, cambio de estado y editor de pasajeros de reservas, formulario de
usuarios).
