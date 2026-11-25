# ViajaGest · Frontend

Aplicación React (JavaScript) que consume la API REST del backend. Todavía no está construida: esta carpeta
solo deja preparada la estructura.

## Plan

- React con JavaScript y Axios para consumir la API (`http://localhost:3000/api/v1`).
- Una página de inicio de sesión y menús por rol (SUPER_ADMIN, ADMIN_AGENCIA y AGENTE) a partir de la Fase 3.
- Pantallas de clientes, paquetes y salidas, reservas con pasajeros, pagos y panel de resumen.
- Estados de carga, éxito, error y vacío en cada pantalla.

## Estructura prevista

```text
src/
├── api/          cliente Axios (URL base e interceptor que adjunta el JWT)
├── services/     una función por endpoint de la API
├── context/      AuthContext con el usuario y su rol
├── pages/        una página por pantalla
├── components/   tablas, formularios, avisos y otros componentes compartidos
└── routes/       rutas y protección por rol
```

El origen del frontend en desarrollo es `http://localhost:5173` (valor de `CORS_ORIGIN` en el backend).
La URL de la API irá en una variable de entorno del frontend, con una plantilla `.env.example`.
