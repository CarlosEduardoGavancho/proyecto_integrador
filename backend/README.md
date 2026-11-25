# ViajaGest · Backend (API REST)

API REST de ViajaGest, un SaaS multi-tenant para agencias de viajes. Cada agencia es un tenant
con datos aislados (RN-01). Stack: Node.js, Express 4, Prisma 6, MySQL 8, Zod y Jest.

## Requisitos

- Node.js 20 LTS o superior
- MySQL 8 (o MariaDB 10.5 o superior; XAMPP/WAMP sirven si traen MariaDB 10.5+)
- npm

## Puesta en marcha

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

   En `.env.test` cambia el nombre de la base en `DATABASE_URL` de `viajagest_dev` a `viajagest_test`
   (las pruebas borran esa base; nunca la apuntes a la de desarrollo). Los archivos `.env` y `.env.test`
   están en `.gitignore` y no se suben al repositorio.

   Ajusta `SEED_PASSWORD` si quieres otra contraseña para los usuarios de prueba.
   `TX_MAX_WAIT_MS` y `TX_TIMEOUT_MS` (opcionales, por defecto 10000 y 15000 ms) fijan de forma
   centralizada en `src/config/prisma.js` la espera y la duración máximas de las transacciones
   interactivas (los valores por defecto de Prisma, 2 s y 5 s, se quedan cortos con reservas concurrentes).

4. **Aplica las migraciones (obligatorio antes de todo lo demás).**
   El repositorio incluye la migración inicial en `prisma/migrations/` (10 tablas y 7 enums). Sin
   aplicarla, ni el seed ni las pruebas funcionan (`globalSetup` aplica las migraciones con `migrate reset`).

   ```bash
   npx prisma migrate dev
   ```

   Esto aplica las migraciones a `viajagest_dev` y genera el cliente Prisma. Si cambias
   `prisma/schema.prisma`, crea una nueva migración con `npx prisma migrate dev --name <descripcion>` y haz
   commit de la carpeta `prisma/migrations/`: las pruebas y `db:deploy` la usan.

5. Carga los datos de ejemplo (idempotente: vacía y vuelve a cargar):

   ```bash
   npm run db:seed
   ```

6. Arranca el servidor en modo desarrollo (recarga automática):

   ```bash
   npm run dev
   ```

   La API queda en `http://localhost:3000/api/v1` y el chequeo de salud en `http://localhost:3000/health`.

### Scripts

| Script | Descripción |
|---|---|
| `npm run dev` | Servidor con recarga automática (`node --watch`) |
| `npm start` | Servidor sin recarga |
| `npm run db:migrate` | `prisma migrate dev` |
| `npm run db:deploy` | `prisma migrate deploy` (producción) |
| `npm run db:seed` | Carga los datos de ejemplo |
| `npm run db:reset` | Borra y recrea la BD y vuelve a migrar (destructivo) |
| `npm test` | Pruebas (unitarias e integración) sobre `viajagest_test` |
| `npm run test:cov` | Pruebas con reporte de cobertura |

## Pruebas

Las pruebas usan `.env.test` (paso 3 de la puesta en marcha). Antes de la suite, `tests/setup/globalSetup.js`
reinicia la BD de pruebas con `prisma migrate reset --force --skip-seed`; por eso solo se ejecuta sobre
una BD cuyo nombre termina en `_test`.

Orden de validación completo (requiere haber hecho el paso 4 de la puesta en marcha):

```bash
npm run db:reset      # recrea viajagest_dev con las migraciones
npm run db:seed       # dos veces seguidas debe terminar con "Autocomprobación OK"
npm test              # unitarias + integración sobre viajagest_test
npm run test:cov      # objetivo: >= 70 % en src/modules/**/**.service.js
```

- `tests/unit/`: reglas puras (transiciones, adelanto, pagos, dinero y paginación). No necesitan BD.
- `tests/integration/`: flujos HTTP completos con supertest.
- `tests/helpers/`: `api`, `headersDe` (cabeceras de contexto), `limpiarBD` y `crearEscenario` (dos agencias).

## Usuarios del seed

Todos usan la contraseña definida en `SEED_PASSWORD` (`.env`).

| Email | Rol | Agencia | Notas |
|---|---|---|---|
| superadmin@viajagest.pe | SUPER_ADMIN | (ninguna) | Gestiona la plataforma; la API le niega el acceso a datos de agencias (403) |
| admin@andestravel.pe | ADMIN_AGENCIA | Andes Travel (id 1) | Usuario id 2 |
| agente@andestravel.pe | AGENTE | Andes Travel (id 1) | Usuario id 3 |
| agente2@andestravel.pe | AGENTE | Andes Travel (id 1) | Usuario id 4 |
| admin@costatours.pe | ADMIN_AGENCIA | Costa Tours (id 2) | Agencia distinta, para probar aislamiento |

## Autenticación de desarrollo (Fase 2)

En esta fase no hay login. El contexto de cada petición se envía en cabeceras y lo construye
`src/middlewares/devContext.js` (`req.context = { agenciaId, usuarioId, rol }`):

| Cabecera | Valor | Descripción |
|---|---|---|
| `X-Agencia-Id` | entero, p. ej. `1` | Agencia (tenant) sobre la que se opera |
| `X-Usuario-Id` | entero, p. ej. `2` | Usuario que realiza la petición; debe existir, estar activo y pertenecer a la agencia |
| `X-Rol` | `ADMIN_AGENCIA` o `AGENTE` (`SUPER_ADMIN` recibe 403) | Debe coincidir con el rol del usuario |

Ejemplo:

```bash
curl http://localhost:3000/api/v1/clientes \
  -H "X-Agencia-Id: 1" \
  -H "X-Usuario-Id: 3" \
  -H "X-Rol: AGENTE"
```

Con este contexto, el agente (id 3) solo ve las reservas que él creó (RN-18).

Un SUPER_ADMIN (sin agencia; `X-Agencia-Id` es opcional para él) que envíe cabeceras válidas recibe
`403 FORBIDDEN`: no accede a datos de agencias (RN-01).

Las rutas de salud (`/health` y `/api/v1/health`) son públicas.

## Formato de respuesta

- Éxito: `{ "data": ... }`. Los listados añaden `"meta": { "page", "limit", "total", "totalPages" }`.
- Error: `{ "error": { "code", "message", "details"? } }`. En 422, `details` es una lista `[{ "campo", "mensaje" }]`.
- Montos: strings con dos decimales (`"1500.00"`).
- Paginación: `page` (desde 1, por defecto 1) y `limit` (1 a 100, por defecto 10).

## Endpoints

Base: `http://localhost:3000/api/v1`. Todos requieren las cabeceras de contexto.

| Módulo | Método | Ruta | Descripción |
|---|---|---|---|
| Clientes | GET | `/clientes` | Listar, con filtros `q` y `activo` |
| Clientes | POST | `/clientes` | Crear cliente (RN-03: documento único por agencia) |
| Clientes | GET | `/clientes/:id` | Obtener cliente |
| Clientes | PUT | `/clientes/:id` | Actualizar campos (parcial) |
| Clientes | DELETE | `/clientes/:id` | Eliminar; 409 `TIENE_RESERVAS` si tiene reservas (RN-17) |
| Paquetes | GET | `/paquetes` | Listar, con filtros `destino`, `tipo`, `activo`, `precioMin`, `precioMax`, `q` |
| Paquetes | POST | `/paquetes` | Crear paquete |
| Paquetes | GET | `/paquetes/:id` | Obtener paquete |
| Paquetes | PUT | `/paquetes/:id` | Actualizar paquete |
| Paquetes | DELETE | `/paquetes/:id` | Eliminar; 409 si tiene salidas con reservas (RN-17) |
| Salidas | GET | `/paquetes/:id/salidas` | Listar salidas de un paquete |
| Salidas | POST | `/paquetes/:id/salidas` | Crear salida (RN-07: fecha futura, regreso posterior, cupo ≥ 1) |
| Salidas | GET | `/salidas` | Listar salidas, con filtros `estado`, `paqueteId`, `desde`, `hasta`, `conCupo` |
| Salidas | GET | `/salidas/:id` | Obtener salida con cupo ocupado y disponible |
| Salidas | PUT | `/salidas/:id` | Actualizar salida; no baja el cupo por debajo de los ocupados (RN-08) |
| Salidas | DELETE | `/salidas/:id` | Eliminar; 409 si tiene reservas |
| Reservas | GET | `/reservas` | Listar, con filtros `estado`, `clienteId`, `salidaId`, `q`, `desde`, `hasta` |
| Reservas | POST | `/reservas` | Crear reserva con pasajeros; genera el código `RES-AAAA-NNNN` (RN-19) |
| Reservas | GET | `/reservas/:id` | Detalle con pasajeros, pagos y resumen financiero |
| Reservas | PUT | `/reservas/:id` | Editar observaciones o pasajeros (solo `PENDIENTE`) |
| Reservas | DELETE | `/reservas/:id` | Eliminar (solo `PENDIENTE` y sin pagos); responde 204 |
| Reservas | PATCH | `/reservas/:id/estado` | Cambiar estado: `CONFIRMADA` (adelanto 30 %), `COMPLETADA` (saldo cero, solo Admin), `CANCELADA` |
| Pagos | GET | `/reservas/:id/pagos` | Listar pagos con total, pagado y saldo |
| Pagos | POST | `/reservas/:id/pagos` | Registrar pago (no se edita ni se elimina, RN-14) |
| Panel | GET | `/panel/resumen` | Reservas por estado, ingresos del mes y salidas próximas |
| Salud | GET | `/health` | Estado del servicio y de la BD (público) |

## Códigos de error

| Código | HTTP | Cuándo |
|---|---|---|
| `INVALID_JSON` | 400 | El cuerpo no es JSON válido |
| `BAD_REQUEST` | 400 | Solicitud inválida |
| `INVALID_ID` | 400 | El identificador de la URL no es un entero positivo |
| `UNAUTHENTICATED` | 401 | Faltan o son inválidas las cabeceras de contexto, o el usuario no coincide |
| `FORBIDDEN` | 403 | Rol sin permiso (p. ej. el agente completa una reserva, o el SUPER_ADMIN opera datos de agencias) |
| `NOT_FOUND` | 404 | Recurso inexistente o de otra agencia (también reservas de otro agente, RN-18) |
| `PAYLOAD_TOO_LARGE` | 413 | El cuerpo supera 100 kb |
| `VALIDATION_ERROR` | 422 | Datos inválidos; `details` indica los campos |
| `DUPLICADO` | 409 | Ya existe un registro con esos datos (RN-03) |
| `TIENE_RELACIONES` | 409 | El registro tiene datos relacionados que impiden borrarlo |
| `TIENE_RESERVAS` | 409 | Cliente, paquete o salida con reservas (RN-17) |
| `CUPO_MENOR_OCUPADOS` | 409 | El cupo no puede bajar de los pasajeros ya ocupados (RN-08) |
| `SALIDA_NO_DISPONIBLE` | 409 | La salida no está abierta o el paquete está inactivo (RN-09) |
| `CUPO_INSUFICIENTE` | 409 | Los pasajeros solicitados superan los cupos disponibles (RN-10) |
| `CLIENTE_INACTIVO` | 409 | No se puede reservar con un cliente desactivado |
| `TRANSICION_INVALIDA` | 409 | Cambio de estado no permitido (RN-12) |
| `ADELANTO_INSUFICIENTE` | 409 | Lo pagado no alcanza el 30 % para confirmar (RN-13) |
| `PAGO_EXCEDE_TOTAL` | 409 | El pago supera el saldo pendiente (RN-14) |
| `RESERVA_CANCELADA` | 409 | No se registran pagos en reservas canceladas (RN-14) |
| `SALDO_PENDIENTE` | 409 | No se completa una reserva con saldo pendiente (RN-15) |
| `RESERVA_NO_EDITABLE` | 409 | Solo se editan o eliminan reservas pendientes (RN-17) |
| `TOTAL_MENOR_PAGADO` | 409 | Al editar pasajeros, el nuevo total queda por debajo de lo pagado |
| `LIMITE_PLAN` | 409 | Reservado para Fase 3 (límite del plan de suscripción) |
| `NOT_FOUND` (ruta) | 404 | Ruta inexistente: "Ruta no encontrada" |
| `INTERNAL_ERROR` | 500 | Error no controlado (el detalle solo va al log del servidor) |

## Fase 3: reemplazar devContext

`devContext` es temporal. Solo él conoce las cabeceras `X-*`; los servicios reciben `ctx` y no cambian.
Para pasar a autenticación real:

1. Sustituir `src/middlewares/devContext.js` por un middleware `authenticate` basado en JWT
   (`JWT_SECRET`, `JWT_EXPIRES_IN`) que rellene `req.context` con la misma forma `{ agenciaId, usuarioId, rol }`.
2. En `src/app.js`, cambiar `app.use(devContext)` por el nuevo middleware. Eliminar `DEV_CONTEXT_ENABLED`
   de `.env.example` y `.env.test.example`.
3. Añadir `authorize('ADMIN_AGENCIA')` en las rutas marcadas con `// FASE 3: authorize(...)`.
4. Completar los puntos marcados con `// FASE 3:`: agencia activa y suscripción vigente (RN-04),
   límite de reservas al mes del plan (RN-05, `LIMITE_PLAN`) y el control de rol en los servicios.
5. Adaptar `tests/helpers/http.js` (`headersDe`) para enviar el token en lugar de las cabeceras.
