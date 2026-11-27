# Plan Fase 3 (backend: seguridad y calidad) · ViajaGest

Documento para los agentes implementadores (Sonnet y Haiku) y para la revisión final (Opus). Todo lo que
aparece como contrato (rutas, firmas, códigos, nombres de archivo) es obligatorio. Si un contrato resulta
imposible, el agente lo anota en su informe con la razón y no improvisa otro.

Fuentes: código de la Fase 2 en `viajagest/backend`, `fase 2/docs/plan-fase-2.md`, Hito 1 ("Análisis y diseño
técnico de ViajaGest", secciones 3.1 a 3.4, 6 y 7.3) y los requisitos del curso para la unidad III.

---

## 1. Alcance, exclusiones y decisiones

### 1.1 Qué se hace

- Autenticación con JWT y bcryptjs: login, registro público de agencia (RF-02), perfil (`/auth/me`) y cambio
  de contraseña.
- Autorización por rol (SUPER_ADMIN, ADMIN_AGENCIA, AGENTE) en **todas** las rutas, y la cadena
  `authenticate → tenant → subscription → authorize → validate`, que reemplaza a `devContext` sin tocar la
  firma de los servicios (`fn(ctx, ...)` con `ctx = { agenciaId, usuarioId, rol }`).
- Módulos nuevos: `auth`, `usuarios` y `plataforma` (planes, agencias, suscripciones, mi-agencia) y
  `GET /panel/plataforma`.
- RN-02 (email único, 409), RN-04 (suscripción vigente y agencia activa para escribir, 403), RN-05 (límites del
  plan, 409 `LIMITE_PLAN`) y la segunda parte de RN-19 (un admin no se desactiva a sí mismo ni deja la agencia
  sin admin activo, 409).
- `helmet`, límite de intentos en `/auth/login` y `/auth/register-agencia`, y validación estricta de variables
  de entorno (sin secretos en el repositorio).
- OpenAPI 3.0.3 de los 47 endpoints (más los 2 extra) en `/api-docs`, con esquema de seguridad `bearerAuth`.
- Colección Postman v2.1 y su entorno.
- Pruebas: unitarias con mocks (se ejecutan en este espacio de trabajo) e integración con MySQL (las ejecuta
  el usuario en su PC). Cobertura de 70 % o más en `src/modules/**/*.service.js`.

### 1.2 Qué NO se hace

- Frontend (RF-22) y cualquier cambio pensado solo para él, salvo `soloLectura` en `/auth/me`, que es barato.
- Refresh tokens, revocación por lista negra, recuperación de contraseña por correo, 2FA, bloqueo de cuentas.
- Pasarela de pago y vencimiento automático de suscripciones mediante tareas programadas (la vigencia se
  calcula al momento de cada petición; ver 4.4).
- Gestión de usuarios SUPER_ADMIN por API (solo el seed los crea).
- Cambios en las reglas de negocio de la Fase 2 (clientes, catálogo, reservas, pagos, panel de agencia), salvo
  añadir RN-05 en la creación de paquetes y reservas.

### 1.3 Decisiones de diseño

| # | Decisión | Justificación |
|---|---|---|
| D1 | **Un solo token de acceso JWT**, sin refresh, con vencimiento `JWT_EXPIRES_IN` (por defecto `8h`) | Es lo que pide el curso y el Hito 1 (RNF-02). Una jornada laboral cabe en 8 h y el refresh duplica la superficie de ataque y las pruebas. La invalidación anticipada se resuelve con `tokenVersion` (D3) |
| D2 | Claims: `sub` (id del usuario como string), `rol`, `agenciaId` (`null` para el SUPER_ADMIN), `tv` (tokenVersion), `iat`, `exp`, `iss = "viajagest-api"`, `aud = "viajagest"`. Firma **HS256**; al verificar se fija `algorithms: ['HS256']`, `issuer` y `audience` | Coincide con el Hito 1 ("el token lleva id, rol y agencia"). Fijar el algoritmo evita `alg: none` y la confusión de algoritmos |
| D3 | `authenticate` **consulta el usuario en cada petición** (una consulta por id con `select`) y rechaza con 401 si no existe, está inactivo, su `tokenVersion` no coincide con `tv`, o su `rol`/`agenciaId` en BD difieren de los del token. Nueva columna `Usuario.tokenVersion Int @default(0)`, que se incrementa al cambiar la contraseña, el rol o al desactivar | Un usuario desactivado o degradado pierde el acceso en la petición siguiente, no al vencer el token. El costo (una consulta por clave primaria) es despreciable a esta escala. Requiere una migración que el usuario genera en su PC (sección 5.4) |
| D4 | **Registro = `POST /auth/register-agencia`, público**, como define el Hito 1 (RF-02): crea en una transacción la agencia, su suscripción inicial (plan `PLAN_REGISTRO`, por defecto "Básico", por `DIAS_SUSCRIPCION_INICIAL` días, por defecto 30) y su primer ADMIN_AGENCIA, y devuelve un token. No existe un registro "suelto" de usuarios: los usuarios de una agencia los crea su ADMIN (`POST /usuarios`). El SUPER_ADMIN puede dar de alta agencias con plan y duración a elección (`POST /agencias`) usando el mismo servicio | El mensaje del orquestador sugería que las agencias las crea el SUPER_ADMIN, pero el Hito 1 define el registro público; se sigue el Hito 1 y se ofrecen ambos caminos sin duplicar lógica. El abuso del registro público se mitiga con el límite de intentos (D7) y el plan de prueba acotado |
| D5 | Contraseñas: bcryptjs con `BCRYPT_ROUNDS` (por defecto 10; 4 en pruebas). Política para contraseñas nuevas: de 8 a 72 caracteres, como máximo 72 bytes en UTF-8, con al menos una letra y un dígito. En el login solo se exige `min(1).max(72)` | 72 bytes es el límite real de bcrypt (lo que sigue se ignora en silencio). La política mínima es razonable sin ser hostil. El login no valida la política para no revelarla ni bloquear cuentas antiguas |
| D6 | Login: mismo 401 `CREDENCIALES_INVALIDAS` y mismo mensaje si el email no existe o la contraseña no coincide; **siempre** se ejecuta `bcrypt.compare` (contra un hash ficticio si el usuario no existe). Si la contraseña es correcta pero el usuario está inactivo: 403 `USUARIO_INACTIVO`. Una agencia desactivada **no** impide el login (queda en solo lectura, RN-04) | No se revela qué emails existen y el tiempo de respuesta es similar en ambos casos. El 403 por inactividad solo lo ve quien conoce la contraseña |
| D7 | Se añaden las dependencias `jsonwebtoken`, `helmet`, `express-rate-limit` y `swagger-ui-express`, y como devDependencies `@apidevtools/swagger-parser` y `decimal.js` (esta última solo para el mock de Prisma en las pruebas unitarias). Límite: `AUTH_RATE_LIMIT_MAX` peticiones (por defecto 10) por IP cada `AUTH_RATE_LIMIT_WINDOW_MIN` minutos (por defecto 15) en `/auth/login` y `/auth/register-agencia`; al superarlo responde 429 `DEMASIADAS_SOLICITUDES` con el formato estándar | Son librerías estándar y pequeñas. Sin límite, el login permite fuerza bruta y el registro público permite crear agencias sin control |
| D8 | RN-04: **las lecturas (GET) siempre se permiten** a los usuarios de agencia; POST, PUT, PATCH y DELETE exigen agencia activa (si no, 403 `AGENCIA_INACTIVA`) y suscripción vigente (si no, 403 `SUSCRIPCION_NO_VIGENTE`). `PATCH /auth/password` queda fuera de esta regla | Es literal en RN-04 ("solo se permiten consultas") y en la sección 6 del Hito 1 ("subscription se aplica solo a POST, PUT, PATCH y DELETE"). Cambiar la propia contraseña es una acción de seguridad, no de negocio |
| D9 | Vigente = `estado = ACTIVA` y `fechaInicio <= hoy <= fechaFin` (fechas `@db.Date`, comparadas con `hoyISO()` en `TZ_NEGOCIO`, ambos extremos inclusive). Una ACTIVA con `fechaFin` pasada se trata como vencida sin escribir en BD; su estado pasa a `VENCIDA` solo cuando se renueva | RN-04 lo dice tal cual. Se evitan escrituras en un GET y tareas programadas |
| D10 | RN-05 se aplica en el servicio, dentro de la transacción que crea o reactiva el recurso, después de `SELECT ... FROM agencias WHERE id = ? FOR UPDATE`. Error 409 `LIMITE_PLAN` con `details: { recurso, limite, usados }`. `null` = ilimitado. Recursos: usuarios activos de la agencia, reservas creadas en el mes calendario actual (`rangoMesActual()`, incluidas las canceladas) y paquetes activos | Bloquear la fila de la agencia serializa las altas concurrentes de la misma agencia, igual que ya hace `generarCodigo`. El código `LIMITE_PLAN` estaba reservado desde la Fase 2 |
| D11 | `Usuario` se agrega a `MODELOS_TENANT` en `config/prisma.js` | El módulo `usuarios` opera con `forTenant(ctx.agenciaId)` como el resto del negocio y hereda el aislamiento (404 entre agencias). Login, `authenticate` y plataforma usan el cliente base de forma explícita |
| D12 | OpenAPI escrito como **objetos JS estáticos** en `src/docs/` (sin swagger-jsdoc), servido con `swagger-ui-express` en `/api-docs` y como JSON en `/api-docs.json` | Un objeto JS se valida sin servidor (`swagger-parser` en una prueba unitaria), permite reutilizar fragmentos con funciones y no se desincroniza por comentarios mal indentados. La ruta `/api-docs` es la del Hito 1 (RNF-08) |
| D13 | `devContext.js` y `DEV_CONTEXT_ENABLED` **se eliminan por completo**; no se conserva ningún modo de cabeceras. En las pruebas, `headersDe(usuario)` pasa a firmar un JWT real con `JWT_SECRET` de pruebas | Un "modo desarrollo" que acepta identidades por cabecera es una puerta trasera que tarde o temprano llega a producción. Firmar el token en el helper conserva sin cambios las ~180 pruebas existentes |
| D14 | El panel del SUPER_ADMIN (`GET /panel/plataforma`) devuelve solo datos de plataforma (agencias, suscripciones, planes, usuarios), sin cifras de clientes, reservas ni pagos | RN-01: el SUPER_ADMIN no accede a clientes, reservas ni pagos. El Hito 1 dice "totales de la plataforma" sin precisar; se elige la lectura más restrictiva (ver Discrepancias) |
| D15 | Interbloqueos de MySQL (Prisma `P2034`) → 409 `CONFLICTO_CONCURRENCIA` ("reintente la operación") en el `errorHandler` | El bloqueo de la agencia y los bloqueos compartidos que toman las claves foráneas pueden cruzarse en casos raros (ver 4.6). Es preferible un 409 claro a un 500 |

---

## 2. Endpoints

Convenciones de la Fase 2 sin cambios: base `/api/v1`, `{ data }` / `{ data, meta }` en éxito,
`{ error: { code, message, details? } }` en fallo, bodies `.strict()` (un campo extra da 422), id de ruta
inválido 400 `INVALID_ID`, JSON roto 400 `INVALID_JSON`, recurso de otra agencia 404.

Códigos transversales de la cadena de seguridad (no se repiten en cada fila):

- Sin token, token mal formado, firma o algoritmo inválidos, token vencido, usuario inexistente o inactivo,
  `tv`/`rol`/`agenciaId` desactualizados → **401** `UNAUTHENTICATED`.
- Rol no permitido → **403** `FORBIDDEN`. SUPER_ADMIN en una ruta de agencia → **403** `FORBIDDEN`.
- Escritura con agencia inactiva → **403** `AGENCIA_INACTIVA`; escritura sin suscripción vigente → **403**
  `SUSCRIPCION_NO_VIGENTE` (solo en las rutas de agencia).

### 2.1 Inventario frente al Hito 1 (47 = 45 de negocio + 2 de sistema)

| Módulo | Endpoint | Estado |
|---|---|---|
| Sistema | `GET /health` (y alias `GET /api/v1/health`) | Existe |
| Sistema | `GET /api-docs` (Swagger UI) | **Nuevo** |
| Sistema (extra) | `GET /api-docs.json` | **Nuevo**, fuera del conteo del Hito 1 |
| Usuarios | `POST /auth/register-agencia`, `POST /auth/login`, `GET /auth/me` | **Nuevos** |
| Usuarios | `GET /usuarios`, `POST /usuarios`, `GET /usuarios/:id`, `PUT /usuarios/:id` | **Nuevos** |
| Usuarios (extra) | `PATCH /auth/password` | **Nuevo**, fuera del conteo del Hito 1 (lo pide el orquestador) |
| Plataforma | `GET /planes`, `POST /planes`, `GET /planes/:id`, `PUT /planes/:id`, `DELETE /planes/:id` | **Nuevos** |
| Plataforma | `GET /agencias`, `POST /agencias`, `GET /agencias/:id`, `PUT /agencias/:id` | **Nuevos** |
| Plataforma | `POST /agencias/:id/suscripciones`, `PATCH /suscripciones/:id`, `GET /mi-agencia` | **Nuevos** |
| Clientes | `GET/POST /clientes`, `GET/PUT/DELETE /clientes/:id` (5) | Existen |
| Catálogo | `GET/POST /paquetes`, `GET/PUT/DELETE /paquetes/:id`, `GET/POST /paquetes/:id/salidas`, `GET /salidas`, `GET/PUT/DELETE /salidas/:id` (11) | Existen (RN-05 en `POST /paquetes` y en la reactivación con `PUT /paquetes/:id`) |
| Reservas | `GET/POST /reservas`, `GET/PUT/DELETE /reservas/:id`, `PATCH /reservas/:id/estado` (6) | Existen (RN-05 en `POST /reservas`) |
| Pagos | `GET/POST /reservas/:id/pagos` (2) | Existen |
| Panel | `GET /panel/resumen` | Existe |
| Panel | `GET /panel/plataforma` | **Nuevo** |

Conteo: 2 + 7 + 12 + 5 + 11 + 6 + 2 + 2 = 47. Extras: `/api/v1/health`, `/api-docs.json`, `PATCH /auth/password`.

### 2.2 DTOs comunes

- **UsuarioPublico**: `{ id, agenciaId, nombre, email, rol, activo, createdAt, updatedAt }`. Nunca
  `passwordHash` ni `tokenVersion`. Se obtiene siempre con el `select` exportado por
  `src/utils/usuarioPublico.js` (`USUARIO_PUBLICO`).
- **Plan**: fila de Prisma tal cual (`precioMensual` sale como string `"49.00"`; los límites son `number | null`).
- **Suscripcion**: `{ id, agenciaId, estado, fechaInicio: 'YYYY-MM-DD', fechaFin: 'YYYY-MM-DD', vigente: boolean,
  plan: { id, nombre, precioMensual, maxUsuarios, maxReservasMes, maxPaquetes }, createdAt }`.
- **Agencia**: `{ id, nombre, ruc, email, telefono, activa, createdAt, updatedAt, suscripcionActual: Suscripcion | null }`.
  `suscripcionActual` = la ACTIVA (aunque esté vencida por fecha: `vigente: false`); si no hay ninguna ACTIVA,
  la más reciente por `createdAt`; si no tiene ninguna, `null`.
- **Sesion**: `{ token, tipo: 'Bearer', expiraEn: <ISO del exp> }`.

### 2.3 Zod reutilizable (nuevo en `src/utils/zodComun.js` o en `src/modules/auth/passwords.js`, ver tareas)

- `emailSchema = z.string().trim().toLowerCase().email().max(120)`.
- `passwordSchema` (contraseñas nuevas): `z.string().min(8).max(72)`, con refinamientos: `Buffer.byteLength(s, 'utf8') <= 72`,
  `/[A-Za-z]/` y `/\d/`. Mensajes en español.
- `rucSchema = z.string().trim().regex(/^\d{11}$/, 'El RUC debe tener 11 dígitos')`.
- `telefonoSchema = z.string().trim().max(20).nullable().optional()`.

### 2.4 Auth (`src/modules/auth`, montado en `/api/v1/auth`)

| Método y ruta | Roles | Body | Éxito | Errores propios |
|---|---|---|---|---|
| `POST /auth/login` | Público, con límite de intentos | `{ email: string (trim, lowercase, ≤120), password: string 1..72 }` strict | 200 `{ data: { ...Sesion, usuario: UsuarioPublico & { agencia: { id, nombre, activa } \| null } } }` | 422 body inválido; 401 `CREDENCIALES_INVALIDAS` (mensaje único: "Correo o contraseña incorrectos"); 403 `USUARIO_INACTIVO` (solo si la contraseña es correcta); 429 `DEMASIADAS_SOLICITUDES` |
| `POST /auth/register-agencia` | Público, con límite de intentos | `{ agencia: { nombre 1..120, ruc, email, telefono? } strict, admin: { nombre 1..120, email, password: passwordSchema } strict }` strict | 201 `{ data: { ...Sesion, usuario: UsuarioPublico, agencia: Agencia, suscripcion: Suscripcion } }` | 422; 409 `RUC_DUPLICADO`; 409 `EMAIL_DUPLICADO` (RN-02); 409 `PLAN_NO_DISPONIBLE` (no existe el plan `PLAN_REGISTRO` o está inactivo); 429. Nada queda creado si falla (una sola transacción) |
| `GET /auth/me` | Cualquier autenticado (incluido SUPER_ADMIN) | — | 200 `{ data: UsuarioPublico & { agencia: { id, nombre, activa } \| null, soloLectura: boolean } }`; `soloLectura` = usuario de agencia con agencia inactiva o sin suscripción vigente; `false` para el SUPER_ADMIN | 401 |
| `PATCH /auth/password` | Cualquier autenticado | `{ passwordActual: string 1..72, passwordNueva: passwordSchema }` strict, con `passwordNueva !== passwordActual` (si son iguales, 422 en `passwordNueva`) | 200 `{ data: Sesion }` (token nuevo; `tokenVersion` incrementado, así que el token anterior deja de valer) | 422 con `details: [{ campo: 'passwordActual', mensaje: 'La contraseña actual no es correcta' }]` si no coincide (no 401, para que un cliente no lo confunda con una sesión caducada); 401 |

### 2.5 Usuarios de la agencia (`src/modules/usuarios`, montado en `/api/v1/usuarios`)

Todos: rol **ADMIN_AGENCIA**; pasan por `tenant` y `subscription`. Operan con `forTenant(ctx.agenciaId)` (D11).

| Método y ruta | Query / Body | Éxito | Errores propios |
|---|---|---|---|
| `GET /usuarios` | Query: `page`, `limit`, `q?` (nombre o email, ≤100), `rol?` (`ADMIN_AGENCIA`\|`AGENTE`), `activo?` (`queryBoolean`) strict | 200 lista de UsuarioPublico, orden `nombre asc, id asc` | 422 |
| `POST /usuarios` | `{ nombre 1..120, email, password: passwordSchema, rol: 'ADMIN_AGENCIA'\|'AGENTE' }` strict (`agenciaId`, `activo`, `SUPER_ADMIN` → 422) | 201 UsuarioPublico | 409 `LIMITE_PLAN` (`recurso: 'usuarios'`); 409 `EMAIL_DUPLICADO` (en toda la plataforma) |
| `GET /usuarios/:id` | — | 200 UsuarioPublico | 404 si es de otra agencia o es el SUPER_ADMIN |
| `PUT /usuarios/:id` | Parcial, al menos un campo: `{ nombre?, email?, rol?, activo?, password? }` strict | 200 UsuarioPublico | 404; 409 `AUTOGESTION_NO_PERMITIDA` (el admin intenta desactivarse o cambiarse el rol a sí mismo); 409 `ULTIMO_ADMIN` (dejaría la agencia sin ADMIN activo; defensivo); 409 `LIMITE_PLAN` (reactivación `activo: true` de un inactivo); 409 `EMAIL_DUPLICADO` |

Reglas de `PUT`: incrementa `tokenVersion` si cambia `password`, si cambia `rol` o si `activo` pasa a `false`.
`password` se guarda como hash, nunca en claro. No existe `DELETE` (RF-04 dice "desactivar").

### 2.6 Plataforma (`src/modules/plataforma`)

Todos los endpoints de planes, agencias y suscripciones: rol **SUPER_ADMIN**. No pasan por `tenant` ni por
`subscription`. Usan el cliente base `prisma` (D11).

**Planes** (`/api/v1/planes`)

| Método y ruta | Query / Body | Éxito | Errores propios |
|---|---|---|---|
| `GET /planes` | `page`, `limit`, `activo?` strict | 200 lista de Plan, orden `precioMensual asc, id asc` | 422 |
| `POST /planes` | `{ nombre 1..50, precioMensual: dineroSchema (≤ 99999999.99), maxUsuarios, maxReservasMes, maxPaquetes, activo? }`. Los tres límites son **obligatorios** y `z.number().int().min(1).max(INT4_MAX).nullable()` (`null` = ilimitado, debe enviarse de forma explícita) | 201 Plan | 409 `PLAN_DUPLICADO` (nombre) |
| `GET /planes/:id` | — | 200 Plan & `{ agenciasConSuscripcionActiva: number }` | 404 |
| `PUT /planes/:id` | Parcial, al menos un campo, mismos tipos | 200 Plan. Bajar un límite por debajo del uso actual **está permitido**: solo impide nuevas altas | 404; 409 `PLAN_DUPLICADO` |
| `DELETE /planes/:id` | — | 204 | 404; 409 `PLAN_EN_USO` si tiene alguna suscripción (sugiere `activo: false`) |

**Agencias** (`/api/v1/agencias`)

| Método y ruta | Query / Body | Éxito | Errores propios |
|---|---|---|---|
| `GET /agencias` | `page`, `limit`, `q?` (nombre, RUC o email), `activa?` strict | 200 lista de Agencia (con `suscripcionActual`) y `usuariosActivos: number`; orden `nombre asc, id asc` | 422 |
| `POST /agencias` | `{ agencia: {...igual que el registro}, admin: {...igual que el registro}, suscripcion: { planId: idEntero, dias?: int 1..366 (por defecto 30) } strict }` strict | 201 `{ data: { agencia: Agencia, admin: UsuarioPublico, suscripcion: Suscripcion } }` (sin token) | 404 plan inexistente; 409 `PLAN_INACTIVO`; 409 `RUC_DUPLICADO`; 409 `EMAIL_DUPLICADO` |
| `GET /agencias/:id` | — | 200 Agencia & `{ suscripciones: Suscripcion[] (createdAt desc), consumo: Consumo }` | 404 |
| `PUT /agencias/:id` | Parcial, al menos un campo: `{ nombre?, email?, telefono?, activa? }` strict (el RUC no se edita → 422) | 200 Agencia | 404 |

**Suscripciones**

| Método y ruta | Body | Éxito | Errores propios |
|---|---|---|---|
| `POST /agencias/:id/suscripciones` (asignar o renovar, RF-07) | `{ planId: idEntero, dias?: int 1..366 (30) }` strict | 201 Suscripcion | 404 agencia; 404 plan; 409 `PLAN_INACTIVO` |
| `PATCH /suscripciones/:id` (suspender o reactivar) | `{ estado: 'SUSPENDIDA' \| 'ACTIVA' }` strict | 200 Suscripcion | 404; 409 `TRANSICION_INVALIDA` (`details: { actual, nuevo }`); 409 `SUSCRIPCION_ACTIVA_EXISTENTE`; 409 `SUSCRIPCION_EXPIRADA` |

Algoritmo de `POST /agencias/:id/suscripciones`, en una transacción con el cliente base:
1. `SELECT id FROM agencias WHERE id = ? FOR UPDATE` (si no hay fila: 404).
2. Plan: inexistente → 404; `activo = false` → 409 `PLAN_INACTIVO`.
3. `actual` = la suscripción `ACTIVA` de la agencia (puede no existir). `hoy = hoyISO()`.
4. `base = actual && esVigente(actual) ? aISOFecha(actual.fechaFin) : hoy` (se conservan los días que quedan).
5. Si existe `actual`: `update estado = 'VENCIDA'`.
6. `create { agenciaId, planId, estado: 'ACTIVA', fechaInicio: hoy, fechaFin: base + dias }` (convención del seed
   y de los fixtures: 30 días = `hoy + 30`).
Las suscripciones `SUSPENDIDA` anteriores se conservan como historial. Cambiar de plan es renovar con otro `planId`.

Transiciones de `PATCH /suscripciones/:id` (bajo `FOR UPDATE` de la agencia dueña):
- `ACTIVA → SUSPENDIDA`: permitido.
- `SUSPENDIDA → ACTIVA`: exige que no haya otra ACTIVA en la agencia (409 `SUSCRIPCION_ACTIVA_EXISTENTE`) y
  `fechaFin >= hoy` (409 `SUSCRIPCION_EXPIRADA`; en ese caso se renueva con el POST).
- Cualquier otra combinación (incluido el mismo estado o partir de `VENCIDA`): 409 `TRANSICION_INVALIDA`.

**Mi agencia** (`GET /api/v1/mi-agencia`, RF-08): rol **ADMIN_AGENCIA**; pasa por `tenant` (GET, así que
`subscription` no bloquea). 200 `{ data: { agencia: { id, nombre, ruc, email, telefono, activa },
suscripcion: Suscripcion | null, consumo: Consumo, soloLectura: boolean } }`, con
`Consumo = { usuarios: { usados, limite }, reservasMes: { usados, limite }, paquetes: { usados, limite } }`
(`limite` = `null` si es ilimitado o si no hay suscripción vigente).

**Panel de plataforma** (`GET /api/v1/panel/plataforma`): rol **SUPER_ADMIN**. 200 `{ data: {
agencias: { total, activas, inactivas }, suscripciones: { vigentes, activasVencidasPorFecha, suspendidas, vencidas },
planes: [{ id, nombre, precioMensual, agenciasVigentes }], usuariosActivos: number (sin contar SUPER_ADMIN),
ingresoMensualEstimado: string (suma de `precioMensual` de las suscripciones vigentes, 2 decimales) } }`.

---

## 3. Matriz de autorización

Leyenda: A = ADMIN_AGENCIA, G = AGENTE, S = SUPER_ADMIN, P = público. "T+S" indica que la ruta pasa por
`tenant` y `subscription`. El `authorize(...)` va en el `*.routes.js` indicado, **como primer middleware de la
ruta** (antes de `validate`).

| Endpoint | Roles | T+S | Dónde | Observación |
|---|---|---|---|---|
| `POST /auth/login`, `POST /auth/register-agencia` | P | No | `auth/auth.routes.js` | Sin `authenticate`; con `limitadorAuth` |
| `GET /auth/me`, `PATCH /auth/password` | A, G, S | No | `auth/auth.routes.js` | `authenticate` dentro del router de auth, sin `authorize` |
| `GET/POST /planes`, `GET/PUT/DELETE /planes/:id` | S | No | `plataforma/planes.routes.js` | `router.use(authorize('SUPER_ADMIN'))` es válido aquí porque el router está montado en `/planes` |
| `GET/POST /agencias`, `GET/PUT /agencias/:id` | S | No | `plataforma/agencias.routes.js` | Montado en `/agencias` |
| `POST /agencias/:id/suscripciones`, `PATCH /suscripciones/:id` | S | No | `plataforma/suscripciones.routes.js` | Montado en `/` con rutas completas: `authorize` **por ruta**, nunca `router.use` |
| `GET /panel/plataforma` | S | No | `panel/plataforma.routes.js` | Montado en `/panel` antes que el de la agencia; `authorize` por ruta |
| `GET /mi-agencia` | A | Sí | `plataforma/miAgencia.routes.js` | |
| `GET/POST /usuarios`, `GET/PUT /usuarios/:id` | A | Sí | `usuarios/usuarios.routes.js` | Montado en `/usuarios`; vale `router.use(authorize('ADMIN_AGENCIA'))` |
| `GET /clientes`, `POST /clientes`, `GET /clientes/:id`, `PUT /clientes/:id` | A, G | Sí | `clientes/clientes.routes.js` | |
| `DELETE /clientes/:id` | A | Sí | ídem | |
| `GET /paquetes`, `GET /paquetes/:id` | A, G | Sí | `catalogo/paquetes.routes.js` | Router montado en `/`: `authorize` por ruta |
| `POST /paquetes`, `PUT /paquetes/:id`, `DELETE /paquetes/:id` | A | Sí | ídem | RN-05 en el servicio |
| `GET /paquetes/:id/salidas`, `GET /salidas`, `GET /salidas/:id` | A, G | Sí | `catalogo/salidas.routes.js` | Por ruta |
| `POST /paquetes/:id/salidas`, `PUT /salidas/:id`, `DELETE /salidas/:id` | A | Sí | ídem | |
| `GET/POST /reservas`, `GET/PUT/DELETE /reservas/:id`, `PATCH /reservas/:id/estado` | A, G | Sí | `reservas/reservas.routes.js` | Por ruta. RN-18 sigue en el servicio (el AGENTE solo ve las suyas → 404; completar → 403 después del 404) |
| `GET/POST /reservas/:id/pagos` | A, G | Sí | `reservas/pagos.routes.js` | Por ruta |
| `GET /panel/resumen` | A, G | Sí | `panel/panel.routes.js` | Por ruta; el alcance del AGENTE ya está en el servicio |
| `GET /health`, `GET /api/v1/health`, `GET /api-docs`, `GET /api-docs.json` | P | No | `app.js` | Antes de `/api/v1` |

Regla dura: en los routers montados en `/` (paquetes, salidas, reservas, pagos, suscripciones) está
**prohibido** `router.use(...)` con middlewares, porque se ejecutaría en todas las peticiones que atraviesan el
router, incluidas las de otros módulos y las rutas inexistentes.

La matriz se codifica una sola vez en `tests/helpers/matriz.js` y la usan la prueba unitaria y la de integración
(sección 7):

```js
// [{ metodo: 'get'|'post'|'put'|'patch'|'delete', ruta: '/clientes/:id', roles: ['ADMIN_AGENCIA', 'AGENTE'], agencia: true }]
```

---

## 4. Middlewares y cadena de seguridad

### 4.1 Orden y montaje

`src/app.js`:

```
app.disable('x-powered-by')
GET /health, GET /api/v1/health                      (públicos, sin cambios)
app.use('/api-docs', helmet({ contentSecurityPolicy: false }), swaggerUi.serve, swaggerUi.setup(spec))
app.get('/api-docs.json', (req, res) => res.json(spec))
app.use(helmet())                                     (después de docs: la CSP por defecto rompe Swagger UI)
app.use(cors({ origin: env.CORS_ORIGIN }))
app.use(express.json({ limit: '100kb' }))
app.use('/api/v1', routes)
app.use(notFound); app.use(errorHandler)
```

El orden exacto de `helmet`, `cors` y `express.json` respecto a `/health` puede mantenerse como en la Fase 2,
siempre que `/api-docs` quede **antes** de `app.use(helmet())`.

`src/routes.js`:

```js
router.use('/auth', require('./modules/auth/auth.routes'));       // login y registro públicos; me y password con authenticate interno
router.use(authenticate);                                         // todo lo que sigue exige JWT
// Plataforma (SUPER_ADMIN): sin tenant ni subscription
router.use('/planes', require('./modules/plataforma/planes.routes'));
router.use('/agencias', require('./modules/plataforma/agencias.routes'));
router.use('/', require('./modules/plataforma/suscripciones.routes'));   // /agencias/:id/suscripciones, /suscripciones/:id
router.use('/panel', require('./modules/panel/plataforma.routes'));      // /panel/plataforma
// Zona de agencia: tenant + subscription SOLO en estos prefijos
const RUTAS_AGENCIA = ['/clientes', '/paquetes', '/salidas', '/reservas', '/usuarios', '/mi-agencia', '/panel/resumen'];
router.use(RUTAS_AGENCIA, tenant, subscription);
router.use('/usuarios', require('./modules/usuarios/usuarios.routes'));
router.use('/mi-agencia', require('./modules/plataforma/miAgencia.routes'));
router.use('/clientes', require('./modules/clientes/clientes.routes'));
router.use('/', require('./modules/catalogo/paquetes.routes'));
router.use('/', require('./modules/catalogo/salidas.routes'));
router.use('/', require('./modules/reservas/reservas.routes'));
router.use('/', require('./modules/reservas/pagos.routes'));
router.use('/panel', require('./modules/panel/panel.routes'));
```

Ojo: `router.use('/agencias', ...)` se monta antes que suscripciones; `POST /agencias/:id/suscripciones` no
coincide con ninguna ruta del router de agencias y continúa al siguiente. Como en `agencias.routes.js` se usa
`router.use(authorize('SUPER_ADMIN'))`, ese middleware también se ejecuta para `/agencias/:id/suscripciones`
(mismo prefijo), lo cual es inocuo porque esa ruta también es solo de SUPER_ADMIN. Hay que mantenerlo así o
usar `authorize` por ruta.

Efectos esperados: ruta inexistente bajo `/api/v1` sin token → 401; con token → 404 `NOT_FOUND`, para cualquier
rol. Ruta fuera de `/api/v1` → 404.

Orden efectivo en una ruta de agencia: `authenticate → tenant → subscription → authorize → validate →
controlador`. El Hito 1 lista `authorize` en segundo lugar; aquí va después de `tenant`/`subscription` porque
estos se montan por prefijo. La única diferencia observable es cuál 403 se devuelve cuando fallan dos cosas a
la vez (ver Discrepancias).

### 4.2 `authenticate` (`src/middlewares/authenticate.js`)

```js
async function authenticate(req, res, next)   // exporta la función
```

1. Lee `Authorization`. Debe coincidir con `/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/`. Si
   falta o no coincide → `UnauthorizedError('Falta el token de acceso o tiene formato inválido')`. Nunca acepta el
   token por query ni por cookie.
2. `verificarToken(token)` (de `auth/tokens.js`) → `{ usuarioId, rol, agenciaId, tv }` o un 401 (vencido:
   "El token ha expirado"; cualquier otro fallo: "Token inválido").
3. `prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id, rol, agenciaId, activo, tokenVersion,
   agencia: { select: { id, activa } } } })` con el **cliente base**.
4. 401 "Sesión no válida; inicie sesión nuevamente" si: no existe, `!activo`, `tokenVersion !== tv`,
   `rol !== token.rol` o `agenciaId !== token.agenciaId`.
5. `req.auth = { usuarioId, rol, agenciaId /* null para SUPER_ADMIN */, agenciaActiva: boolean | null }`.
   **No** asigna `req.context`.

### 4.3 `authorize` (`src/middlewares/authorize.js`)

```js
const authorize = (...roles) => (req, res, next) => ...
```

Al construirse lanza `Error` si `roles` está vacío o contiene un rol desconocido (falla al arrancar, no en tiempo
de petición). En la petición: si no hay `req.auth` → `next(new Error('authorize sin authenticate'))` (500, error
de programación); si `!roles.includes(req.auth.rol)` → 403 `FORBIDDEN` "No tiene permisos para esta acción".
Roles en `src/utils/roles.js`: `ROLES = Object.freeze({ SUPER_ADMIN: 'SUPER_ADMIN', ADMIN_AGENCIA: 'ADMIN_AGENCIA', AGENTE: 'AGENTE' })`.

### 4.4 `tenant` (`src/middlewares/tenant.js`)

Síncrono. Requiere `req.auth`. Si `req.auth.agenciaId === null` (SUPER_ADMIN) → 403 `FORBIDDEN` "El
SUPER_ADMIN no opera sobre datos de agencias" (RN-01, el mismo comportamiento que tenía `devContext`). Si no,
`req.context = { agenciaId, usuarioId, rol }` (las mismas tres claves que usan los servicios desde la Fase 2).
La agencia **siempre** sale del token validado contra la BD, nunca del body, la URL ni las cabeceras.
No rechaza las agencias inactivas en las lecturas (RN-04, D8).

### 4.5 `subscription` (`src/middlewares/subscription.js`)

```js
async function subscription(req, res, next)
```

- `GET`, `HEAD` y `OPTIONS` → `next()` sin consultar la BD.
- Escrituras: si `req.auth.agenciaActiva === false` → 403 `AGENCIA_INACTIVA` "La agencia está desactivada; solo se
  permiten consultas". Si `await suscripcionVigente(prisma, agenciaId)` es `null` → 403
  `SUSCRIPCION_NO_VIGENTE` "La suscripción de la agencia no está vigente; solo se permiten consultas".
- Nunca se aplica al SUPER_ADMIN (no llega: `tenant` lo detiene antes, y las rutas de plataforma no la montan).

Vigencia en `src/utils/vigencia.js` (puro, sin BD):

```js
whereVigente(hoy = hoyISO()) // → { estado: 'ACTIVA', fechaInicio: { lte: aFechaDB(hoy) }, fechaFin: { gte: aFechaDB(hoy) } }
esVigente(suscripcion, hoy = hoyISO()) // → boolean; compara aISOFecha(fechaInicio) <= hoy <= aISOFecha(fechaFin) y estado ACTIVA
```

### 4.6 RN-05 (`src/modules/plataforma/limites.js`)

```js
const RECURSOS = { usuarios: 'maxUsuarios', reservasMes: 'maxReservasMes', paquetes: 'maxPaquetes' };
async function bloquearAgencia(tx, agenciaId)               // SELECT id FROM agencias WHERE id = ${agenciaId} FOR UPDATE (Prisma.sql)
async function suscripcionVigente(db, agenciaId)            // db.suscripcion.findFirst({ where: { agenciaId, ...whereVigente() }, include: { plan: true } }) o null
async function contarUso(db, agenciaId, recurso)            // usuarios: usuario.count({ agenciaId, activo: true });
                                                            // reservasMes: reserva.count({ agenciaId, createdAt: { gte: desde, lt: hasta } }) con rangoMesActual();
                                                            // paquetes: paquete.count({ agenciaId, activo: true })
async function verificarLimite(tx, agenciaId, recurso)      // precondición: bloquearAgencia(tx, agenciaId) en la misma tx.
                                                            // Sin suscripción vigente → ForbiddenError('...', 'SUSCRIPCION_NO_VIGENTE') (defensivo).
                                                            // limite = plan[RECURSOS[recurso]]; null → return.
                                                            // usados = contarUso(...); usados >= limite → ConflictError('LIMITE_PLAN',
                                                            //   `Se alcanzó el límite de ${etiqueta} del plan ${plan.nombre}`, { recurso, limite, usados })
async function consumo(db, agenciaId)                       // → Consumo (2.6), usado por mi-agencia y agencias/:id
```

`db` puede ser el cliente base, un cliente `forTenant` o un `tx`: `Suscripcion` y `Plan` no son modelos tenant y
las cuentas llevan `agenciaId` explícito (en los modelos tenant la extensión añade el mismo filtro; es redundante
e inocuo).

**Dónde se llama** (siempre dentro de la transacción que escribe):

| Servicio | Momento exacto |
|---|---|
| `reservas.service.crear` | **Después** de `bloquearSalida` y de validar `CUPO_INSUFICIENTE`, e inmediatamente **antes** de `generarCodigo`: `await bloquearAgencia(tx, agenciaId); await verificarLimite(tx, agenciaId, 'reservasMes');`. `generarCodigo` vuelve a bloquear la misma fila (inocuo dentro de la misma tx). Se borra el comentario `// FASE 3: RN-05 maxReservasMes` |
| `paquetes.service.crear` | Pasa a `forTenant(...).$transaction(async (tx) => ...)`. Si `datos.activo !== false`: `bloquearAgencia` + `verificarLimite('paquetes')`; luego `tx.paquete.create` |
| `paquetes.service.actualizar` | Si `datos.activo === true`: en una transacción `bloquearAgencia` → leer el paquete (404 primero) → si estaba inactivo, `verificarLimite('paquetes')` → update. En otro caso, sin cambios |
| `usuarios.service.crear` | `bloquearAgencia` → `verificarLimite('usuarios')` → comprobar el email → create |
| `usuarios.service.actualizar` | Con `activo: true` sobre un usuario inactivo: `verificarLimite('usuarios')` (la agencia ya está bloqueada) |

**Orden de bloqueos (no cambiarlo).** En `reservas.crear` el orden actual es salida → agencia, y debe mantenerse.
Bloquear la agencia al **inicio** de `crear` provocaría interbloqueos con `reservas.actualizar` (que bloquea
reserva → salida y luego inserta pasajeros, cuya clave foránea toma un bloqueo compartido sobre la fila de la
agencia). Las transacciones nuevas (usuarios, paquetes, suscripciones) bloquean la agencia **primero** y no
bloquean salidas después. El caso raro que queda (un pago que toma un bloqueo compartido sobre el usuario y
luego sobre la agencia, mientras un admin edita ese usuario) lo resuelve MySQL abortando una de las dos;
`P2034` → 409 `CONFLICTO_CONCURRENCIA` (D15).

### 4.7 Sustitución de `devContext`

- Borrar `src/middlewares/devContext.js` y su `require`/`app.use` en `app.js`.
- Los servicios, los controladores y `req.context` no cambian. Única excepción en los controladores: ninguna.
- Los controladores de plataforma y de auth leen `req.auth` (no tienen `req.context`). Si una ruta de agencia se
  monta por error sin `tenant`, `req.context` es `undefined` y el servicio falla con 500 en lugar de filtrar
  datos (se prefiere el fallo cerrado).
- `grep -rn "X-Agencia-Id\|X-Usuario-Id\|X-Rol\|devContext\|DEV_CONTEXT" src tests prisma README.md ../README.md`
  debe devolver vacío al terminar (salvo la prueba que verifica que esas cabeceras se ignoran).

### 4.8 Cambios en `utils/errores.js` y `errorHandler.js`

- `UnauthorizedError(message = 'No autenticado', code = 'UNAUTHENTICATED')`.
- `ForbiddenError(message = 'No tiene permisos para esta acción', code = 'FORBIDDEN')`.
- Nueva `TooManyRequestsError(message)` → 429 `DEMASIADAS_SOLICITUDES`.
- Las firmas actuales siguen funcionando (los parámetros nuevos son opcionales).
- `errorHandler`: `P2002` mapea según `err.meta?.target` (string o array, en MySQL suele ser el nombre del
  índice, p. ej. `usuarios_email_key`): contiene `email` → `EMAIL_DUPLICADO`; `ruc` → `RUC_DUPLICADO`;
  `planes_nombre` → `PLAN_DUPLICADO`; cualquier otro → `DUPLICADO` (las pruebas de clientes esperan
  `DUPLICADO`). `P2034` → 409 `CONFLICTO_CONCURRENCIA`. Nunca registra `req.body` (contiene contraseñas).

Catálogo de códigos nuevos: `CREDENCIALES_INVALIDAS` 401, `USUARIO_INACTIVO` 403, `AGENCIA_INACTIVA` 403,
`SUSCRIPCION_NO_VIGENTE` 403, `DEMASIADAS_SOLICITUDES` 429, `EMAIL_DUPLICADO` 409, `RUC_DUPLICADO` 409,
`PLAN_DUPLICADO` 409, `PLAN_EN_USO` 409, `PLAN_INACTIVO` 409, `PLAN_NO_DISPONIBLE` 409, `LIMITE_PLAN` 409,
`ULTIMO_ADMIN` 409, `AUTOGESTION_NO_PERMITIDA` 409, `SUSCRIPCION_ACTIVA_EXISTENTE` 409,
`SUSCRIPCION_EXPIRADA` 409, `TRANSICION_INVALIDA` 409 (ya existía; se reutiliza para suscripciones),
`CONFLICTO_CONCURRENCIA` 409.

### 4.9 Tokens y contraseñas (`src/modules/auth/tokens.js`, `src/modules/auth/passwords.js`)

```js
// tokens.js
const ALGORITMO = 'HS256'; const EMISOR = 'viajagest-api'; const AUDIENCIA = 'viajagest';
function firmarToken({ id, rol, agenciaId, tokenVersion }) // → { token, expiraEn: ISO }; jwt.sign({ rol, agenciaId: agenciaId ?? null, tv: tokenVersion },
                                                           //   env.JWT_SECRET, { algorithm, expiresIn: env.JWT_EXPIRES_IN, issuer, audience, subject: String(id) })
function verificarToken(token) // → { usuarioId, rol, agenciaId, tv }; jwt.verify(..., { algorithms: ['HS256'], issuer, audience });
                               // valida además: sub /^\d{1,10}$/ y ≤ INT4_MAX, rol ∈ ROLES, agenciaId entero > 0 o null (null solo si rol SUPER_ADMIN),
                               // tv entero ≥ 0. TokenExpiredError → UnauthorizedError('El token ha expirado'); cualquier otro → UnauthorizedError('Token inválido')
// passwords.js
async function hashPassword(plano)               // bcrypt.hash(plano, env.BCRYPT_ROUNDS)
async function compararPassword(plano, hash)     // si hash es null/undefined compara con HASH_FICTICIO y devuelve false
const HASH_FICTICIO                              // bcrypt.hashSync('<cadena fija>', env.BCRYPT_ROUNDS) calculado al cargar el módulo
const passwordSchema                             // ver 2.3
```

`firmarToken` exige `tokenVersion` entero (lanza `Error` si falta: es un error de programación). `firmarToken` sí
puede devolver solo el string si así se prefiere, pero entonces `expiraEn` se calcula con `jwt.decode`; el
contrato de salida de los servicios (`Sesion`) es el que manda.

Límite de intentos en `src/middlewares/rateLimit.js`:

```js
function crearLimitadorAuth({ max = env.AUTH_RATE_LIMIT_MAX, ventanaMin = env.AUTH_RATE_LIMIT_WINDOW_MIN } = {})
// express-rate-limit con windowMs, limit: max, standardHeaders: 'draft-7', legacyHeaders: false,
// handler: (req, res, next) => next(new TooManyRequestsError('Demasiados intentos; intente más tarde'))
```

Se crea una instancia por ruta (login y registro tienen contadores separados).

---

## 5. Configuración, seed y migración

### 5.1 `src/config/env.js`

Agregar (y validar al cargar; si falla, `throw new Error` con un mensaje claro que **no** incluya el valor):

| Variable | Regla | Por defecto |
|---|---|---|
| `JWT_SECRET` | Obligatoria, al menos 32 caracteres, distinta de cualquier texto de ejemplo de `.env.example` | — |
| `JWT_EXPIRES_IN` | `/^\d+[smhd]$/` (con unidad obligatoria: un string sin unidad lo trata `jsonwebtoken` como milisegundos) | `8h` |
| `BCRYPT_ROUNDS` | Entero entre 4 y 15; en `production`, al menos 10 | `10` |
| `AUTH_RATE_LIMIT_MAX` | Entero ≥ 1 | `10` |
| `AUTH_RATE_LIMIT_WINDOW_MIN` | Entero ≥ 1 | `15` |
| `PLAN_REGISTRO` | Texto no vacío | `Básico` |
| `DIAS_SUSCRIPCION_INICIAL` | Entero entre 1 y 366 | `30` |

Eliminar `DEV_CONTEXT_ENABLED`. Mantener `SEED_PASSWORD` (solo la usa el seed).

### 5.2 `.env.example`

Quitar `DEV_CONTEXT_ENABLED` y el comentario de la Fase 2. Añadir:

```
# Obligatoria. Genera una con: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=
JWT_EXPIRES_IN=8h
BCRYPT_ROUNDS=10
AUTH_RATE_LIMIT_MAX=10
AUTH_RATE_LIMIT_WINDOW_MIN=15
PLAN_REGISTRO=Básico
DIAS_SUSCRIPCION_INICIAL=30
```

`JWT_SECRET` vacío a propósito: copiar la plantilla sin rellenarla hace fallar el arranque. En `.env.test` el
README indica `BCRYPT_ROUNDS=4` y `AUTH_RATE_LIMIT_MAX=1000`.

### 5.3 Seed (`prisma/seed.js`)

- Hash con `bcrypt.hash(env.SEED_PASSWORD, env.BCRYPT_ROUNDS)`; antes, validar `SEED_PASSWORD` con
  `passwordSchema` (si no cumple, abortar con un mensaje que **no** imprima el valor).
- Mantener los ids actuales (planes 1-3, usuarios 1-5, agencias 1-2). Añadir **al final** una tercera agencia,
  "Selva Expediciones" (RUC `20555555555`), con una suscripción `ACTIVA` del plan Básico cuyo `fechaFin` es ayer
  (vencida por fecha, para demostrar RN-04) y su admin `admin@selvaexpediciones.pe` (usuario id 6), más un
  cliente. Actualizar la autocomprobación: 6 usuarios, 3 ACTIVA (una por agencia) y los conteos de clientes y
  paquetes por agencia.
- Sustituir la impresión de "Headers de ejemplo" por una tabla `id/email/rol/agenciaId` y un ejemplo de login
  con `"password": "<SEED_PASSWORD>"` literal. Nunca imprimir la contraseña, los hashes ni `JWT_SECRET`.

### 5.4 Esquema y migración

`prisma/schema.prisma`, modelo `Usuario`: añadir `tokenVersion Int @default(0)`. **No** se escribe la migración a
mano en este espacio de trabajo (no hay motor de Prisma y la carpeta `prisma/migrations` del usuario no está
aquí). El usuario ejecuta en su PC `npx prisma migrate dev --name auth_token_version`; el README lo indica en
"Actualizar desde la Fase 2".

### 5.5 `package.json`

- `dependencies`: `jsonwebtoken ^9.0.2`, `helmet ^8.0.0`, `express-rate-limit ^7.4.0`, `swagger-ui-express ^5.0.1`.
- `devDependencies`: `@apidevtools/swagger-parser ^10.1.0`, `decimal.js ^10.4.3`.
- Scripts nuevos: `"test:unit": "jest tests/unit"`, `"test:integration": "jest tests/integration --runInBand"`.
- En este espacio de trabajo: `npm install --ignore-scripts --no-package-lock` (Prisma no puede descargar
  motores). No se versiona `node_modules` ni un `package-lock.json` generado aquí.

---

## 6. OpenAPI / Swagger

Archivos (CommonJS, objetos planos):

```
src/docs/openapi.js         // ensambla { openapi: '3.0.3', info, servers: [{ url: '/api/v1' }], tags, components, paths, security: [{ bearerAuth: [] }] }
src/docs/componentes.js     // components y helpers
src/docs/paths/sistema.js   // /health se documenta con servers: [{ url: '/' }] a nivel de operación y security: []
src/docs/paths/auth.js  usuarios.js  plataforma.js  clientes.js  catalogo.js  reservas.js  pagos.js  panel.js
```

Cada `paths/*.js` exporta un objeto `{ '/ruta/{id}': { get: {...}, put: {...} } }` con rutas en formato OpenAPI
(`{id}`, no `:id`). `openapi.js` los combina con `Object.assign` y falla (lanza error) si dos archivos definen la
misma ruta.

Contrato de `componentes.js` (lo usan ambas tareas de documentación, así que se fija aquí):

```js
module.exports = {
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    parameters: { Id, Page, Limit },                    // Id: in path, name 'id', integer ≥ 1
    schemas: { Error, ErrorDetalle, Meta, Decimal /* string pattern ^\d+\.\d{2}$ */, Fecha /* string format date */,
               Sesion, UsuarioPublico, Plan, Agencia, Suscripcion, Consumo, Cliente, Paquete, Salida, Reserva,
               ReservaDetalle, Pasajero, Pago, ResumenPagos, PanelResumen, PanelPlataforma },
    responses: { E400, E401, E403, E404, E409, E422, E429 },   // cada uno con $ref a Error y un ejemplo con su code
  },
  ref: (nombre) => ({ $ref: `#/components/schemas/${nombre}` }),
  dataDe: (schema) => ({ type: 'object', properties: { data: schema }, required: ['data'] }),
  listaDe: (schema) => ({ type: 'object', properties: { data: { type: 'array', items: schema }, meta: ref('Meta') } }),
  errores: (...codigos) => Object.fromEntries(codigos.map((c) => [String(c), { $ref: `#/components/responses/E${c}` }])),
  publico: { security: [] },
};
```

Reglas para todas las operaciones: `tags` por módulo, `summary` en español, `description` con roles permitidos y
reglas de negocio (RN-xx), `requestBody` con el esquema y `additionalProperties: false` cuando el Zod es
`.strict()`, respuestas de éxito con ejemplo, y como mínimo `errores(401, 403)` en las protegidas, `422` si hay
body o query, `400` si hay `{id}`, `404` si hay `{id}`, `409` donde haya reglas de conflicto (con los códigos en la
descripción). Las públicas llevan `security: []`.

Validación sin servidor (`tests/unit/openapi.test.js`): `SwaggerParser.validate(structuredClone(spec))`; el
conjunto `método + ruta` del spec es **exactamente** el de `tests/helpers/matriz.js` más los públicos (login,
register-agencia, health); toda operación no pública tiene 401 y 403; toda operación con `{id}` tiene 400 y 404.

---

## 7. Pruebas

### 7.1 Qué se ejecuta dónde

| Dónde | Qué |
|---|---|
| Aquí (sin MySQL ni motor de Prisma) | `node --check` de cada archivo; `npm install --ignore-scripts --no-package-lock`; `npx jest tests/unit` con `@prisma/client` simulado; validación de OpenAPI y de la colección Postman; los `grep` de la sección 10 |
| PC del usuario (Windows, MySQL) | `npx prisma migrate dev --name auth_token_version`; `npm run db:seed` dos veces; `npm test`; `npm run test:cov` (umbral de 70 %); ejecución de la colección Postman; revisión visual de `/api-docs` |

### 7.2 Infraestructura

- `tests/setup/jest.setup.js`: después de cargar `.env.test`, fija **solo si faltan** `NODE_ENV=test`,
  `DATABASE_URL=mysql://u:p@localhost:3306/viajagest_test`, `JWT_SECRET='test-secret-'` rellenado hasta 64
  caracteres, `BCRYPT_ROUNDS=4` y `AUTH_RATE_LIMIT_MAX=1000`. Así las pruebas unitarias cargan `env.js` sin `.env.test`.
- `tests/unit/mocks/prismaClient.js`: sustituto de `@prisma/client` para las unitarias. **No** usar una carpeta
  `__mocks__` junto a `node_modules`: Jest la aplicaría automáticamente también a las pruebas de integración.
  Cada prueba unitaria que la necesite declara `jest.mock('@prisma/client', () => require('../mocks/prismaClient'))`
  (ajustando la ruta relativa). Contenido mínimo: `Prisma = { Decimal: require('decimal.js'),
  PrismaClientKnownRequestError (clase con code y meta), sql: (strings, ...values) => ({ strings, values }),
  empty: { strings: [''], values: [] } }`, y `PrismaClient` cuya instancia expone `jest.fn()` en `usuario.findUnique`,
  `usuario.findFirst`, `usuario.count`, `suscripcion.findFirst`, `$queryRaw`, `$queryRawUnsafe`, `$executeRawUnsafe`,
  `$transaction: (fn) => fn(this)` y `$extends: () => this`.
- `tests/helpers/http.js`: `headersDe(u)` devuelve `{ Authorization: 'Bearer ' + firmarToken({ id: u.usuarioId ?? u.id,
  rol: u.rol, agenciaId: u.agenciaId ?? null, tokenVersion: u.tokenVersion ?? 0 }).token }` (la misma firma y el
  mismo nombre: los archivos de integración existentes no cambian). Nuevos: `login(email, password)` → respuesta
  de supertest, y `tokenDe(u)`. `limpiarBD` sin cambios.
- `tests/helpers/fixtures.js`: exportar `PASSWORD_PRUEBA = 'Prueba1234!'` y añadir `superAdmin` al escenario
  (`crearEscenario()` → `{ superAdmin, agA, agB }`), además de un plan `Básico` (`maxUsuarios 3`,
  `maxReservasMes 50`, `maxPaquetes 10`) para el registro público. No cambiar ids ni datos que ya usan las pruebas.
- `tests/helpers/matriz.js`: la matriz de la sección 3 (sin las rutas públicas).
- `jest.config.js`: `coverageThreshold: { './src/modules/**/*.service.js': { statements: 70, lines: 70, functions: 70, branches: 60 } }`.
  Solo tiene sentido con `test:cov` en el PC (con las unitarias solas no se alcanza el umbral).

### 7.3 Pruebas unitarias (se ejecutan aquí)

| Archivo | Casos mínimos |
|---|---|
| `tests/unit/env.test.js` | Con `jest.isolateModules`: falta `JWT_SECRET` → lanza; 31 caracteres → lanza; `JWT_EXPIRES_IN='3600'` → lanza; `BCRYPT_ROUNDS=3` o `16` → lanza; los valores por defecto se aplican; el mensaje de error no contiene el valor del secreto |
| `tests/unit/auth/tokens.test.js` | Firma y verificación de ida y vuelta (claims `sub`, `rol`, `agenciaId`, `tv`, `iss`, `aud`); vencido → 401 "expirado"; otra clave → 401; `alg: none` (token construido a mano) → 401; HS512 con la misma clave → 401; `iss` o `aud` distintos → 401; `sub` no numérico, rol desconocido, `agenciaId: null` con rol AGENTE → 401; `firmarToken` sin `tokenVersion` → lanza |
| `tests/unit/auth/passwords.test.js` | Política: 7 caracteres, sin dígito, sin letra, 73 bytes (con caracteres multibyte) → inválido; `'Prueba1234!'` válido; `compararPassword` con hash null → false y llama a `bcrypt.compare` (espía) |
| `tests/unit/middlewares/authenticate.test.js` | Mini app de Express más supertest con `prisma.usuario.findUnique` simulado: sin cabecera, `Basic x`, `Bearer` sin token, token válido con usuario inexistente, inactivo, `tv` distinto, rol distinto, `agenciaId` distinto → 401 `UNAUTHENTICATED`; válido → `req.auth` correcto y sin `req.context`; las cabeceras `X-Agencia-Id`/`X-Usuario-Id`/`X-Rol` se ignoran (sin token → 401) |
| `tests/unit/middlewares/authorize.test.js` | Rol permitido → `next()`; no permitido → 403 `FORBIDDEN`; `authorize()` vacío o con un rol inventado → lanza al construirse |
| `tests/unit/middlewares/tenant.test.js` | SUPER_ADMIN → 403; usuario de agencia → `req.context` con exactamente `{ agenciaId, usuarioId, rol }` |
| `tests/unit/middlewares/subscription.test.js` | GET con agencia inactiva y sin suscripción → `next()` sin consultar la BD; POST con agencia inactiva → 403 `AGENCIA_INACTIVA`; POST sin vigente → 403 `SUSCRIPCION_NO_VIGENTE`; POST con vigente → `next()`; se consulta con `whereVigente()` |
| `tests/unit/vigencia.test.js` | `fechaFin` = hoy → vigente; ayer → no; `fechaInicio` mañana → no; `SUSPENDIDA`/`VENCIDA` → no |
| `tests/unit/plataforma/limites.test.js` | Con un `tx` simulado: límite `null` → no cuenta; `usados < limite` → ok; `usados === limite` → 409 `LIMITE_PLAN` con `details { recurso, limite, usados }`; sin plan vigente → 403; `reservasMes` cuenta con `rangoMesActual()`; `bloquearAgencia` emite `FOR UPDATE` |
| `tests/unit/auth/auth.service.test.js` | Login: email inexistente y contraseña incorrecta → mismo status, `code` y `message`, y en ambos casos se llama a `bcrypt.compare` una vez; inactivo con contraseña correcta → 403; la respuesta no tiene `passwordHash` ni `tokenVersion`; `cambiarPassword` incrementa `tokenVersion` |
| `tests/unit/usuarios/usuarios.service.test.js` | `AUTOGESTION_NO_PERMITIDA` al desactivarse o cambiarse el rol a sí mismo; `ULTIMO_ADMIN`; incremento de `tokenVersion` en password, rol y desactivación; el `select` usado es `USUARIO_PUBLICO` |
| `tests/unit/plataforma/suscripciones.service.test.js` | Renovación con una vigente que vence en 10 días + 30 → `fechaFin = hoy + 40` y la anterior pasa a `VENCIDA`; con una vencida → `hoy + 30`; la tabla de transiciones de `PATCH` completa |
| `tests/unit/rutas.test.js` | `app` real con `@prisma/client` y `config/prisma` simulados: cada fila de `matriz.js` sin token → 401 (no 404); login y register con `{}` → 422; ruta inexistente con token → 404; `/api-docs.json` → 200 con `openapi: '3.0.3'`; `/api-docs/` → 200 HTML; las respuestas incluyen las cabeceras de helmet (`x-content-type-options: nosniff`) |
| `tests/unit/autorizacion.matriz.test.js` | Para cada fila de `matriz.js` y cada rol (A, G, S), con `findUnique` simulado devolviendo un usuario de ese rol y `suscripcion.findFirst` devolviendo una vigente: si el rol no está permitido → 403; si lo está → status distinto de 401 y 403 (lo que haga después el servicio simulado no importa) |
| `tests/unit/rateLimit.test.js` | `crearLimitadorAuth({ max: 2 })` en una mini app: tercera petición → 429 `DEMASIADAS_SOLICITUDES` con el formato estándar |
| `tests/unit/openapi.test.js` | Sección 6 |
| `tests/unit/postman.test.js` | Sección 8: estructura v2.1, todas las peticiones tienen script de test, no hay contraseñas ni tokens literales, cada carpeta del módulo existe, todas las URLs usan `{{baseUrl}}` |

### 7.4 Pruebas de integración (solo en el PC del usuario)

Archivos existentes que **no** se tocan: `aislamiento`, `catalogo`, `clientes`, `concurrencia`, `pagos`, `panel`,
`reservas` (siguen usando `headersDe`, que ahora firma JWT). Hay que reescribir `sistema.test.js` y crear los demás:

| Archivo | Casos mínimos |
|---|---|
| `sistema.test.js` (reescribir el bloque `devContext`) | Sin token → 401; `Bearer basura` → 401; firmado con otra clave → 401; vencido → 401; usuario borrado o inactivo → 401; `tokenVersion` desactualizado → 401; rol cambiado en BD → 401; cabeceras `X-*` sin token → 401; SUPER_ADMIN en `/clientes` y `/reservas` → 403 sin `data`; ruta inexistente sin token → 401 y con token → 404; los demás casos de errores se mantienen |
| `auth.test.js` | Login de los tres roles (200, el token decodificado tiene `sub/rol/agenciaId/tv`, sin `passwordHash`); email en mayúsculas → 200; contraseña incorrecta y email inexistente → 401 con body idéntico; inactivo → 403; agencia inactiva → login 200 y escritura 403; `/auth/me` de cada rol y `soloLectura`; `register-agencia` → 201, crea 1 agencia, 1 suscripción del Básico (`hoy` a `hoy + 30`) y 1 admin, y el token sirve para `POST /clientes`; RUC duplicado → 409 sin filas nuevas; email duplicado → 409 `EMAIL_DUPLICADO` sin agencia huérfana; contraseña débil → 422; campo extra (`rol`, `agenciaId`) → 422; `PATCH /auth/password`: correcto → 200, el token viejo da 401 y el nuevo 200; actual incorrecta → 422; misma contraseña → 422 |
| `usuarios.test.js` | CRUD del admin; AGENTE → 403; SUPER_ADMIN → 403; id de otra agencia → 404; email duplicado de otra agencia → 409; `LIMITE_PLAN` al crear y al reactivar (se fija `maxUsuarios` en el plan del escenario); `AUTOGESTION_NO_PERMITIDA`; usuario desactivado → su token da 401; degradado a AGENTE → su token da 401; ninguna respuesta contiene `passwordHash` (se revisa el JSON serializado); body con `agenciaId` → 422 |
| `plataforma.test.js` | Planes: CRUD por SUPER_ADMIN; ADMIN y AGENTE → 403; `PLAN_DUPLICADO`; `PLAN_EN_USO`. Agencias: listado, detalle con consumo, PUT, `POST /agencias` con plan y días. Suscripciones: renovar conserva los días que quedan; suspender → `POST /clientes` de esa agencia da 403 `SUSCRIPCION_NO_VIGENTE` y `GET /clientes` da 200; reactivar; `SUSCRIPCION_ACTIVA_EXISTENTE`; `SUSCRIPCION_EXPIRADA`; ACTIVA con `fechaFin` ayer → escritura 403 y lectura 200; `activa: false` → escritura 403 `AGENCIA_INACTIVA`. `GET /mi-agencia` (ADMIN 200, AGENTE 403, SUPER_ADMIN 403). `GET /panel/plataforma` (SUPER_ADMIN 200 con cifras esperadas, ADMIN 403) |
| `limites.test.js` | `maxPaquetes`: crear hasta el límite → 409 `LIMITE_PLAN`; un paquete creado con `activo: false` no cuenta; reactivar por encima → 409; `null` → ilimitado. `maxReservasMes`: las canceladas cuentan y las eliminadas no. Concurrencia: con 1 cupo de plan libre, 5 `POST /paquetes` en paralelo → 1 × 201 y 4 × 409; lo mismo con `POST /usuarios` |
| `autorizacion.test.js` | Recorre `matriz.js` con los tokens reales de A, G y S del escenario: los roles no permitidos → 403, los permitidos → distinto de 401/403. Para no ensuciar los datos, las escrituras permitidas usan ids inexistentes (`999999`) y bodies vacíos, así que el resultado esperado es 404 o 422 |

---

## 8. Colección Postman

Archivos: `backend/postman/ViajaGest.postman_collection.json` (esquema
`https://schema.getpostman.com/json/collection/v2.1.0/collection.json`) y
`backend/postman/ViajaGest.local.postman_environment.json`.

- Variables de entorno: `baseUrl = http://localhost:3000/api/v1`, `password` (tipo `secret`, **vacía**; el usuario
  pone su `SEED_PASSWORD`), `emailSuper`, `emailAdmin`, `emailAgente`, `emailAdminCosta`, `emailAdminSelva` (los
  del seed). Variables de colección que se rellenan en tiempo de ejecución: `tokenSuper`, `tokenAdmin`,
  `tokenAgente`, `tokenCosta`, `tokenSelva`, `clienteId`, `paqueteId`, `salidaId`, `reservaId`, `usuarioId`,
  `planId`, `agenciaId`, `suscripcionId`.
- Autenticación a nivel de colección: `bearer` con `{{tokenAdmin}}`; cada petición que use otro rol sobrescribe
  `auth`. Las públicas usan `auth: { type: 'noauth' }`.
- Carpetas (el orden importa para el Collection Runner, sobre una BD recién sembrada):
  `00 Auth` (login de los 5 usuarios: test `status 200` y `pm.collectionVariables.set('tokenX', json.data.token)`;
  `GET /auth/me`; login fallido → 401), `01 Plataforma` (planes, agencias, renovar, suspender y reactivar sobre
  la agencia creada por la propia colección, no sobre las del seed), `02 Usuarios`, `03 Clientes`, `04 Catálogo`,
  `05 Reservas`, `06 Pagos`, `07 Panel`, `08 Seguridad` (sin token → 401; AGENTE `DELETE /clientes/:id` → 403;
  SUPER_ADMIN `GET /clientes` → 403; Costa lee un cliente de Andes → 404; Selva `POST /clientes` → 403
  `SUSCRIPCION_NO_VIGENTE` y `GET /clientes` → 200; body con `agenciaId` → 422), `09 Registro público`
  (`register-agencia` con RUC y email generados en el pre-request con `Date.now()`).
- Cada petición tiene al menos `pm.test('status <n>', () => pm.response.to.have.status(<n>))` y, en los errores,
  comprueba `json.error.code`.
- Ningún token, hash ni contraseña literal en los JSON.
- Instrucciones en el README: importar ambos archivos, rellenar `password` en el entorno, ejecutar `db:seed` y
  luego el Runner en orden. Opcional: `npx newman run postman/ViajaGest.postman_collection.json -e
  postman/ViajaGest.local.postman_environment.json --env-var password=...`.

---

## 9. Tareas para los agentes

Reglas comunes: cada tarea solo escribe en los archivos que posee; para leer los demás, se basa en los contratos
de este plan. Al terminar ejecuta `node --check` en cada archivo tocado y, si su tarea tiene pruebas unitarias,
`npx jest tests/unit` (después de `npm install --ignore-scripts --no-package-lock` en `backend/`). El informe final
lista archivos, desviaciones del plan y lo que no pudo verificarse. Comentarios y mensajes en español, estilo de la
Fase 2 (comentario de cabecera por archivo con las RN que cubre).

### Tanda 0 (secuencial)

**T0 · Núcleo de seguridad (Sonnet).** Posee: `package.json`, `.env.example`, `src/config/env.js`,
`src/config/prisma.js` (solo añadir `'Usuario'` a `MODELOS_TENANT` y actualizar el comentario sobre quién usa el
cliente base), `prisma/schema.prisma` (`tokenVersion`), `src/app.js`, `src/routes.js`, `src/utils/errores.js`,
`src/utils/roles.js`, `src/utils/usuarioPublico.js`, `src/utils/vigencia.js`, `src/utils/zodComun.js` (añade
`emailSchema`, `rucSchema`, `telefonoSchema`), `src/middlewares/{authenticate,authorize,tenant,subscription,rateLimit,errorHandler}.js`,
borrar `src/middlewares/devContext.js`, `src/modules/auth/{tokens,passwords}.js`, `src/modules/plataforma/limites.js`,
`src/docs/openapi.js` (solo el ensamblador; tolera que falten archivos de `paths/` hasta T5: los carga con
`require` dentro de `try/catch` solo si existen, y T5a elimina ese mecanismo), `tests/setup/jest.setup.js`,
`tests/unit/mocks/prismaClient.js`, `tests/helpers/{http,fixtures,matriz}.js`.
Crea stubs `module.exports = require('express').Router(); // STUB T0, lo reemplaza Tn` para:
`auth/auth.routes.js` (T1), `usuarios/usuarios.routes.js` (T3), `plataforma/{planes,agencias,suscripciones,miAgencia}.routes.js`
y `panel/plataforma.routes.js` (T2). Después de T0, esos archivos pasan a ser de su tarea.
Aceptación: `node -e "require('./src/app')"` no puede ejecutarse aquí (Prisma), así que se verifica con un script
o una prueba ad hoc **no versionada** (`tests/unit/` es de T8) que cargue `app` con los mocks y compruebe: `/api/v1/clientes` sin token → 401, con token de
AGENTE simulado → no 401/403, con token de SUPER_ADMIN → 403; `env.js` falla sin `JWT_SECRET`. `grep` de la
sección 4.7 limpio en `src/` (las pruebas de integración se limpian en T9).

**T0b · `authorize` en las rutas existentes (Haiku, tras T0; en paralelo con la tanda 1).** Posee:
`src/modules/clientes/clientes.routes.js`, `src/modules/catalogo/{paquetes,salidas}.routes.js`,
`src/modules/reservas/{reservas,pagos}.routes.js`, `src/modules/panel/panel.routes.js`,
`src/modules/catalogo/salidas.service.js` (solo borrar los comentarios `// FASE 3: authorize(...)`).
Aplica exactamente la matriz de la sección 3, `authorize` como primer middleware de cada ruta y nunca
`router.use`. Sustituye los comentarios `// FASE 3: ...` y las cabeceras "Sin control de rol en esta fase" por una
descripción del control de rol actual. Aceptación: `grep -rn "FASE 3" src/modules/{clientes,catalogo/salidas*,catalogo/paquetes.routes.js,reservas/*.routes.js,panel}`
vacío; cada ruta de esos archivos tiene `authorize(`; `tests/unit/autorizacion.matriz.test.js` (de T8) pasa.

### Tanda 1 (en paralelo, tras T0)

**T1 · Auth (Sonnet).** Posee: `src/modules/auth/{auth.routes,auth.controller,auth.service,auth.schemas}.js`.
Servicio:

```js
login({ email, password })                       // → { ...Sesion, usuario }
perfil(auth)                                     // → MeDTO (2.4)
cambiarPassword(auth, { passwordActual, passwordNueva }) // → Sesion
registrarAgencia(body)                           // → { ...Sesion, usuario, agencia, suscripcion }; delega en
                                                 //   require('../plataforma/agencias.service').crearConAdmin({ agencia, admin, planNombre: env.PLAN_REGISTRO, dias: env.DIAS_SUSCRIPCION_INICIAL })
```

Rutas: `POST /login` y `POST /register-agencia` con su `crearLimitadorAuth()` + `validate`; `GET /me` y
`PATCH /password` con `authenticate` dentro del router. Usa el cliente base. Aceptación: unitarias
`tests/unit/auth/*` de T8 en verde; 2.4 cumplido al pie de la letra.

**T2 · Plataforma (Sonnet).** Posee: `src/modules/plataforma/{planes,agencias,suscripciones}.{routes,controller,service,schemas}.js`,
`src/modules/plataforma/{miAgencia.routes,miAgencia.controller,miAgencia.service,plataforma.dto}.js`,
`src/modules/panel/{plataforma.routes,plataforma.controller,plataforma.service}.js`. Contrato que consume T1:

```js
// agencias.service.js
async function crearConAdmin({ agencia, admin, planId, planNombre, dias })
// Exactamente uno de planId / planNombre. Hash de la contraseña ANTES de abrir la transacción.
// En una $transaction con el cliente base: plan (planId inexistente → 404; planNombre inexistente o inactivo → 409 PLAN_NO_DISPONIBLE;
// planId inactivo → 409 PLAN_INACTIVO) → RUC duplicado → 409 RUC_DUPLICADO → email duplicado → 409 EMAIL_DUPLICADO →
// create agencia → create suscripción ACTIVA (hoy a hoy + dias) → create usuario ADMIN_AGENCIA.
// → { agencia: Agencia, admin: UsuarioPublico, suscripcion: Suscripcion }
```

Implementa 2.6 completo (algoritmos de renovación y transiciones). `plataforma.dto.js` exporta
`suscripcionDTO(s)` y `agenciaDTO(a, suscripcionActual)`, que usa también `miAgencia`. Aceptación:
`tests/unit/plataforma/*` de T8 en verde; todas las rutas tienen `authorize('SUPER_ADMIN')`, salvo `mi-agencia`
(`authorize('ADMIN_AGENCIA')`).

**T3 · Usuarios (Sonnet).** Posee: `src/modules/usuarios/{usuarios.routes,usuarios.controller,usuarios.service,usuarios.schemas}.js`.

```js
listar(ctx, query)            // → { items, page, limit, total }
obtener(ctx, id)              // → UsuarioPublico | 404
crear(ctx, datos)             // → UsuarioPublico
actualizar(ctx, id, datos)    // → UsuarioPublico
```

`forTenant(ctx.agenciaId)` para todo lo de la agencia. **La unicidad del email se comprueba con el cliente base**
(`prisma.usuario.findUnique({ where: { email } })`), porque con `forTenant` no se verían los emails de otras
agencias; la carrera la cierra la restricción única (`P2002` → `EMAIL_DUPLICADO` en el `errorHandler`). Orden en
`actualizar` (dentro de la transacción): `bloquearAgencia` → leer (404) → autogestión (409) → último admin (409) →
`LIMITE_PLAN` si reactiva → email → update con `select: USUARIO_PUBLICO` y `tokenVersion: { increment: 1 }` cuando
corresponda. Aceptación: `tests/unit/usuarios/*` de T8 en verde.

**T4 · RN-05 en los servicios existentes (Sonnet).** Posee: `src/modules/catalogo/paquetes.service.js` (también
borra sus comentarios `// FASE 3`), `src/modules/reservas/reservas.service.js`. Implementa la tabla de 4.6 sin
cambiar el resto. Aceptación: diff mínimo; el orden salida → agencia se conserva en `reservas.crear`; `paquetes.crear`
y la reactivación van en transacción; ninguna firma pública cambia.

**T5a · OpenAPI, base y módulos nuevos (Sonnet).** Posee: `src/docs/openapi.js` (lo recibe de T0 y le quita el
`try/catch`), `src/docs/componentes.js`, `src/docs/paths/{sistema,auth,usuarios,plataforma}.js` (plataforma incluye
`/mi-agencia` y `/panel/plataforma`; panel.js de T5b solo lleva `/panel/resumen`), `tests/unit/openapi.test.js`.
Aceptación: sección 6; `SwaggerParser.validate` en verde con los archivos de T5b.

**T5b · OpenAPI, módulos existentes (Haiku).** Posee: `src/docs/paths/{clientes,catalogo,reservas,pagos,panel}.js`.
Transcribe los contratos actuales leyendo los `*.schemas.js`, los DTO de los servicios y el `plan-fase-2.md`, con
los helpers de `componentes.js` según el contrato de la sección 6 (si T5a aún no terminó, se usan los nombres
fijados ahí). Aceptación: todos los endpoints de esos módulos de la matriz, con roles en la descripción y los
códigos de error de su tabla (409 con sus `code` de la Fase 2).

### Tanda 2 (en paralelo, tras la tanda 1)

**T6 · Seed, README y .gitignore (Haiku).** Posee: `prisma/seed.js`, `backend/README.md`, `viajagest/README.md`,
`viajagest/.gitignore` (crearlo si no existe: `node_modules/`, `.env`, `.env.*` excepto `!.env.example`,
`coverage/`). Seed según 5.3. README: sección "Actualizar desde la Fase 2" (añadir `JWT_SECRET` a `.env` y
`.env.test`, `npm install`, `npx prisma migrate dev --name auth_token_version`, `npm run db:seed`), variables nuevas,
autenticación (login con curl, `Authorization: Bearer`), tabla de roles y permisos (la sección 3 resumida),
`/api-docs`, Postman, pruebas (`test:unit` y `test:integration`) y la tabla de usuarios del seed con Selva. Quitar
toda mención a las cabeceras `X-*`. Aceptación: el `grep` de 4.7 vacío en READMEs y seed; `node --check prisma/seed.js`.

**T7 · Postman (Haiku).** Posee: `backend/postman/*.json`, `tests/unit/postman.test.js`. Sección 8. Aceptación:
`JSON.parse` correcto; `tests/unit/postman.test.js` en verde; cada endpoint de la matriz aparece al menos una vez.

**T8 · Pruebas unitarias (Sonnet).** Posee: `tests/unit/**` excepto `openapi.test.js`, `postman.test.js` y
`mocks/prismaClient.js` (de T0; puede proponer cambios en su informe), y `jest.config.js`. Sección 7.3. Puede
empezar con la tanda 1 en curso para las piezas de T0, pero entrega tras la tanda 1. Aceptación: `npx jest tests/unit`
en verde aquí; si encuentra un defecto en el código de otra tarea, no lo arregla: lo reporta con el caso que falla.

**T9 · Pruebas de integración (Sonnet).** Posee: `tests/integration/{sistema,auth,usuarios,plataforma,limites,autorizacion}.test.js`.
Sección 7.4. No se pueden ejecutar aquí: `node --check`, revisar que los helpers y fixtures se usen con sus firmas
reales, que no queden ids fijos dependientes del orden de inserción y que cada `describe` limpie la BD con
`limpiarBD()` + `crearEscenario()`. Aceptación: revisión de Opus.

### Tanda 3

**R · Revisión (Opus).** Checklist de la sección 10, `npx jest tests/unit`, lectura del diff completo. Después, el
usuario ejecuta en su PC la lista de 7.1 y devuelve la salida de `npm test` y `npm run test:cov`.

Paralelismo: T0 → {T0b, T1, T2, T3, T4, T5a, T5b} → {T6, T7, T8, T9} → R. T1 depende del contrato de
`crearConAdmin` (T2), no de su implementación. Los propietarios no se solapan.

---

## 10. Checklist de revisión (Opus)

JWT y sesión
- [ ] `jwt.verify` con `algorithms: ['HS256']`, `issuer` y `audience` fijos; ninguna ruta usa `jwt.decode` para autorizar.
- [ ] El token solo se lee de `Authorization: Bearer`; ni query ni cookie ni cabeceras `X-*`.
- [ ] `JWT_SECRET` obligatorio, de al menos 32 caracteres; no está en el repositorio ni en los logs, el seed, el README ni Postman.
- [ ] `JWT_EXPIRES_IN` con unidad; el token vence y el vencido da 401.
- [ ] `authenticate` consulta la BD: usuario inexistente, inactivo, `tv` viejo, rol o agencia cambiados → 401.
- [ ] `tokenVersion` se incrementa al cambiar contraseña, rol y al desactivar; `cambiarPassword` devuelve un token nuevo.

Contraseñas y login
- [ ] bcryptjs con `BCRYPT_ROUNDS` (≥ 10 en producción); nunca se guarda ni se devuelve la contraseña en claro.
- [ ] `passwordHash` y `tokenVersion` no aparecen en ninguna respuesta (login, me, usuarios, agencias, registro, reservas con `creadaPor`): todos los `select`/`include` de `Usuario` pasan por `USUARIO_PUBLICO` o por un `select` explícito.
- [ ] Login: mismo status, `code` y `message` para email inexistente y contraseña incorrecta; `bcrypt.compare` se ejecuta también contra el hash ficticio; email normalizado (trim y minúsculas).
- [ ] Política de contraseña con el límite de 72 bytes; el login no aplica la política.
- [ ] Límite de intentos en login y registro, con formato de error estándar y 429.

Autorización y multi-tenant
- [ ] Cada ruta de la matriz tiene `authorize` con exactamente los roles de la sección 3 (la prueba de la matriz pasa).
- [ ] Ningún `router.use(middleware)` en routers montados en `/`.
- [ ] El SUPER_ADMIN recibe 403 en todas las rutas de agencia (clientes, catálogo, reservas, pagos, usuarios, mi-agencia, panel/resumen).
- [ ] Los usuarios de agencia reciben 403 en planes, agencias, suscripciones y panel/plataforma.
- [ ] `agenciaId` sale solo de `req.auth` (validado contra la BD); ningún servicio lo lee del body, la query o los params.
- [ ] IDOR: usuarios de otra agencia → 404 (`Usuario` en `MODELOS_TENANT`); las pruebas de aislamiento de la Fase 2 siguen en verde.
- [ ] Mass assignment: todos los bodies nuevos son `.strict()`; `rol: 'SUPER_ADMIN'`, `agenciaId`, `passwordHash`, `tokenVersion`, `activo` en el alta → 422.
- [ ] Un ADMIN no puede crear un SUPER_ADMIN ni mover usuarios de agencia.
- [ ] RN-18 intacta: el AGENTE solo ve sus reservas (404) y no completa (403 después del 404).

RN-04 y RN-05
- [ ] GET siempre permitido para usuarios de agencia; escrituras con agencia inactiva → 403 `AGENCIA_INACTIVA` y sin suscripción vigente → 403 `SUSCRIPCION_NO_VIGENTE`; `fechaFin = hoy` es vigente.
- [ ] `PATCH /auth/password` no se bloquea por la suscripción.
- [ ] RN-05 dentro de la transacción, después de `bloquearAgencia`; el orden salida → agencia en `reservas.crear` no cambió; `null` = ilimitado; las canceladas cuentan en `reservasMes`.
- [ ] A lo sumo una suscripción ACTIVA por agencia en todos los caminos (registro, alta, renovación, reactivación), bajo `FOR UPDATE`.
- [ ] RN-02: email único en toda la plataforma; la comprobación previa usa el cliente base, no `forTenant`.
- [ ] RN-19 (segunda parte): un admin no se desactiva ni se cambia el rol a sí mismo y la agencia no se queda sin admin activo.

Errores, configuración y documentación
- [ ] Ninguna respuesta 500 filtra la traza ni el mensaje interno; `errorHandler` no registra el body.
- [ ] `P2002` mapeado (`EMAIL_DUPLICADO`, `RUC_DUPLICADO`, `PLAN_DUPLICADO`, `DUPLICADO`) y `P2034` → 409.
- [ ] `helmet` activo; `x-powered-by` ausente; CORS solo para `CORS_ORIGIN`.
- [ ] `devContext` y `DEV_CONTEXT_ENABLED` eliminados (grep de 4.7).
- [ ] OpenAPI válido, 47 endpoints + extras, `bearerAuth` global y `security: []` en las públicas.
- [ ] Postman sin secretos y con un test de status en cada petición.
- [ ] El seed no imprime secretos y su autocomprobación está actualizada.

---

## 11. Riesgos y supuestos sin verificar

| Riesgo o supuesto | Mitigación |
|---|---|
| No hay MySQL ni motor de Prisma aquí: las pruebas de integración, el seed y las consultas reales no se ejecutan antes de la entrega | Unitarias con mocks y matriz de autorización simulada; el usuario ejecuta `npm test` en su PC y devuelve la salida; se reserva una ronda de corrección |
| La migración `auth_token_version` la genera el usuario; si su carpeta `prisma/migrations` tiene diferencias con el esquema, `migrate dev` puede pedir un reset | El README indica el comando y advierte que en desarrollo se puede usar `npm run db:reset` |
| `extendedWhereUnique` en la extensión tenant: `Usuario` pasa a recibir `agenciaId` en `where` de `update`/`delete` por id (como los demás modelos tenant ya hacen desde la Fase 2) | Mismo mecanismo ya probado en la Fase 2; `usuarios.test.js` lo cubre |
| `P2002.meta.target` en MySQL puede ser el nombre del índice (string) y no un array de campos | El mapeo busca subcadenas en `String(target)`; los servicios además comprueban antes de insertar |
| Interbloqueos poco probables entre el bloqueo de la agencia y los bloqueos compartidos de las claves foráneas | Orden de bloqueos documentado (4.6) y `P2034` → 409; la prueba de concurrencia de la Fase 2 sigue vigente |
| `helmet` y Swagger UI: la CSP por defecto bloquea los recursos de Swagger UI | `/api-docs` se monta antes de `helmet()` con `contentSecurityPolicy: false`; revisión visual en el PC |
| `express-rate-limit` guarda los contadores en memoria y usa la IP; detrás de un proxy todos comparten IP | Fuera de alcance (despliegue local); el README lo menciona |
| El valor por defecto `PLAN_REGISTRO=Básico` tiene tilde; un `.env` guardado en ANSI en Windows puede corromperla | El valor por defecto está en el código; el README pide guardar `.env` en UTF-8 |
| Las versiones de las dependencias nuevas (rangos `^`) no se fijan con un lockfile desde aquí | El usuario hace `npm install` y versiona su `package-lock.json` |
| La zona horaria del PC frente a `TZ_NEGOCIO`: la vigencia usa `hoyISO()` (America/Lima), no la hora local | Ya es la convención de la Fase 2 |
| La cobertura del 70 % solo se mide con las pruebas de integración en el PC | Las pruebas de 7.4 están pensadas para cubrir las ramas de los servicios nuevos |

---

## 12. Discrepancias

Entre el mensaje del orquestador y el Hito 1 (se sigue el Hito 1):

1. **Ruta de Swagger**: el mensaje pide `/api/docs` y `/api/docs.json`; el Hito 1 (RNF-08, 7.1 y 7.3) define `/api-docs`. Se usa `/api-docs` y `/api-docs.json`.
2. **Registro**: el mensaje habla de `/auth/register` y sugiere que solo el SUPER_ADMIN crea agencias; el Hito 1 define `POST /auth/register-agencia` **público** (RF-02). Se implementa el del Hito 1 y además `POST /agencias` para el SUPER_ADMIN (RF-06), con el mismo servicio.
3. **Cambio de contraseña**: no figura en el Hito 1 (47 endpoints). Se añade `PATCH /auth/password` como extra porque lo pide el mensaje y no contradice el diseño.

Dentro del Hito 1:

4. La sección 6, paso 3, dice que `tenant` "rechaza con 403 si la agencia está desactivada", mientras que RN-04 dice que con la agencia desactivada "solo se permiten consultas". Se sigue RN-04: las lecturas pasan y las escrituras dan 403 `AGENCIA_INACTIVA` (en `subscription`).
5. El orden del Hito 1 es `authenticate → authorize → tenant → subscription → validate`; el orden efectivo es `authenticate → tenant → subscription → authorize → validate`, porque `tenant` y `subscription` se montan por prefijo. Solo cambia cuál de dos 403 se devuelve cuando fallan los dos.
6. "Panel de resumen: Super Admin = totales de la plataforma" frente a RN-01 (el Super Admin no accede a reservas ni pagos): `GET /panel/plataforma` solo da cifras de plataforma (D14).
7. RN-19 mezcla dos reglas (código de reserva y último admin); la segunda se implementa en `usuarios`.

Entre el código actual y el mensaje o el README:

8. El espacio de trabajo **no contiene** `prisma/migrations/`, `scripts/mysql-local.sql`, `.gitignore`, `.env`, `.env.test` ni `node_modules`, aunque el README los menciona. Se asume que existen en el PC del usuario; T6 crea `.gitignore` solo si falta y la migración nueva la genera el usuario (5.4).
9. `plan-fase-2.md` describe PostgreSQL (`pg_advisory_xact_lock`, `TRUNCATE ... RESTART IDENTITY`), pero el código ya está en MySQL (`FOR UPDATE` sobre la fila de la agencia, `DELETE` + `AUTO_INCREMENT`). Manda el código; este plan usa la variante MySQL.
10. `UnauthorizedError` y `ForbiddenError` tienen el código fijo; se amplían con un parámetro opcional `code` sin romper los usos actuales.
11. `src/app.js` ya expone `/api/v1/health` además de `/health`; se conserva como extra.
12. El mensaje indica "suscripción no vigente 403" sin código; se fijan `SUSCRIPCION_NO_VIGENTE` y `AGENCIA_INACTIVA`.
