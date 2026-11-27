# ViajaGest · Backend (API REST)

API REST de ViajaGest, un SaaS multi-tenant para agencias de viajes. Cada agencia es un tenant con datos
aislados (RN-01). Stack: Node.js, Express 4, Prisma 6, MySQL 8, Zod, JWT (jsonwebtoken), bcryptjs y Jest.

## Requisitos

- Node.js 20 LTS o superior
- MySQL 8 (o MariaDB 10.5 o superior; XAMPP/WAMP sirven si traen MariaDB 10.5+)
- npm

## Puesta en marcha (instalación nueva)

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Crea el usuario y las bases en MySQL (`viajagest_dev` y `viajagest_test`). El script es idempotente y
   solo para desarrollo local; ejecútalo con un usuario administrador (en XAMPP/WAMP, `root` sin contraseña):

   ```bash
   mysql -u root -p < scripts/mysql-local.sql
   ```

   (También puedes pegar el contenido de `scripts/mysql-local.sql` en phpMyAdmin > SQL.) El usuario
   `viajagest` recibe permisos globales porque `prisma migrate dev` crea una base "shadow" temporal.
   Mantén la collation por defecto (`_ci`, no distingue mayúsculas): las búsquedas `q` dependen de ella.

3. Crea los archivos de entorno a partir de la plantilla `.env.example`:

   ```bash
   cp .env.example .env
   cp .env.example .env.test
   ```

   Rellena en ambos `JWT_SECRET` (obligatoria, al menos 32 caracteres). Genera un valor aleatorio con:

   ```bash
   node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   ```

   En `.env.test` cambia el nombre de la base en `DATABASE_URL` de `viajagest_dev` a `viajagest_test` (las
   pruebas borran esa base; nunca la apuntes a la de desarrollo) y deja `BCRYPT_ROUNDS=4` y
   `AUTH_RATE_LIMIT_MAX=1000` para que las pruebas sean rápidas. Los archivos `.env` y `.env.test` están en
   `.gitignore` y no se suben al repositorio. Guarda `.env` en UTF-8 (`PLAN_REGISTRO=Básico` lleva tilde).

   `SEED_PASSWORD` es la contraseña de los usuarios de ejemplo. Debe tener de 8 a 72 caracteres, con al menos
   una letra y un dígito. El seed se niega a arrancar si no la cumple, sin mostrar el valor.

4. **Aplica las migraciones (obligatorio antes de todo lo demás).** El repositorio incluye las migraciones en
   `prisma/migrations/`. Sin aplicarlas, ni el seed ni las pruebas funcionan.

   ```bash
   npx prisma migrate dev
   ```

   Esto aplica las migraciones a `viajagest_dev` y genera el cliente Prisma. Si cambias
   `prisma/schema.prisma`, crea una nueva migración con `npx prisma migrate dev --name <descripcion>` y haz
   commit de la carpeta `prisma/migrations/`.

5. Carga los datos de ejemplo (idempotente: vacía y vuelve a cargar):

   ```bash
   npm run db:seed
   ```

   Al final el seed muestra "Autocomprobación OK" y la tabla de usuarios. No imprime contraseñas, hashes ni
   `JWT_SECRET`.

6. Arranca el servidor en modo desarrollo (recarga automática):

   ```bash
   npm run dev
   ```

   La API queda en `http://localhost:3000/api/v1`, el chequeo de salud en `http://localhost:3000/health` y la
   documentación interactiva en `http://localhost:3000/api-docs`.

## Actualizar desde la Fase 2

Para una base de datos y un `.env` que ya existen de la Fase 2:

1. En `.env` y en `.env.test`, añade `JWT_SECRET` (ver el paso 3 de arriba) y las variables nuevas de la
   tabla de la sección siguiente. Elimina de esos archivos las variables que ya no figuran en `.env.example`.
2. Instala las dependencias nuevas (`jsonwebtoken`, `helmet`, `express-rate-limit`, `swagger-ui-express` y
   las de desarrollo):

   ```bash
   npm install
   ```

3. Aplica la migración que añade el control de sesiones (`Usuario.tokenVersion`):

   ```bash
   npx prisma migrate dev --name auth_token_version
   ```

   Si Prisma pide un reset porque las migraciones locales no coinciden con el esquema, puedes usar
   `npm run db:reset` en desarrollo. Borra todos los datos locales.

4. Vuelve a cargar los datos de ejemplo, que ahora incluyen la agencia Selva Expediciones y los usuarios con
   contraseña:

   ```bash
   npm run db:seed
   ```

## Variables de entorno

| Variable | Obligatoria | Por defecto | Descripción |
|---|---|---|---|
| `NODE_ENV` | No | `development` | Entorno. El seed se niega a correr en `production` |
| `PORT` | No | `3000` | Puerto de la API |
| `DATABASE_URL` | Sí | — | Cadena de conexión a MySQL, por ejemplo `mysql://viajagest:viajagest@localhost:3306/viajagest_dev` |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Origen permitido del frontend |
| `ADELANTO_MINIMO_PCT` | No | `30` | Porcentaje mínimo pagado para confirmar una reserva |
| `TZ_NEGOCIO` | No | `America/Lima` | Zona horaria del negocio (fechas de vigencia y del panel) |
| `SEED_PASSWORD` | Para el seed | — | Contraseña de los usuarios de ejemplo (8 a 72 caracteres, con letras y dígitos) |
| `JWT_SECRET` | Sí | — | Clave para firmar los tokens (HS256). Al menos 32 caracteres y no puede ser un texto de ejemplo. Nunca se versiona |
| `JWT_EXPIRES_IN` | No | `8h` | Vencimiento del token: `<número><s\|m\|h\|d>` (con unidad) |
| `BCRYPT_ROUNDS` | No | `10` | Costo de bcrypt, entre 4 y 15; en `production` al menos 10 |
| `AUTH_RATE_LIMIT_MAX` | No | `10` | Intentos permitidos por IP en `/auth/login` y en `/auth/register-agencia` |
| `AUTH_RATE_LIMIT_WINDOW_MIN` | No | `15` | Ventana del límite de intentos, en minutos |
| `PLAN_REGISTRO` | No | `Básico` | Plan con el que se crea la suscripción del registro público (debe existir y estar activo) |
| `DIAS_SUSCRIPCION_INICIAL` | No | `30` | Días de la suscripción inicial del registro público (1 a 366) |
| `TX_MAX_WAIT_MS`, `TX_TIMEOUT_MS` | No | `10000`, `15000` | Espera y duración máximas de las transacciones interactivas de Prisma (ms) |

Los mensajes de error de arranque nombran la variable pero nunca muestran su valor.

## Autenticación

La API usa un único token de acceso JWT, sin refresh. Se obtiene con el login y se envía en la cabecera
`Authorization: Bearer <token>`. No se acepta el token en la URL ni en cookies.

1. Inicia sesión (ruta pública). Sustituye `<SEED_PASSWORD>` por tu valor:

   ```bash
   curl -X POST http://localhost:3000/api/v1/auth/login \
     -H "Content-Type: application/json" \
     -d '{"email":"agente@andestravel.pe","password":"<SEED_PASSWORD>"}'
   ```

   Respuesta (abreviada):

   ```json
   {
     "data": {
       "token": "<token>",
       "tipo": "Bearer",
       "expiraEn": "<ISO 8601 del vencimiento>",
       "usuario": { "id": 3, "rol": "AGENTE", "agenciaId": 1, "agencia": { "id": 1, "nombre": "Andes Travel", "activa": true } }
     }
   }
   ```

2. Usa el token en cada petición:

   ```bash
   curl http://localhost:3000/api/v1/clientes -H "Authorization: Bearer <token>"
   ```

   En PowerShell usa `curl.exe` (el alias `curl` de PowerShell tiene otra sintaxis) o Git Bash.

Reglas que conviene conocer:

- Sin token, con un token mal formado, firmado con otra clave o vencido: **401** `UNAUTHENTICATED`.
- La API consulta el usuario en cada petición. Si el usuario está desactivado, cambió de rol o cambió su
  contraseña, su token anterior da **401** en la siguiente petición, sin esperar a que venza.
- `PATCH /auth/password` devuelve un token nuevo y invalida el anterior.
- Un `ADMIN_AGENCIA` que cambia **su propia** contraseña con `PUT /usuarios/:id` debe enviar `passwordActual` (si falta o es
  incorrecta, **422**) y su sesión se cierra sin token nuevo (para conservarla use `PATCH /auth/password`); si cambia la de
  **otro** usuario de la agencia no la envía (si la envía, **422**), sus sesiones se cierran y la respuesta trae `meta.aviso`.
- Un login con contraseña incorrecta o email inexistente responde lo mismo (**401** `CREDENCIALES_INVALIDAS`).
  Si la contraseña es correcta pero el usuario está inactivo, responde **403** `USUARIO_INACTIVO`.
- Demasiados intentos de login o de registro desde la misma IP responden **429** `DEMASIADAS_SOLICITUDES`
  durante `AUTH_RATE_LIMIT_WINDOW_MIN` minutos. Cada ruta lleva su propio contador. El contador vive en
  memoria, así que detrás de un proxy todos los clientes comparten IP.
- Registro público de una agencia: `POST /auth/register-agencia` crea la agencia, su suscripción inicial
  (plan `PLAN_REGISTRO`) y su primer ADMIN_AGENCIA, y devuelve ya un token.

## Roles y permisos

| Área | SUPER_ADMIN | ADMIN_AGENCIA | AGENTE |
|---|---|---|---|
| Login, registro de agencia, perfil y cambio de contraseña | Sí | Sí | Sí |
| Planes, agencias, suscripciones y `/panel/plataforma` | Sí | No (403) | No (403) |
| Datos de su agencia (`/mi-agencia`) y gestión de usuarios | No (403) | Sí | No (403) |
| Clientes: listar, crear, ver y editar | No (403) | Sí | Sí |
| Clientes: eliminar | No (403) | Sí | No (403) |
| Paquetes y salidas: consultar | No (403) | Sí | Sí |
| Paquetes y salidas: crear, editar y eliminar | No (403) | Sí | No (403) |
| Reservas y pagos | No (403) | Sí | Sí (solo ve sus reservas; si no son suyas, 404) |
| Completar una reserva | No (403) | Sí | No (403) |
| Panel de resumen de la agencia (`/panel/resumen`) | No (403) | Sí | Sí (solo sus reservas) |

Reglas transversales de la agencia:

- **Lecturas (GET) siempre permitidas** a los usuarios de la agencia, aunque la agencia esté desactivada o sin
  suscripción vigente (RN-04). Así quedan en solo lectura.
- **Escrituras** (POST, PUT, PATCH, DELETE) exigen agencia activa (si no, **403** `AGENCIA_INACTIVA`) y
  suscripción vigente (si no, **403** `SUSCRIPCION_NO_VIGENTE`). Cambiar la propia contraseña no se bloquea.
- El SUPER_ADMIN no opera sobre datos de agencias: recibe **403** en todas las rutas de agencia (RN-01).
- Un ADMIN no puede desactivarse ni cambiarse el rol a sí mismo (**409** `AUTOGESTION_NO_PERMITIDA`), y no
  puede dejar la agencia sin ningún administrador activo (**409** `ULTIMO_ADMIN`).
- Límites del plan (RN-05): crear usuarios, reservas o paquetes por encima del límite responde **409**
  `LIMITE_PLAN`. Un límite `null` en el plan significa ilimitado.

## Documentación de la API y Postman

- **Swagger UI**: `http://localhost:3000/api-docs`. Para probar una ruta protegida, obtén el token con
  `POST /auth/login` y pégalo en el botón **Authorize** (esquema `bearerAuth`).
- **OpenAPI 3.0.3** en JSON: `http://localhost:3000/api-docs.json`.
- **Postman**: importa `postman/ViajaGest.postman_collection.json` y el entorno
  `postman/ViajaGest.local.postman_environment.json`. En el entorno rellena `password` con tu `SEED_PASSWORD`
  (no lo subas al repositorio). Luego ejecuta `npm run db:seed` y lanza el Collection Runner sobre la
  colección, en orden de carpetas (`00 Auth` a `09 Registro público`), con la BD recién cargada.
  Para ejecutarla por línea de comandos: `npx newman run postman/ViajaGest.postman_collection.json -e postman/ViajaGest.local.postman_environment.json --env-var password=<SEED_PASSWORD>`.

## Scripts

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor con recarga automática (`node --watch`) |
| `npm start` | Servidor sin recarga |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:deploy` | `prisma migrate deploy` (producción) |
| `npm run db:seed` | Carga los datos de ejemplo (idempotente) |
| `npm run db:reset` | Borra y recrea la BD, vuelve a migrar y carga el seed (destructivo) |
| `npm run test:unit` | Pruebas unitarias. No necesitan MySQL |
| `npm run test:integration` | Pruebas de integración contra `viajagest_test` (requiere MySQL) |
| `npm test` | Todas las pruebas |
| `npm run test:cov` | Todas las pruebas con cobertura (objetivo: 70 % o más en `src/modules/**/*.service.js`) |

## Pruebas

- **`npm run test:unit`**: reglas puras y lógica con mocks de Prisma (tokens, contraseñas, middlewares,
  límites, suscripciones, usuarios, matriz de autorización, OpenAPI y Postman). No requiere base de datos ni
  `.env.test`: las variables que faltan se rellenan en `tests/setup/jest.setup.js`.
- **`npm run test:integration`**: flujos HTTP completos con supertest contra MySQL. Usa `.env.test`.
  Antes de la suite, `tests/setup/globalSetup.js` reinicia la BD de pruebas con
  `prisma migrate reset --force --skip-seed`, por eso solo se ejecuta sobre una BD cuyo nombre termina en `_test`.
- **`npm test`** ejecuta ambas. **`npm run test:cov`** mide la cobertura y falla si los servicios de
  `src/modules/**` quedan por debajo del 70 %.

Orden de validación completo (requiere haber hecho la puesta en marcha):

```bash
npm run db:reset      # recrea viajagest_dev con las migraciones y el seed
npm run db:seed       # ejecútalo otra vez: debe terminar con "Autocomprobación OK"
npm run test:unit
npm run test:integration
npm run test:cov
```

Carpetas de pruebas:

- `tests/unit/`: reglas puras y pruebas con mocks (`tests/unit/mocks/prismaClient.js` sustituye a `@prisma/client`).
- `tests/integration/`: flujos HTTP completos con supertest.
- `tests/helpers/`: `headersDe(usuario)` (firma un JWT real con el `JWT_SECRET` de pruebas), `tokenDe`, `login`,
  `limpiarBD` y `crearEscenario` (dos agencias con un SUPER_ADMIN).

## Usuarios del seed

Todos usan la contraseña definida en `SEED_PASSWORD` (`.env`). La agencia Selva Expediciones tiene una
suscripción que venció ayer: su admin puede iniciar sesión y leer datos, pero sus escrituras responden 403
`SUSCRIPCION_NO_VIGENTE`. Sirve para comprobar la regla RN-04.

| Email | Rol | Agencia (id) | Usuario id | Notas |
|---|---|---|---|---|
| superadmin@viajagest.pe | SUPER_ADMIN | (ninguna) | 1 | Gestiona la plataforma; 403 en todas las rutas de agencia |
| admin@andestravel.pe | ADMIN_AGENCIA | Andes Travel (1) | 2 | Plan Profesional, suscripción vigente |
| agente@andestravel.pe | AGENTE | Andes Travel (1) | 3 | Solo ve sus reservas (RN-18) |
| agente2@andestravel.pe | AGENTE | Andes Travel (1) | 4 | Solo ve sus reservas (RN-18) |
| admin@costatours.pe | ADMIN_AGENCIA | Costa Tours (2) | 5 | Agencia distinta, para probar el aislamiento |
| admin@selvaexpediciones.pe | ADMIN_AGENCIA | Selva Expediciones (3) | 6 | Plan Básico vencido ayer: lectura sí, escritura 403 `SUSCRIPCION_NO_VIGENTE` |

## Endpoints

Base: `http://localhost:3000/api/v1`. Salvo las filas marcadas como públicas, todas requieren
`Authorization: Bearer <token>`. La matriz completa de roles está en la sección anterior.

| Módulo | Método | Ruta | Acceso | Descripción |
|---|---|---|---|---|
| Sistema | GET | `/health` (y `/api/v1/health`) | Público | Estado del servicio y de la BD |
| Sistema | GET | `/api-docs`, `/api-docs.json` | Público | Documentación interactiva y OpenAPI |
| Auth | POST | `/auth/register-agencia` | Público (con límite de intentos) | Registro de agencia con su suscripción inicial y su admin; devuelve token |
| Auth | POST | `/auth/login` | Público (con límite de intentos) | Inicio de sesión; devuelve token |
| Auth | GET | `/auth/me` | Autenticado | Perfil, agencia y `soloLectura` |
| Auth | PATCH | `/auth/password` | Autenticado | Cambia la contraseña y devuelve un token nuevo |
| Usuarios | GET | `/usuarios` | ADMIN_AGENCIA | Listar usuarios de la agencia, con filtros `q`, `rol` y `activo` |
| Usuarios | POST | `/usuarios` | ADMIN_AGENCIA | Crear usuario (RN-05, email único en la plataforma) |
| Usuarios | GET | `/usuarios/:id` | ADMIN_AGENCIA | Obtener usuario |
| Usuarios | PUT | `/usuarios/:id` | ADMIN_AGENCIA | Actualizar; desactivar o cambiar rol o contraseña invalida sus tokens; la propia contraseña exige `passwordActual` |
| Planes | GET | `/planes` | SUPER_ADMIN | Listar planes |
| Planes | POST | `/planes` | SUPER_ADMIN | Crear plan (`null` en un límite = ilimitado) |
| Planes | GET | `/planes/:id` | SUPER_ADMIN | Obtener plan, con agencias con suscripción activa |
| Planes | PUT | `/planes/:id` | SUPER_ADMIN | Actualizar plan |
| Planes | DELETE | `/planes/:id` | SUPER_ADMIN | Eliminar; 409 `PLAN_EN_USO` si tiene suscripciones |
| Agencias | GET | `/agencias` | SUPER_ADMIN | Listar agencias, con su suscripción actual |
| Agencias | POST | `/agencias` | SUPER_ADMIN | Crear agencia con admin y suscripción a elegir (plan y días) |
| Agencias | GET | `/agencias/:id` | SUPER_ADMIN | Detalle con suscripciones y consumo |
| Agencias | PUT | `/agencias/:id` | SUPER_ADMIN | Actualizar datos o activar/desactivar (el RUC no se edita) |
| Suscripciones | POST | `/agencias/:id/suscripciones` | SUPER_ADMIN | Asignar o renovar un plan (conserva los días que quedan) |
| Suscripciones | PATCH | `/suscripciones/:id` | SUPER_ADMIN | Suspender (`SUSPENDIDA`) o reactivar (`ACTIVA`) |
| Mi agencia | GET | `/mi-agencia` | ADMIN_AGENCIA | Datos, suscripción y consumo del plan |
| Clientes | GET | `/clientes` | ADMIN_AGENCIA, AGENTE | Listar, con filtros `q` y `activo` |
| Clientes | POST | `/clientes` | ADMIN_AGENCIA, AGENTE | Crear cliente (RN-03: documento único por agencia) |
| Clientes | GET | `/clientes/:id` | ADMIN_AGENCIA, AGENTE | Obtener cliente |
| Clientes | PUT | `/clientes/:id` | ADMIN_AGENCIA, AGENTE | Actualizar campos (parcial) |
| Clientes | DELETE | `/clientes/:id` | ADMIN_AGENCIA | Eliminar; 409 `TIENE_RESERVAS` si tiene reservas (RN-17) |
| Paquetes | GET | `/paquetes` | ADMIN_AGENCIA, AGENTE | Listar, con filtros `destino`, `tipo`, `activo`, `precioMin`, `precioMax`, `q` |
| Paquetes | POST | `/paquetes` | ADMIN_AGENCIA | Crear paquete (RN-05: `maxPaquetes`) |
| Paquetes | GET | `/paquetes/:id` | ADMIN_AGENCIA, AGENTE | Obtener paquete |
| Paquetes | PUT | `/paquetes/:id` | ADMIN_AGENCIA | Actualizar paquete; reactivarlo también aplica RN-05 |
| Paquetes | DELETE | `/paquetes/:id` | ADMIN_AGENCIA | Eliminar; 409 si tiene salidas con reservas (RN-17) |
| Salidas | GET | `/paquetes/:id/salidas` | ADMIN_AGENCIA, AGENTE | Listar salidas de un paquete |
| Salidas | POST | `/paquetes/:id/salidas` | ADMIN_AGENCIA | Crear salida (RN-07: fecha futura, regreso posterior, cupo ≥ 1) |
| Salidas | GET | `/salidas` | ADMIN_AGENCIA, AGENTE | Listar salidas, con filtros `estado`, `paqueteId`, `desde`, `hasta`, `conCupo` |
| Salidas | GET | `/salidas/:id` | ADMIN_AGENCIA, AGENTE | Obtener salida con cupo ocupado y disponible |
| Salidas | PUT | `/salidas/:id` | ADMIN_AGENCIA | Actualizar salida; no baja el cupo por debajo de los ocupados (RN-08) |
| Salidas | DELETE | `/salidas/:id` | ADMIN_AGENCIA | Eliminar; 409 si tiene reservas |
| Reservas | GET | `/reservas` | ADMIN_AGENCIA, AGENTE | Listar, con filtros `estado`, `clienteId`, `salidaId`, `q`, `desde`, `hasta` |
| Reservas | POST | `/reservas` | ADMIN_AGENCIA, AGENTE | Crear reserva con pasajeros; genera `RES-AAAA-NNNN` (RN-19) y aplica RN-05 (`maxReservasMes`) |
| Reservas | GET | `/reservas/:id` | ADMIN_AGENCIA, AGENTE | Detalle con pasajeros, pagos y resumen financiero |
| Reservas | PUT | `/reservas/:id` | ADMIN_AGENCIA, AGENTE | Editar observaciones o pasajeros (solo `PENDIENTE`) |
| Reservas | DELETE | `/reservas/:id` | ADMIN_AGENCIA, AGENTE | Eliminar (solo `PENDIENTE` y sin pagos); responde 204 |
| Reservas | PATCH | `/reservas/:id/estado` | ADMIN_AGENCIA, AGENTE | Cambiar estado: `CONFIRMADA` (adelanto 30 %), `COMPLETADA` (saldo cero; solo el admin), `CANCELADA` |
| Pagos | GET | `/reservas/:id/pagos` | ADMIN_AGENCIA, AGENTE | Listar pagos con total, pagado y saldo |
| Pagos | POST | `/reservas/:id/pagos` | ADMIN_AGENCIA, AGENTE | Registrar pago (no se edita ni se elimina, RN-14) |
| Panel | GET | `/panel/resumen` | ADMIN_AGENCIA, AGENTE | Reservas por estado, ingresos del mes y salidas próximas |
| Panel | GET | `/panel/plataforma` | SUPER_ADMIN | Totales de la plataforma: agencias, suscripciones, planes e ingreso estimado (sin datos de clientes, reservas ni pagos) |

## Formato de respuesta

- Éxito: `{ "data": ... }`. Los listados añaden `"meta": { "page", "limit", "total", "totalPages" }`.
- Error: `{ "error": { "code", "message", "details"? } }`. En 422, `details` es una lista `[{ "campo", "mensaje" }]`.
- Montos: strings con dos decimales (`"1500.00"`).
- Paginación: `page` (desde 1, por defecto 1) y `limit` (1 a 100, por defecto 10).
- Ninguna respuesta incluye `passwordHash` ni `tokenVersion`.
- Cuerpos JSON estrictos: un campo que no existe en el contrato (por ejemplo `rol` o `agenciaId` al crear un
  usuario) responde 422.

## Códigos de error

| Código | HTTP | Cuándo |
|---|---|---|
| `INVALID_JSON` | 400 | El cuerpo no es JSON válido |
| `BAD_REQUEST` | 400 | Solicitud inválida |
| `INVALID_ID` | 400 | El identificador de la URL no es un entero positivo |
| `UNAUTHENTICATED` | 401 | Falta el token, es inválido, está vencido, o el usuario ya no es válido (inexistente, inactivo, o con el token desactualizado) |
| `CREDENCIALES_INVALIDAS` | 401 | Email o contraseña incorrectos (mismo mensaje en ambos casos); en `PATCH /auth/password` la contraseña actual va en 422 |
| `FORBIDDEN` | 403 | Rol sin permiso, o el SUPER_ADMIN intenta operar datos de agencias; el agente no puede completar reservas |
| `USUARIO_INACTIVO` | 403 | Contraseña correcta, pero el usuario está desactivado |
| `AGENCIA_INACTIVA` | 403 | Escritura en una agencia desactivada (las lecturas siguen permitidas) |
| `SUSCRIPCION_NO_VIGENTE` | 403 | Escritura sin suscripción vigente (las lecturas siguen permitidas) |
| `NOT_FOUND` | 404 | Recurso inexistente o de otra agencia (también reservas de otro agente, RN-18) |
| `VALIDATION_ERROR` | 422 | Datos inválidos; `details` indica los campos |
| `PAYLOAD_TOO_LARGE` | 413 | El cuerpo supera 100 kb |
| `DEMASIADAS_SOLICITUDES` | 429 | Demasiados intentos de login o de registro desde la misma IP |
| `DUPLICADO` | 409 | Ya existe un registro con esos datos (RN-03) |
| `EMAIL_DUPLICADO` | 409 | El email ya está registrado en la plataforma (RN-02) |
| `RUC_DUPLICADO` | 409 | El RUC ya pertenece a otra agencia |
| `PLAN_DUPLICADO` | 409 | Ya existe un plan con ese nombre |
| `PLAN_EN_USO` | 409 | No se elimina un plan que tiene suscripciones; desactívalo con `activo: false` |
| `PLAN_INACTIVO` | 409 | El plan elegido está inactivo |
| `PLAN_NO_DISPONIBLE` | 409 | El plan de registro (`PLAN_REGISTRO`) no existe o está inactivo |
| `LIMITE_PLAN` | 409 | Se alcanzó el límite del plan (usuarios, reservas del mes o paquetes); `details` indica `recurso`, `limite` y `usados` |
| `AUTOGESTION_NO_PERMITIDA` | 409 | Un admin intenta desactivarse o cambiar su propio rol |
| `ULTIMO_ADMIN` | 409 | La operación dejaría la agencia sin ningún ADMIN_AGENCIA activo |
| `SUSCRIPCION_ACTIVA_EXISTENTE` | 409 | La agencia ya tiene otra suscripción activa |
| `SUSCRIPCION_EXPIRADA` | 409 | No se reactiva una suscripción vencida; hay que renovarla |
| `TRANSICION_INVALIDA` | 409 | Cambio de estado no permitido (reservas RN-12; suscripciones) |
| `TIENE_RELACIONES` | 409 | El registro tiene datos relacionados que impiden borrarlo |
| `TIENE_RESERVAS` | 409 | Cliente, paquete o salida con reservas (RN-17) |
| `CUPO_MENOR_OCUPADOS` | 409 | El cupo no puede bajar de los pasajeros ya ocupados (RN-08) |
| `SALIDA_NO_DISPONIBLE` | 409 | La salida no está abierta o el paquete está inactivo (RN-09) |
| `CUPO_INSUFICIENTE` | 409 | Los pasajeros solicitados superan los cupos disponibles (RN-10) |
| `CLIENTE_INACTIVO` | 409 | No se puede reservar con un cliente desactivado |
| `ADELANTO_INSUFICIENTE` | 409 | Lo pagado no alcanza el 30 % para confirmar (RN-13) |
| `PAGO_EXCEDE_TOTAL` | 409 | El pago supera el saldo pendiente (RN-14) |
| `RESERVA_CANCELADA` | 409 | No se registran pagos en reservas canceladas (RN-14) |
| `SALDO_PENDIENTE` | 409 | No se completa una reserva con saldo pendiente (RN-15) |
| `RESERVA_NO_EDITABLE` | 409 | Solo se editan o eliminan reservas pendientes (RN-17) |
| `TOTAL_MENOR_PAGADO` | 409 | Al editar pasajeros, el nuevo total queda por debajo de lo pagado |
| `CONFLICTO_CONCURRENCIA` | 409 | Choque de transacciones concurrentes; reintenta la operación |
| `NOT_FOUND` (ruta) | 404 | Ruta inexistente: "Ruta no encontrada" (con token válido; sin token responde 401) |
| `INTERNAL_ERROR` | 500 | Error no controlado (el detalle solo va al log del servidor) |
