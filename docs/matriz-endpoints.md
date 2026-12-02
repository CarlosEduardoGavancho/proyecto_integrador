# Matriz de endpoints de ViajaGest

Rutas relativas al prefijo `/api/v1`. Los recursos van en plural y minúsculas, las respuestas son JSON y las rutas de negocio exigen un token JWT.

## Recursos

| Recurso | Ruta principal | Qué representa |
| --- | --- | --- |
| auth | `/auth` | Registro de agencia, inicio de sesión y usuario actual |
| usuarios | `/usuarios` | Usuarios de la agencia y su rol |
| planes | `/planes` | Planes de suscripción |
| agencias | `/agencias` | Agencias, que son los tenants del sistema |
| suscripciones | `/suscripciones` | Suscripción de cada agencia |
| clientes | `/clientes` | Titulares de las reservas |
| paquetes | `/paquetes` | Paquetes turísticos del catálogo |
| salidas | `/salidas` | Fechas de salida de cada paquete, con cupo |
| reservas | `/reservas` | Reservas con su estado |
| pagos | `/reservas/:id/pagos` | Pagos de una reserva |
| panel | `/panel` | Indicadores de la agencia y de la plataforma |

## Endpoints

| Módulo | Método | Endpoint | Operación |
| --- | --- | --- | --- |
| Usuarios | POST | `/auth/register-agencia` | Registrar una agencia con su primer administrador |
| Usuarios | POST | `/auth/login` | Iniciar sesión y obtener el JWT |
| Usuarios | GET | `/auth/me` | Consultar el usuario autenticado |
| Usuarios | PATCH | `/auth/password` | Cambiar la contraseña del usuario autenticado (agregado) |
| Usuarios | GET | `/usuarios` | Listar los usuarios de la agencia |
| Usuarios | POST | `/usuarios` | Registrar un usuario |
| Usuarios | GET | `/usuarios/:id` | Consultar un usuario |
| Usuarios | PUT | `/usuarios/:id` | Actualizar un usuario |
| Plataforma | GET | `/planes` | Listar los planes |
| Plataforma | POST | `/planes` | Registrar un plan |
| Plataforma | GET | `/planes/:id` | Consultar un plan |
| Plataforma | PUT | `/planes/:id` | Actualizar un plan |
| Plataforma | DELETE | `/planes/:id` | Eliminar un plan |
| Plataforma | GET | `/agencias` | Listar las agencias |
| Plataforma | POST | `/agencias` | Registrar una agencia |
| Plataforma | GET | `/agencias/:id` | Consultar una agencia |
| Plataforma | PUT | `/agencias/:id` | Actualizar una agencia |
| Plataforma | POST | `/agencias/:id/suscripciones` | Asignar una suscripción a una agencia |
| Plataforma | PATCH | `/suscripciones/:id` | Cambiar el estado de una suscripción |
| Plataforma | GET | `/mi-agencia` | Consultar la agencia propia y su suscripción |
| Clientes | GET | `/clientes` | Listar clientes, con búsqueda y paginación |
| Clientes | POST | `/clientes` | Registrar un cliente |
| Clientes | GET | `/clientes/:id` | Consultar un cliente |
| Clientes | PUT | `/clientes/:id` | Actualizar un cliente |
| Clientes | DELETE | `/clientes/:id` | Eliminar un cliente |
| Catálogo | GET | `/paquetes` | Listar paquetes, con filtros y paginación |
| Catálogo | POST | `/paquetes` | Registrar un paquete |
| Catálogo | GET | `/paquetes/:id` | Consultar un paquete |
| Catálogo | PUT | `/paquetes/:id` | Actualizar un paquete |
| Catálogo | DELETE | `/paquetes/:id` | Eliminar un paquete |
| Catálogo | GET | `/paquetes/:id/salidas` | Listar las salidas de un paquete |
| Catálogo | POST | `/paquetes/:id/salidas` | Registrar una salida |
| Catálogo | GET | `/salidas` | Listar salidas |
| Catálogo | GET | `/salidas/:id` | Consultar una salida |
| Catálogo | PUT | `/salidas/:id` | Actualizar una salida |
| Catálogo | DELETE | `/salidas/:id` | Eliminar una salida |
| Reservas | GET | `/reservas` | Listar reservas |
| Reservas | POST | `/reservas` | Registrar una reserva |
| Reservas | GET | `/reservas/:id` | Consultar una reserva |
| Reservas | PUT | `/reservas/:id` | Actualizar una reserva |
| Reservas | DELETE | `/reservas/:id` | Eliminar una reserva |
| Reservas | PATCH | `/reservas/:id/estado` | Cambiar el estado: confirmar, completar o cancelar |
| Pagos | GET | `/reservas/:id/pagos` | Listar los pagos de una reserva |
| Pagos | POST | `/reservas/:id/pagos` | Registrar un pago |
| Panel | GET | `/panel/resumen` | Resumen de la agencia |
| Panel | GET | `/panel/plataforma` | Resumen de la plataforma |
| Sistema | GET | `/health` | Estado del servicio y de la base de datos |
| Sistema | GET | `/api-docs` | Documentación Swagger |
| Sistema | GET | `/api-docs.json` | Especificación OpenAPI en formato JSON (agregado) |
