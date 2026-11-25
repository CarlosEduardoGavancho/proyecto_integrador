# Documentación

Material de análisis y diseño del proyecto (Fases 1 y 2).

| Documento | Contenido |
|---|---|
| Informe del Hito 1 | Requerimientos, modelo de datos, diagrama ER, arquitectura, estructura tecnológica y repositorio |
| Propuesta del proyecto | Problema, objetivos, alcance y plan de trabajo, en el formato del docente |
| Documento de diseño técnico | Requerimientos con prioridad, reglas de negocio, roles, diagramas y tabla de endpoints |
| `backend/prisma/schema.prisma` | Modelo de datos vigente (MySQL) |

Si exportas los documentos a PDF o Word, guárdalos en esta carpeta, por ejemplo `docs/informe-hito-1.pdf`.

## Cambio respecto de la propuesta

La base de datos pasó de PostgreSQL a MySQL 8 (o MariaDB 10.5 o superior) porque el equipo trabaja con MySQL
en sus equipos y el curso permite ambos motores. La propuesta y el diseño técnico mencionan PostgreSQL; el
informe del Hito 1 y el esquema de Prisma reflejan el cambio. Al ser Prisma el único acceso a datos, el
resto del diseño no cambia.
