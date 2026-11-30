# Revisión de la Fase 4 · Frontend React de ViajaGest

Revisión del orquestador sobre la unión de los lotes 0, 1, 2, 3, H1 y H2 (copia de trabajo `/home/claude/vg-frontend`),
siguiendo la checklist de la sección 9 del plan y contrastando con el código real del backend
(`backend/src`: `routes.js`, esquemas Zod, servicios, controladores, `utils/zodComun.js`, middlewares).

## Resumen

- **Contratos HTTP correctos.** Las 46 funciones de `src/services/` coinciden en método, ruta, query y cuerpo
  con las rutas y los esquemas Zod estrictos. Los cuerpos se arman en las páginas y modales, y en todos ellos:
  no se envían `id`, `createdAt` ni campos de confirmación; los pasajeros van sin `id` ni `clave`; los enteros
  van como number y los montos como string; los opcionales vacíos se omiten al crear y van como `null` al editar
  donde el esquema lo admite; crear plan envía siempre los tres límites. No se encontró ningún campo de más.
- **DTO.** Todos los campos que leen las páginas existen en los DTO reales: reservas lista/detalle, salidas con
  `cupoOcupado`/`cupoDisponible` y el `paquete` embebido, pagos `{ pagos, total, pagado, saldo }`, Mi agencia,
  panel, agencias con `suscripcionActual` y usuarios. No hay nombres de campo inventados. El detalle de reserva no
  muestra la fecha de regreso porque el DTO no la trae, y es correcto que no la muestre.
- **Roles.** La matriz 4.4 se cumple en `permisos.js`, `menu.js` y `AppRoutes.jsx` y en los botones. Todas las
  acciones de escritura de agencia llevan `escritura`. Las capturas con el rol AGENTE lo confirman: no aparecen
  «Eliminar» en clientes, la escritura de catálogo, «Completar» ni «Creada por». El SUPER_ADMIN termina en `/sin-permiso`.
- **Errores, estados y seguridad.** No hay problemas de fondo en el 401, el 403 de suscripción, los 409 y 422 ni el
  429. Los estados de carga, vacío y error, los filtros en la URL y el AbortController están bien. No quedan
  `console.log`, datos simulados, `dangerouslySetInnerHTML` ni secretos.
- Se corrigieron **10 hallazgos**: 0 de severidad alta, 3 media y 7 baja. Hay además 6 notas informativas.
  Estado final: `npm run build` ✓, `npm run lint` ✓ (0 avisos) y `npm test` ✓ (129 pruebas: las 128 de antes
  más una nueva).

## Hallazgos

| # | Severidad | Archivo | Qué era | Corregido |
|---|---|---|---|---|
| 1 | Media | `components/ui/SearchInput.css` | La lupa se dibujaba encima del texto de los buscadores (en Clientes, Reservas, el asistente, etc.). El relleno izquierdo de `.vg-busqueda__campo` quedaba anulado por `.vg-control` de `Field.css`, que se carga después y tiene la misma especificidad. | Sí: selector más específico y `z-index` en la lupa. |
| 2 | Media | `components/ui/DataTable.css`, `pages/reservas/ReservasPage.jsx`, `reservas.css` | La tabla de Reservas a 1280 px se estrechaba hasta dejar una palabra por línea (cliente y paquete en 4 líneas, fecha en 3) y aun así se desbordaba. | Sí: montos sin salto de línea, celdas dobles con un ancho mínimo de 10rem en escritorio (la tabla pasa a desplazarse en horizontal, como ya estaba previsto) y la fecha «Creada» sin corte. |
| 3 | Media | `hooks/useFormulario.js` | `aplicarErrorApi` devolvía `null` en un 422 cuyos campos no existen en el formulario (por ejemplo `activo`). El error no se veía en ningún sitio y el envío parecía no hacer nada. | Sí: esos campos van al `Alert` general. Se añadió una prueba. |
| 4 | Baja | `hooks/usePaginatedList.js` | Un `?limit=` mayor que 100 escrito a mano en la URL producía un 422 (el backend acepta de 1 a 100). | Sí: se limita a 100. |
| 5 | Baja | `pages/reservas/ReservasPage.jsx` | Un `?clienteId=` o `?salidaId=` no numérico en la URL producía un 422 y la lista mostraba un error. | Sí: los ids que no son válidos se descartan antes de pedir. |
| 6 | Baja | `styles/tokens.css`, `Modal.css`, `DataTable.css`, `layout.css` | Tres colores `rgba()` sueltos fuera de `tokens.css` (velos del modal, del menú móvil y de la recarga de tabla), en contra de la regla 1.3/9.7. | Sí: tokens nuevos `--vg-velo-oscuro` y `--vg-velo-claro`. |
| 7 | Baja | `styles/layout.css` | Al cambiar de ruta, el foco programático sobre `<main>` pintaba el anillo de `:focus-visible` como una línea sobre todo el contenido. | Sí: `.vg-contenido:focus-visible` sin anillo (el enlace «Saltar al contenido» sigue teniendo foco visible). |
| 8 | Baja | `styles/layout.css` | En móviles de menos de 480 px el nombre del usuario se partía en 3 líneas y la agencia quedaba reducida a «Inka T…». | Sí: por debajo de 480 px se oculta el bloque de usuario de la barra superior. Sigue disponible en Mi perfil. |
| 9 | Baja | `pages/miAgencia/MiAgenciaPage.jsx`, `ConsumoPlan.jsx` | Concordancia: decía «Quedan 1 día» y «quedan 1». | Sí: ahora dice «Queda 1 día» y «queda 1». |
| 10 | Baja | `pages/sistema/SinPermisoPage.jsx` | Al SUPER_ADMIN le pedía «pide al administrador de tu agencia», pero ese rol no tiene agencia. | Sí: muestra un texto propio para el SUPER_ADMIN. |
| 11 | Info | `routes/permisos.js` y `AppRoutes.jsx` | Se verificó la matriz 4.4 completa (19 rutas privadas, 3 menús y todas las acciones con `puede`). | Sin cambios. |
| 12 | Info | `SalidasTabla.jsx` y el asistente | Se ofrece «Reservar» en una salida ABIERTA cuyo paquete está inactivo, y la precarga por `?salidaId=` admite salidas pasadas. El backend responde `SALIDA_NO_DISPONIBLE`, o crea la reserva si la salida ya pasó porque no valida la fecha. Lo primero se maneja con el 409. | Sin cambios (es una decisión del plan, en la sección 10). |
| 13 | Info | `NuevaReservaPage.jsx`, `EditarReservaPage.jsx` | Para el AGENTE la miga de pan dice «Reservas» en lugar de «Mis reservas». Es cosmético. | No. |
| 14 | Info | `Button.jsx` | `{...resto}` va después de `aria-describedby`: un `aria-describedby` que pase quien llama sustituiría al del banner de solo lectura. Hoy no ocurre en ningún botón con `escritura`. | No. |
| 15 | Info | `api/cliente.js`, CORS | El backend permite solo `CORS_ORIGIN=http://localhost:5173`. Con `npm run preview` (puerto 4173) todas las peticiones fallarían por CORS. | No (es un tema de documentación: hay que usar `npm run dev` o ajustar `CORS_ORIGIN`). |
| 16 | Info | `utils/validacion.js` y los buscadores | Los textos de búsqueda de más de 100 caracteres (o de más de 20 en el código de reserva) se recortan en Clientes y Reservas, pero no en Agencias ni en el asistente. Un texto así de largo daría 422, lo que en la práctica es improbable. | No. |

## Verificación por punto de la checklist (sección 9)

1. **Contratos.** Correctos. Se comprobó cada servicio frente a `*.routes.js` y `*.schemas.js`, y el armado del
   cuerpo en `ClienteFormModal`, `PaqueteFormModal`, `SalidaFormModal`, `NuevaReservaPage`, `EditarReservaPage`
   y `pasajeros.js`, `PagoFormModal`, `UsuarioFormModal`, `PlanFormModal`, `AgenciaNuevaPage`, `AgenciaFormModal`,
   `SuscripcionesSeccion`, `RegistroPage` y `PerfilPage`.
2. **Respuestas.** Correctas. También se contrastaron los `details` de los 409 con los que usa `api/errores.js`:
   `CUPO_INSUFICIENTE { disponibles, solicitados }`, `ADELANTO_INSUFICIENTE { adelantoMinimo, pagado }`,
   `PAGO_EXCEDE_TOTAL/SALDO_PENDIENTE { saldo }`, `TOTAL_MENOR_PAGADO { total, pagado }`,
   `CUPO_MENOR_OCUPADOS { ocupados }` y `LIMITE_PLAN { recurso, limite, usados }`. El código del documento
   duplicado de cliente es `DUPLICADO`, porque el índice no contiene «email» ni «ruc» (`errorHandler`). Las
   fechas de pago se guardan al inicio del día en Lima, así que `formatearFechaHora` muestra el día correcto.
3. **Roles.** Correctos (ver el resumen y las capturas).
4. **Errores.** El 401 cierra la sesión salvo en `/auth/login`. El 403 `SUSCRIPCION_NO_VIGENTE` o
   `AGENCIA_INACTIVA` activa el banner. Los 409 tienen sus mensajes y su campo o acción alternativa. Los 422
   anidados (`pasajeros.0.documento`) llevan al paso 3 del asistente. El 429 y el error de red tienen sus
   mensajes. Se corrigió el caso de un 422 sobre un campo oculto (hallazgo 3).
5. **Estados.** Cada lista usa `ListaEstado`, con carga, vacío con y sin filtros, error y reintento. Los
   detalles tienen skeleton, ErrorState y su caso 404. Los filtros van en la URL y hay AbortController en
   `useFetch`.
6. **Accesibilidad.** Etiquetas, `aria-invalid`, foco en el primer error, foco al cambiar de paso,
   `aria-current`, tablas que pasan a tarjetas en móvil (verificado en una captura de 390 px) y
   `prefers-reduced-motion` en todas las animaciones.
7. **Diseño.** La franja awayu aparece solo en el menú y en la tarjeta pública. No quedan colores fuera de los
   tokens (hallazgo 6). La fuente se carga en `index.html`. No hay `→` ni MAYÚSCULAS sostenidas.
8. **Sin datos simulados.** La búsqueda de `mock|fake|dummy|faker|lorem|ejemplo` fuera de las pruebas solo
   encuentra textos de ayuda («por ejemplo…»). No hay arrays de entidades.
9. **Seguridad.** `.env` está ignorado y hay un `.env.example`. El token se guarda solo en `sessionStorage`. No
   hay `dangerouslySetInnerHTML`, contraseñas ni `console.log`.
10. **Build.** Pasan build, lint (0 avisos) y las pruebas. Las rutas se cargan con lazy (bundle principal de
    259 kB, 88 kB comprimido).

**Prueba visual.** Se hizo con Chrome headless sobre el build y un servidor falso mínimo en `/tmp` (fuera del
repositorio). Se capturaron Login, Panel (en escritorio y a 390 px), Reservas, Salidas, Mi agencia, el asistente
de nueva reserva, el detalle de reserva como ADMIN y como AGENTE en solo lectura, Clientes en móvil en solo
lectura, el panel de plataforma y `/clientes` como SUPER_ADMIN (lleva a sin permiso). Los defectos visuales que
se vieron son los hallazgos 1, 2, 7, 8 y 9, ya corregidos.

## Lo que no se pudo verificar

- **Integración real con el backend.** Aquí no hay MySQL ni el backend en ejecución. Los contratos se
  verificaron leyendo el código, no con peticiones reales.
- Archivos del backend que no están en el material: `usuarios.controller` (y con él, si `PUT /usuarios/:id`
  envía `meta.aviso`; el frontend lo tolera si falta), `utils/fechas` y `utils/vigencia` (cálculo de `vigente`),
  `middlewares/{authorize,tenant}` y `modules/auth/tokens` (formato exacto de `expiraEn`).
- La serialización de los Decimal grandes o con exponente, que no se espera con montos de hasta 99,999,999.99.
- El comportamiento del límite de intentos (429) con IPs reales.

## Pruebas manuales sugeridas (con los usuarios del seed)

Todos los usuarios usan la contraseña de `SEED_PASSWORD` del `.env` del backend. Levanta el frontend con
`npm run dev` (puerto 5173, que es el que permite CORS). Ojo: el login admite 10 intentos por IP cada 15 minutos.

**superadmin@viajagest.pe (SUPER_ADMIN)**
1. Tras el login entra a `/plataforma`; la barra superior dice «Plataforma ViajaGest» y no hay banner.
2. Abre `/clientes` a mano: debe ir a «Sin acceso» con el texto propio de este rol.
3. En Planes, crea un plan con un límite «Ilimitado» y otro numérico. Edítalo cambiando solo el precio. Intenta
   eliminar un plan en uso: debe ofrecer «Desactivar plan».
4. En Agencias, crea una agencia nueva: debe llevar al detalle. Prueba con un RUC duplicado: el error debe
   marcar el campo RUC.
5. En el detalle de Andes Travel: suspende y reactiva la suscripción; asigna o renueva un plan y comprueba que
   la anterior pasa a «Vencida»; edita el teléfono, vacíalo y verifica que queda «—».

**admin@andestravel.pe (ADMIN_AGENCIA, suscripción vigente)**
1. El menú muestra 8 ítems. El panel tiene las cifras del mes y las salidas con pocos cupos.
2. En Clientes: crea uno con DNI de 7 dígitos (error en el cliente), luego uno válido; repite el documento
   (error en el campo); elimina un cliente con reservas (debe ofrecer «Desactivar cliente»).
3. En Paquetes y Salidas: crea un paquete y una salida; baja el cupo de una salida por debajo de los ocupados
   (error en «Cupo total»); cierra y vuelve a abrir una salida.
4. Nueva reserva desde un cliente: añade dos pasajeros con el mismo documento (aviso de documento repetido),
   corrígelo y créala. En el detalle: registra un pago menor que el adelanto (Confirmar sigue deshabilitado);
   «Pagar adelanto»; confirma; «Pagar saldo»; completa.
5. Edita una reserva pendiente quitando un pasajero; vacía las observaciones.
6. En Usuarios: crea un agente; intenta cambiarte tu propio rol (el campo está bloqueado); desactiva y vuelve a
   activar al agente. En Mi perfil, cambia la contraseña: la sesión sigue abierta.
7. En Mi agencia: revisa las tres barras de consumo y los días que quedan.

**agente@andestravel.pe (AGENTE)**
1. El menú tiene 6 ítems y dice «Mis reservas». En la lista y el detalle no aparece «Creada por».
2. En Clientes no aparece «Eliminar». En Paquetes y Salidas no hay botones de crear, editar ni eliminar, pero sí
   «Reservar».
3. En una reserva confirmada con saldo 0 no aparece «Completar reserva».
4. Abre `/usuarios` y `/mi-agencia` a mano: deben ir a «Sin acceso».
5. Con agente2@andestravel.pe, abre la URL de una reserva creada por el primer agente: debe decir «Reserva no
   encontrada».

**admin@selvaexpediciones.pe (suscripción vencida)**
1. Al entrar aparece el banner de modo consulta con el enlace «Ver Mi agencia». Los botones de escritura están
   deshabilitados y muestran su explicación al pasar el ratón.
2. Mi perfil: el cambio de contraseña debe funcionar aunque la agencia esté en modo consulta.

**admin@costatours.pe (aislamiento)**
1. Abre la URL de un cliente o una reserva de Andes Travel: debe responder «no encontrado».

**Sesión**
1. Cierra la pestaña y abre otra: pide login (el token vive en `sessionStorage`).
2. Con una sesión abierta, cambia la contraseña de ese usuario desde otro navegador: la siguiente acción debe
   cerrar la sesión con el aviso correspondiente.

## Archivos modificados en esta revisión

`src/styles/tokens.css`, `src/styles/layout.css`, `src/components/ui/DataTable.css`,
`src/components/ui/Modal.css`, `src/components/ui/SearchInput.css`, `src/hooks/usePaginatedList.js`,
`src/hooks/useFormulario.js`, `src/hooks/useFormulario.test.jsx`, `src/pages/reservas/ReservasPage.jsx`,
`src/pages/reservas/reservas.css`, `src/pages/miAgencia/MiAgenciaPage.jsx`, `src/pages/miAgencia/ConsumoPlan.jsx`,
`src/pages/sistema/SinPermisoPage.jsx`. Están sincronizados en `outputs/viajagest/frontend`.
