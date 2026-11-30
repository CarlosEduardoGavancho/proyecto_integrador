# ViajaGest

Sistema de gestión SaaS multi-tenant para agencias de viajes. Cada agencia contrata una suscripción y
administra en la plataforma sus clientes, su catálogo de paquetes y salidas, sus reservas con pasajeros y
los pagos de cada reserva. Los datos de una agencia nunca son visibles para otra.

Proyecto integrador de la Unidad III (APIs REST) del curso *Plataformas para el desarrollo de aplicaciones*,
Universidad Andina del Cusco. El nombre ViajaGest es provisional.

**Integrantes:** por completar.

## Estado

| Parte | Estado |
|---|---|
| Análisis y diseño (Hito 1) | Hecho: requerimientos, modelo de datos, diagrama ER, arquitectura y estructura tecnológica en `docs/` |
| Backend (API REST) | Fase 3 escrita: autenticación JWT, roles (SUPER_ADMIN, ADMIN_AGENCIA, AGENTE), planes y suscripciones, límites del plan y documentación OpenAPI. Clientes, catálogo, reservas, pagos y panel de la Fase 2 |
| Frontend (React) | Fase 4 escrita: React + Vite + Axios con login JWT, menús y permisos por rol, clientes, paquetes, salidas, reservas con pasajeros, pagos, panel, usuarios, mi agencia y zona de plataforma. Ver [`frontend/README.md`](frontend/README.md) |

## Arquitectura

Monolito modular multi-tenant de esquema compartido: una sola API y una sola base de datos. Toda tabla de
negocio lleva la columna `agenciaId`, y el filtro por agencia se aplica en una capa central de Prisma, no
consulta por consulta. Un recurso de otra agencia responde 404. La agencia siempre sale del token validado
contra la base de datos, nunca del cuerpo de la petición.

```text
React (Axios) ──HTTP/JSON + Bearer──▶ API Express (monolito modular) ──Prisma──▶ MySQL 8 / MariaDB 10.5+
```

Los diagramas completos (ER, arquitectura y estados de la reserva) están en el informe del Hito 1.

## Tecnologías

| Componente | Tecnología |
|---|---|
| Frontend | React + JavaScript, Axios |
| Backend | Node.js 20+, Express 4 |
| Acceso a datos | Prisma 6 |
| Base de datos | MySQL 8 (o MariaDB 10.5 o superior) |
| Validación | Zod |
| Seguridad | JWT (jsonwebtoken, HS256), bcryptjs, helmet y límite de intentos en login y registro |
| Documentación | OpenAPI 3.0.3 con Swagger UI (`/api-docs`) |
| Pruebas | Jest y Supertest (colección Postman para pruebas manuales) |
| Control de versiones | Git y GitHub |

## Estructura del repositorio

```text
viajagest/
├── README.md
├── .gitignore
├── backend/        API REST: src/, prisma/ (esquema, migraciones y seed), tests/, postman/ y scripts/
├── frontend/       Aplicación React (Vite); ver frontend/README.md
└── docs/           Documentación del proyecto; ver docs/README.md
```

El backend tiene su propio README con la puesta en marcha detallada, la actualización desde la Fase 2, las
variables de entorno, la autenticación, los endpoints y los códigos de error:
[`backend/README.md`](backend/README.md).

## Puesta en marcha

Requisitos: Node.js 20 o superior, MySQL 8 o MariaDB 10.5 o superior, npm y Git.

```bash
git clone https://github.com/CarlosEduardoGavancho/proyecto_integrador.git
cd proyecto_integrador/backend
npm install
```

1. Crea las bases `viajagest_dev` y `viajagest_test` y el usuario `viajagest` (solo para desarrollo local):

   ```bash
   mysql -u root -p < scripts/mysql-local.sql
   ```

2. Crea los archivos de entorno a partir de `.env.example` (nunca subas los `.env` al repositorio):

   ```bash
   cp .env.example .env
   cp .env.example .env.test
   ```

   Rellena `JWT_SECRET` en ambos archivos (al menos 32 caracteres; el backend no arranca sin él) y en
   `.env.test` cambia la base de `viajagest_dev` a `viajagest_test` en `DATABASE_URL`. Todos los detalles
   están en [`backend/README.md`](backend/README.md#puesta-en-marcha-instalación-nueva).

3. Aplica las migraciones, carga los datos de ejemplo y arranca la API:

   ```bash
   npx prisma migrate dev
   npm run db:seed
   npm run dev
   ```

La API queda en `http://localhost:3000/api/v1`, el chequeo de salud en `http://localhost:3000/health` y la
documentación interactiva (Swagger UI) en `http://localhost:3000/api-docs`. Para ejecutar las pruebas:
`npm run test:unit` (no necesita MySQL) y `npm run test:integration` (necesita MySQL y `.env.test`).

Si vienes de la Fase 2, sigue la sección "Actualizar desde la Fase 2" del
[README del backend](backend/README.md#actualizar-desde-la-fase-2).

### Variables de entorno (backend)

| Variable | Descripción |
|---|---|
| `NODE_ENV` | Entorno de ejecución (`development`) |
| `PORT` | Puerto de la API (3000) |
| `DATABASE_URL` | Cadena de conexión a MySQL, por ejemplo `mysql://viajagest:viajagest@localhost:3306/viajagest_dev` |
| `CORS_ORIGIN` | Origen permitido del frontend (`http://localhost:5173`) |
| `ADELANTO_MINIMO_PCT` | Porcentaje mínimo pagado para confirmar una reserva (30) |
| `TZ_NEGOCIO` | Zona horaria del negocio (`America/Lima`) |
| `SEED_PASSWORD` | Contraseña de los usuarios de ejemplo del seed (8 a 72 caracteres, con letras y dígitos) |
| `JWT_SECRET` | Clave secreta para firmar los tokens. Obligatoria; nunca se versiona |
| `JWT_EXPIRES_IN` | Vencimiento del token con unidad (`8h` por defecto) |
| `BCRYPT_ROUNDS` | Costo de bcrypt (10 por defecto; al menos 10 en producción) |
| `AUTH_RATE_LIMIT_MAX` | Intentos permitidos por IP en login y registro (10 por defecto) |
| `AUTH_RATE_LIMIT_WINDOW_MIN` | Ventana del límite de intentos, en minutos (15 por defecto) |
| `PLAN_REGISTRO` | Plan de la suscripción inicial del registro público (`Básico` por defecto) |
| `DIAS_SUSCRIPCION_INICIAL` | Días de la suscripción inicial del registro público (30 por defecto) |

## Usuarios de prueba

El seed crea una plataforma con tres planes, un SUPER_ADMIN y tres agencias (Andes Travel, Costa Tours y
Selva Expediciones) con sus administradores y agentes. La contraseña de todos es el valor de `SEED_PASSWORD`.
La agencia Selva tiene su suscripción vencida a propósito, para comprobar que sus escrituras se bloquean
mientras sus lecturas siguen disponibles. La lista completa está en
[`backend/README.md`](backend/README.md#usuarios-del-seed).

Para iniciar sesión y usar el token:

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"agente@andestravel.pe","password":"<SEED_PASSWORD>"}'

curl http://localhost:3000/api/v1/clientes -H "Authorization: Bearer <token>"
```

## Roles

| Rol | Alcance |
|---|---|
| SUPER_ADMIN | Gestiona planes, agencias y suscripciones de la plataforma; no accede a clientes, reservas ni pagos de las agencias |
| ADMIN_AGENCIA | Gestiona usuarios, clientes, catálogo, reservas y pagos de su agencia; es el único que completa reservas y elimina clientes, paquetes y salidas |
| AGENTE | Atiende clientes y crea reservas y pagos; solo ve las reservas que él creó |

La tabla completa de permisos por área está en
[`backend/README.md`](backend/README.md#roles-y-permisos).

## Flujo de trabajo en Git

- `main` contiene siempre una versión estable. Cada funcionalidad va en una rama propia (`feature/reservas`, por ejemplo) y se integra con pull request revisado por otro integrante.
- Los commits describen el cambio con un tipo y una frase, por ejemplo `feat: crear reservas con validación de cupos`.
- No se suben archivos `.env`, `node_modules` ni reportes de cobertura (`coverage/`).

## Documentación

Todo el material de análisis y diseño está indexado en [`docs/README.md`](docs/README.md).
