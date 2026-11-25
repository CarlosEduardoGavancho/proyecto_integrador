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
| Backend (API REST) | Fase 2 escrita: clientes, catálogo (paquetes y salidas), reservas, pagos y panel. Autenticación real, roles, planes y suscripciones llegan en la Fase 3 |
| Frontend (React) | Sin iniciar; solo está la carpeta preparada |

## Arquitectura

Monolito modular multi-tenant de esquema compartido: una sola API y una sola base de datos. Toda tabla de
negocio lleva la columna `agenciaId`, y el filtro por agencia se aplica en una capa central de Prisma, no
consulta por consulta. Un recurso de otra agencia responde 404.

```text
React (Axios) ──HTTP/JSON──▶ API Express (monolito modular) ──Prisma──▶ MySQL 8 / MariaDB 10.5+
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
| Seguridad (Fase 3) | JWT y bcryptjs |
| Pruebas | Jest y Supertest (Postman para pruebas manuales) |
| Control de versiones | Git y GitHub |

## Estructura del repositorio

```text
viajagest/
├── README.md
├── .gitignore
├── backend/        API REST: src/, prisma/ (esquema, migración y seed), tests/ y scripts/
├── frontend/       Aplicación React (por construir); ver frontend/README.md
└── docs/           Documentación del proyecto; ver docs/README.md
```

El backend tiene su propio README con la puesta en marcha detallada, los endpoints, el formato de
respuesta y los códigos de error: [`backend/README.md`](backend/README.md).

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

   En `.env.test` cambia la base de `viajagest_dev` a `viajagest_test` en `DATABASE_URL`.

3. Aplica las migraciones, carga los datos de ejemplo y arranca la API:

   ```bash
   npx prisma migrate dev
   npm run db:seed
   npm run dev
   ```

La API queda en `http://localhost:3000/api/v1` y el chequeo de salud en `http://localhost:3000/health`.
Para ejecutar las pruebas: `npm test`.

### Variables de entorno (backend)

| Variable | Descripción |
|---|---|
| `NODE_ENV` | Entorno de ejecución (`development`) |
| `PORT` | Puerto de la API (3000) |
| `DATABASE_URL` | Cadena de conexión a MySQL, por ejemplo `mysql://viajagest:viajagest@localhost:3306/viajagest_dev` |
| `CORS_ORIGIN` | Origen permitido del frontend (`http://localhost:5173`) |
| `ADELANTO_MINIMO_PCT` | Porcentaje mínimo pagado para confirmar una reserva (30) |
| `TZ_NEGOCIO` | Zona horaria del negocio (`America/Lima`) |
| `DEV_CONTEXT_ENABLED` | Contexto por cabeceras, temporal de la Fase 2; se elimina en la Fase 3 |
| `SEED_PASSWORD` | Contraseña de los usuarios de prueba del seed |
| `JWT_SECRET`, `JWT_EXPIRES_IN` | Autenticación JWT (Fase 3) |

## Usuarios de prueba

El seed crea una plataforma con tres planes, un SUPER_ADMIN y dos agencias (Andes Travel y Costa Tours) con
administradores y agentes. La contraseña de todos es el valor de `SEED_PASSWORD`. La lista completa está en
[`backend/README.md`](backend/README.md#usuarios-del-seed).

En la Fase 2 no hay login: cada petición envía las cabeceras `X-Agencia-Id`, `X-Usuario-Id` y `X-Rol`.

```bash
curl http://localhost:3000/api/v1/clientes -H "X-Agencia-Id: 1" -H "X-Usuario-Id: 3" -H "X-Rol: AGENTE"
```

## Roles

| Rol | Alcance |
|---|---|
| SUPER_ADMIN | Gestiona planes, agencias y suscripciones de la plataforma; no accede a datos de negocio de las agencias |
| ADMIN_AGENCIA | Gestiona usuarios, clientes, catálogo, reservas y pagos de su agencia; es el único que completa reservas |
| AGENTE | Atiende clientes y crea reservas y pagos; solo ve las reservas que él creó |

## Flujo de trabajo en Git

- `main` contiene siempre una versión estable. Cada funcionalidad va en una rama propia (`feature/reservas`, por ejemplo) y se integra con pull request revisado por otro integrante.
- Los commits describen el cambio con un tipo y una frase, por ejemplo `feat: crear reservas con validación de cupos`.
- No se suben archivos `.env`, `node_modules` ni reportes de cobertura.

## Documentación

Todo el material de análisis y diseño está indexado en [`docs/README.md`](docs/README.md).
