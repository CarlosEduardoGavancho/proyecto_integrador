# Revisión de la Fase 3 · ViajaGest (backend: seguridad y calidad)

Revisor: Opus · Fecha: 2026-11-26 · Base: `docs/plan-fase-3.md` (secciones 10 y 11).

Alcance leído: todo `backend/src` (app, routes, server, config, middlewares, utils, docs y los módulos auth, usuarios,
plataforma, panel, catálogo, reservas y clientes), `prisma/schema.prisma`, `prisma/seed.js`, `.env.example`,
`package.json`, los dos README, `.gitignore`, `jest.config.js`, `tests/setup`, `tests/helpers`. Revisión rápida de
`tests/unit/**`, de la colección Postman y su entorno, y (cuando T9 terminó, sin modificarlas) de
`tests/integration/{sistema,auth,usuarios,plataforma,limites,autorizacion}.test.js`.

Ejecutado aquí:

| Comprobación | Resultado |
|---|---|
| `node --check` en los 90 archivos de `src/` y en los 13 de `tests/integration/` | OK |
| `npx jest tests/unit` antes de corregir | 28 suites, 978 pruebas en verde (una era `test.failing`) |
| `npx jest tests/unit` después de corregir | **28 suites, 982 pruebas en verde**, sin `test.failing` |
| `grep` de la sección 4.7 (`X-Agencia-Id`, `devContext`, `DEV_CONTEXT`) en src, prisma y README | Vacío (solo aparece en las pruebas que verifican que esas cabeceras se ignoran) |
| Búsqueda de secretos literales en Postman (tokens `eyJ…`, hashes `$2a$`, contraseñas en bodies) | Ninguno: todas las contraseñas son `{{variables}}` y `password` del entorno es `secret` y vacía |
| Postman, README, seed y `.env.example` sin `JWT_SECRET` real | OK (`JWT_SECRET=` vacío en la plantilla) |

---

## 1. Hallazgos

Severidad: **Alta** (explotable o rompe un requisito), **Media** (debilidad real, con condiciones), **Baja**
(defensa en profundidad, documentación o caso raro), **Info** (para dejar constancia).

### Corregidos en esta revisión

| # | Sev. | Archivo:línea | Hallazgo | Corrección |
|---|---|---|---|---|
| C1 | Baja | `src/middlewares/authorize.js:10-14` | Defecto conocido: `roles.find(...)` devolvía `undefined` tanto si no había rol desconocido como si el desconocido *era* `undefined`, así que `authorize(ROLES.SUPER_ADMN)` (constante mal escrita) no fallaba al arrancar y la ruta quedaba denegando siempre en tiempo de petición. Falla cerrado (no abre acceso), pero contradice el contrato de 4.3 | Se usa `findIndex(...) !== -1`. En `tests/unit/middlewares/authorize.test.js:25-29` el `test.failing` pasa a ser un `it` normal |
| C2 | Baja | `src/middlewares/errorHandler.js:48-53` | D15 solo mapeaba `P2034`. Cuando el interbloqueo (MySQL 1213) o la espera de bloqueo agotada (1205) ocurren dentro de una consulta cruda (`bloquearAgencia`, `bloquearSalida`, `bloquearReserva`, `generarCodigo`: todas `$queryRaw … FOR UPDATE`), Prisma los informa como `P2010` con `meta.code`, que acababa en 500 | `P2010` con `meta.code` 1213 o 1205 → 409 `CONFLICTO_CONCURRENCIA`. Cualquier otro `P2010` sigue siendo 500 genérico. Tres pruebas nuevas en `tests/unit/middlewares/errorHandler.test.js` (incluye que el 500 no filtra el mensaje SQL). **A confirmar en el PC**: la forma exacta de `meta` (`{ code: '1213', message }`) no se puede verificar aquí sin motor de Prisma; si no coincide, el comportamiento es el de antes (500), no peor |

### Abiertos (no corregidos: de diseño o dudosos)

| # | Sev. | Archivo:línea | Hallazgo | Recomendación |
|---|---|---|---|---|
| A1 (RESUELTO, ver nota) | Media | `src/modules/usuarios/usuarios.service.js:87, 131` | Un ADMIN_AGENCIA puede fijar la contraseña de **cualquier** usuario de su agencia con `PUT /usuarios/:id { password }`, incluida la suya y la de otros ADMIN, sin conocer la actual. Con un token de admin robado se toma la cuenta de forma permanente (se esquiva el `passwordActual` de `PATCH /auth/password`, y `tokenVersion` sube, lo que además cierra la sesión del dueño legítimo). Es lo que define 2.5 del plan, por eso no se cambió | Rechazar `password` en `PUT /usuarios/:id` cuando `id === ctx.usuarioId` (409 `AUTOGESTION_NO_PERMITIDA`, que obliga a usar `/auth/password`) y valorar si un admin puede resetear la contraseña de otro admin |
| A2 | Baja | `src/modules/auth/auth.routes.js:23`, `auth.service.js:96-98` | `PATCH /auth/password` no tiene límite de intentos: quien tenga un token válido puede probar contraseñas actuales sin tope (cada intento cuesta un bcrypt, y el 422 confirma el acierto) | Añadir `crearLimitadorAuth()` a esa ruta (contador propio) o un límite por usuario |
| A3 | Baja | `src/modules/catalogo/paquetes.service.js:62-68` y `salidas.service.js:70-80` | Posible interbloqueo nuevo no listado en 4.6: la reactivación de un paquete toma X sobre la agencia y luego X sobre el paquete; un `POST /paquetes/:id/salidas` simultáneo toma S sobre el paquete (FK) y luego S sobre la agencia (FK). MySQL aborta uno; sale por `P2034` (o `P2010`, ver C2) → 409. Es raro (mismo paquete, misma agencia, mismo instante) | Aceptable con el 409. Si se quiere evitar: en la reactivación leer/actualizar el paquete antes de bloquear la agencia no sirve (rompe RN-05); lo simple es documentarlo junto al caso de pagos de 4.6 |
| A4 | Baja | `src/middlewares/errorHandler.js:60` | El 500 imprime `err` completo en consola. Un `PrismaClientValidationError` incluye en su mensaje los argumentos de la consulta, que pueden contener `passwordHash` (no la contraseña en claro: el hash se calcula antes). No llega al cliente, solo al log del servidor | Registrar `err.name`, `err.code` y la pila sin `err.message` para errores de Prisma, o filtrar `passwordHash` |
| A5 | Baja | `src/config/prisma.js:19-23` | Si una transacción no consigue conexión en `maxWait` (P2028) o vence `timeout`, el usuario ve un 500 | Mapear `P2028` a 409 `CONFLICTO_CONCURRENCIA` o 503 si las pruebas de concurrencia del PC lo muestran |
| A6 | Baja | `src/docs/paths/auth.js:6` | En `POST /auth/login` el `email` se documenta con `format: email`, pero el Zod del login (`auth.schemas.js:14`) acepta cualquier texto (a propósito, para no revelar la política). El documento es más estricto que la API; un cliente generado podría rechazar en local lo que el servidor aceptaría | Usar en login un `EMAIL` sin `format` |
| A7 | Baja | `.env.example:7` | `SEED_PASSWORD=CambiarEsto123` cumple la política, así que un `.env` copiado sin editar siembra usuarios con una contraseña conocida. Solo afecta a desarrollo (el seed se niega a correr en `production`) | Dejarlo vacío como `JWT_SECRET` o rechazar ese valor en el seed |
| A8 | Info | `src/modules/auth/passwords.js:10`, `auth.service.js:49` | Igualdad de tiempos del login: el hash ficticio usa el `BCRYPT_ROUNDS` actual; si los hashes guardados se generaron con otro costo (p. ej. seed con 10 y servidor con 12), la diferencia de tiempo revela si el email existe | Mantener `BCRYPT_ROUNDS` estable o rehashear al cambiarlo |
| A9 | Info | `src/routes.js:15-25` | Orden efectivo `authenticate → tenant → subscription → authorize`: un AGENTE que intenta `POST /usuarios` con la suscripción vencida recibe 403 `SUSCRIPCION_NO_VIGENTE` en lugar de `FORBIDDEN`. Ya está en Discrepancias 5 | Ninguna |
| A10 | Info | `src/middlewares/rateLimit.js` | Contadores en memoria y por IP; sin `trust proxy`. Ya está en riesgos (11) | Ninguna para despliegue local |

No se encontró ningún hallazgo Alto.

> **A1 — RESUELTO.** Decisión del usuario: (1) cambiar la **propia** contraseña por `PUT /usuarios/:id` exige `passwordActual`, verificada con bcrypt contra el hash guardado (falta o incorrecta → 422 `passwordActual`, tras el 404); (2) cambiar la de **otro** usuario de la agencia se permite sin `passwordActual` (enviarla → 422), la respuesta 200 lleva `meta.aviso` («Se cambió la contraseña de otro usuario; sus sesiones activas se cerraron.») y el controller deja un log de auditoría sin datos sensibles (`usuarioId`, `afectadoId`, `agenciaId`); (3) `passwordActual` sin `password` → 422 (refine de Zod); (4) `tokenVersion` sin cambios: la propia por PUT cierra la sesión sin token nuevo (para conservarla, `PATCH /auth/password`, documentado en OpenAPI). Código: `usuarios.{schemas,service,controller}.js`; pruebas unitarias y de integración actualizadas.

---

## 2. Checklist de la sección 10

JWT y sesión
- [x] `jwt.verify` con `algorithms: ['HS256']`, `issuer` y `audience` fijos (`tokens.js:36`); además exige `exp`/`iat`, `sub` numérico ≤ INT4, rol válido y coherencia `agenciaId`/rol. `jwt.decode` solo se usa en `firmarToken` para calcular `expiraEn`, nunca para autorizar.
- [x] El token solo se lee de `Authorization: Bearer` con la regex de 4.2 (`authenticate.js:9`); ni query, ni cookie, ni `X-*`.
- [x] `JWT_SECRET` obligatorio, ≥ 32, rechaza textos de ejemplo y caracteres repetidos; los mensajes no incluyen el valor (`env.js:28-39`). No aparece en el repositorio, el seed, los README ni Postman.
- [x] `JWT_EXPIRES_IN` con unidad obligatoria (`env.js:43-47`); vencido → 401 "El token ha expirado".
- [x] `authenticate` consulta la BD en cada petición (cliente base, `select` mínimo) y da 401 si el usuario no existe, está inactivo, `tv`, `rol` o `agenciaId` difieren.
- [x] `tokenVersion` sube con contraseña (`auth.service.js:103`, `usuarios.service.js:134-136`), cambio de rol y desactivación; `cambiarPassword` devuelve un token nuevo.

Contraseñas y login
- [x] bcryptjs con `BCRYPT_ROUNDS` (4..15, ≥ 10 en producción). Nunca se guarda ni devuelve la contraseña en claro; el hash se calcula fuera de las transacciones.
- [x] `passwordHash`/`tokenVersion` no salen en ninguna respuesta: login y perfil copian solo los campos de `USUARIO_PUBLICO`; usuarios, registro y alta de agencia usan `select: USUARIO_PUBLICO`; reservas usan `creadaPor: { id, nombre }`; los pagos solo llevan `registradoPorId`. Búsqueda de `include` de usuario completo: ninguno.
- [x] Login: mismo 401/código/mensaje para email inexistente y contraseña incorrecta; `bcrypt.compare` siempre (hash ficticio); email con trim y minúsculas. Ver A8.
- [x] Política de 72 bytes en `passwordSchema`; el login solo exige `min(1).max(72)`.
- [x] Límite de intentos en login y registro (una instancia por ruta), 429 `DEMASIADAS_SOLICITUDES` con el formato estándar. Ver A2 para `/auth/password`.

Autorización y multi-tenant
- [x] Cada ruta de la matriz tiene `authorize` con los roles de la sección 3 (comparado a mano ruta por ruta y por `autorizacion.matriz.test.js`).
- [x] Ningún `router.use(middleware)` en routers montados en `/` (paquetes, salidas, reservas, pagos, suscripciones). Los únicos `router.use` están en `routes.js` y en `usuarios.routes.js` (montado en `/usuarios`, permitido).
- [x] SUPER_ADMIN → 403 en todas las rutas de agencia (`tenant`, también en rutas inexistentes bajo esos prefijos). Todas las rutas de los routers montados en `/` empiezan por un prefijo de `RUTAS_AGENCIA`, así que ninguna se salta `tenant`.
- [x] Usuarios de agencia → 403 en planes, agencias, suscripciones y panel/plataforma.
- [x] `agenciaId` sale solo de `req.auth` validado contra la BD. Los servicios de plataforma reciben el id de la agencia por URL, pero solo los alcanza el SUPER_ADMIN (es su función).
- [x] IDOR: `Usuario` está en `MODELOS_TENANT`; `GET/PUT /usuarios/:id` de otra agencia o del SUPER_ADMIN → 404. Clientes, salidas, reservas y pagos filtran por agencia también en los `FOR UPDATE` crudos (`AND agenciaId = ?`).
- [x] Mass assignment: todos los bodies nuevos son `.strict()`; `rol: 'SUPER_ADMIN'`, `agenciaId`, `passwordHash`, `tokenVersion` y `activo` (en el alta) dan 422; el servicio de usuarios usa además una lista blanca de campos.
- [x] Un ADMIN no puede crear un SUPER_ADMIN ni mover usuarios de agencia (Zod + `exigirRolAsignable` + `sinAgencia` en la extensión tenant). Ver A1 (contraseñas).
- [x] RN-18 intacta: el AGENTE solo ve sus reservas (404) y completar da 403 después del 404 (`reservas.service.js:225-228`).

RN-04 y RN-05
- [x] GET/HEAD/OPTIONS siempre pasan sin consultar la BD; escrituras con agencia inactiva → 403 `AGENCIA_INACTIVA` (falla cerrado si la agencia no se pudo leer) y sin vigente → 403 `SUSCRIPCION_NO_VIGENTE`; `fechaFin = hoy` es vigente. La regla es la misma en `subscription`, `/auth/me` (`soloLectura`), `/mi-agencia` y el panel de plataforma (`whereVigente`/`esVigente`).
- [x] `PATCH /auth/password` no pasa por `subscription`.
- [x] RN-05 dentro de la transacción y después de `bloquearAgencia` en usuarios (crear y reactivar), paquetes (crear activo y reactivar) y reservas; en `reservas.crear` el orden salida → agencia se conserva (`reservas.service.js:133-150`); `null` = ilimitado; las canceladas cuentan en `reservasMes` y el conteo se hace tras el bloqueo con READ COMMITTED.
- [x] A lo sumo una ACTIVA por agencia: registro/alta (agencia nueva, una sola), renovación y reactivación bajo `FOR UPDATE` de la agencia; el seed lo autocomprueba. No hay restricción en BD (aceptable: todos los caminos pasan por el bloqueo).
- [x] RN-02: email único en la plataforma; la comprobación previa usa el cliente base y la carrera la cierra `P2002` → `EMAIL_DUPLICADO`.
- [x] RN-19 (2.ª parte): `AUTOGESTION_NO_PERMITIDA` y `ULTIMO_ADMIN` bajo el bloqueo de la agencia (dos admins que se degradan a la vez quedan serializados y el segundo recibe `ULTIMO_ADMIN`).

Errores, configuración y documentación
- [x] El 500 responde un mensaje genérico; el body nunca se registra. Ver A4.
- [x] `P2002` mapeado por token (`EMAIL_DUPLICADO`, `RUC_DUPLICADO`, `PLAN_DUPLICADO`, `DUPLICADO` para clientes y códigos); `P2034` → 409 y ahora también `P2010` 1213/1205 (C2).
- [x] `helmet` activo (Swagger UI montado antes y sin CSP), `x-powered-by` desactivado, CORS solo para `CORS_ORIGIN`, JSON ≤ 100 kb.
- [x] `devContext` y `DEV_CONTEXT_ENABLED` eliminados.
- [x] OpenAPI 3.0.3 válido (prueba unitaria con swagger-parser): 47 operaciones = las 44 filas de la matriz + login, register-agencia y health; `bearerAuth` global y `security: []` en las públicas. Códigos y roles de cada operación contrastados con routes y servicios: coinciden (único desajuste: A6). `/api-docs` y `/api-docs.json` no se documentan dentro del propio spec (lo prevé la sección 6).
- [x] Postman sin secretos y con test de status en cada petición (prueba unitaria en verde).
- [x] El seed no imprime contraseña, hashes ni `JWT_SECRET`; se niega a correr en `production`; autocomprobación con 6 usuarios, 3 ACTIVA y Selva vencida ayer.

## 3. Riesgos de la sección 11

| Riesgo | Estado tras la revisión |
|---|---|
| Sin MySQL ni Prisma aquí | Sigue: integración, seed, migración y C2 se verifican en el PC (lista de abajo) |
| Migración `auth_token_version` | El README la indica (`backend/README.md:97`) con la advertencia de `db:reset` |
| `extendedWhereUnique` en `Usuario` | Mismo mecanismo que la Fase 2; cubierto por `usuarios.test.js` |
| `P2002.meta.target` como nombre de índice | El mapeo trabaja con texto y tokens; comprobado contra los nombres de índice de MySQL del esquema (`usuarios_email_key`, `agencias_ruc_key`, `planes_nombre_key`, `clientes_agenciaId_documento_key`, `reservas_agenciaId_codigo_key`) |
| Interbloqueos | Orden de 4.6 respetado; se añade el caso A3 y la cobertura de C2 |
| Helmet y Swagger UI | Orden correcto en `app.js:21-24`; falta la revisión visual |
| Rate limit en memoria | Documentado en `rateLimit.js` y README |
| `PLAN_REGISTRO` con tilde | Valor por defecto en código; el README pide UTF-8 |
| Lockfile | El usuario versiona su `package-lock.json` |
| Zona horaria | `hoyISO()` en `TZ_NEGOCIO` en todos los cálculos de vigencia |
| Cobertura 70 % | Solo medible con `npm run test:cov` en el PC |

## 4. Pruebas de integración de T9 (revisadas sin modificar)

- Existen los seis archivos de 7.4 y todos pasan `node --check`.
- Limpieza: `sistema`, `auth`, `usuarios`, `plataforma` y `limites` hacen `limpiarBD()` + `crearEscenario()` en un `beforeEach` de nivel superior (cubre todos sus `describe`); `autorizacion` lo hace en el `beforeAll` de cada `describe`, lo cual es válido porque sus peticiones permitidas usan id `999999` y bodies vacíos (404/422) y además compara una "foto" de la BD para comprobar que las denegadas no escriben. Todos cierran Prisma en `afterAll`.
- Ids fijos: no hay rutas con ids literales dependientes del orden de inserción; los `planId: 1` / `agenciaId: 1` que aparecen están en casos de 403 o de 422 (campo extra o validación), donde el id no influye.
- Matriz: `autorizacion.test.js` recorre las 44 filas de `tests/helpers/matriz.js` sin token, con token basura y con los tres roles reales.

## 5. Verificación que debe ejecutar el usuario en su PC (Windows + MySQL)

Desde `viajagest/backend`:

1. Añadir `JWT_SECRET` (≥ 32 caracteres aleatorios) a `.env` y a `.env.test`; en `.env.test`, `BCRYPT_ROUNDS=4` y `AUTH_RATE_LIMIT_MAX=1000`. Guardar ambos en UTF-8.
2. `npm install` (y versionar el `package-lock.json` resultante).
3. `npx prisma migrate dev --name auth_token_version` (si pide reset en desarrollo: `npm run db:reset`).
4. `npm run db:seed` **dos veces** (debe terminar con "Autocomprobación OK" ambas veces y la tabla de 6 usuarios, sin contraseñas ni hashes).
5. `npm run test:unit` (982 pruebas en verde esperadas).
6. `npm test` y `npm run test:cov` (umbral 70 % en `src/modules/**/*.service.js`). Devolver la salida completa de ambos.
7. Prestar atención en particular a: `concurrencia.test.js` y la parte concurrente de `limites.test.js` (si aparece algún 500 en lugar de 409, copiar el error de consola: confirma o descarta C2 y A5); `usuarios.test.js` (extensión tenant sobre `Usuario`); `aislamiento.test.js` de la Fase 2.
8. `npm run dev` y abrir `http://localhost:3000/api-docs`: Swagger UI carga sin errores de CSP en la consola del navegador, "Authorize" con un token de login funciona y las públicas no piden token. `GET /api-docs.json` responde el JSON.
9. Postman: importar colección y entorno, rellenar `password` con el `SEED_PASSWORD`, `npm run db:seed` y ejecutar el Runner en orden (o `npx newman run postman/ViajaGest.postman_collection.json -e postman/ViajaGest.local.postman_environment.json --env-var password=...`). Todas las aserciones en verde.
10. Comprobaciones manuales rápidas: arrancar con `JWT_SECRET` vacío → el servidor no arranca y el mensaje no muestra el valor; 11 logins fallidos seguidos desde la misma IP → el 11.º da 429.

## 6. Archivos modificados en esta revisión

- `backend/src/middlewares/authorize.js` (C1)
- `backend/tests/unit/middlewares/authorize.test.js` (C1: se quita `test.failing`)
- `backend/src/middlewares/errorHandler.js` (C2)
- `backend/tests/unit/middlewares/errorHandler.test.js` (C2: 4 casos nuevos: 3 de interbloqueo y 1 de otro `P2010`)
- `docs/revision-fase-3.md` (este informe)
