# Plan de implementación: Roles y permisos

**Rama**: `feature/001-roles-permisos` | **Fecha**: 2026-11-27 | **Spec**: [spec.md](spec.md)
**Entrada**: Spec clarificada el 2026-11-27 (ver sección *Aclaraciones* de la spec).

## Resumen

API REST para administrar roles y su asignación de permisos `modulo.accion` (HU-01 a HU-10), más los dos middlewares transversales de seguridad que usarán todas las specs:
- `autenticar`: verifica el JWT y lee el usuario y sus permisos desde la BD en cada petición.
- `autorizar('<modulo>.<accion>')`: deniega por defecto con 403.

Incluye:
- La migración del catálogo de permisos al modelo de la spec.
- El bloqueo optimista con `ROL.updated_at`.
- La refactorización por capas de la lógica previa de `services/rol.js` y `services/permiso.js`: el SQL pasa a `models/`.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje / versión** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias principales** | express 5, mysql2/promise (sin ORM), jsonwebtoken, helmet, cors, morgan, dotenv |
| **Almacenamiento** | MySQL 8 (InnoDB, utf8mb4); tablas ROL, PERMISO, ROL_PERMISO y USUARIO (lectura y cambio de estado) |
| **Pruebas** | Jest + Supertest. **Unitarias** de servicios con modelos simulados (`jest.mock`) para cada RN. **Integración** contra `dentalcare_test`, recreada con `schema.sql` + `seed.sql` |
| **Plataforma** | Servidor Node.js (Windows/Linux), monolito |
| **Tipo de proyecto** | Web: backend API REST (este plan) + frontend vanilla (pantallas a cargo del equipo de frontend) |
| **Rendimiento** | Listado paginado de roles en < 300 ms con la semilla; autorización con 2 consultas por PK por petición |
| **Restricciones** | Sobre C3 en el 100 % de las respuestas; SQL parametrizado; denegación por defecto; operaciones de varias tablas en una transacción |
| **Alcance** | 11 endpoints, 2 middlewares, 3 tablas propias + 1 compartida, 52 permisos semilla |

## Constitution Check

*Compuerta: debe pasar antes de la fase 0 y se revisa de nuevo después del diseño de la fase 1.*

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Spec clarificada con el PO; reglas solo de la spec (RN-01..03). El riesgo de bloqueo del ADMINISTRADOR se escala al PO y no se inventa la regla. Trazabilidad HU/RF/RN/FR en las tareas y las pruebas. | ✅ |
| **II. Monolito por capas + REST** | `routes → controllers → services → models` (models = SQL); `/api/v1/roles` en plural; `PATCH /:id/estado`; POST → 201; DELETE → 200 con `{eliminado:true}` (v1.0.1); sobre C3; paginación `page/limit/q/estado`; eliminación física solo de un rol sin usuarios y de ROL_PERMISO (tabla intermedia). | ✅ con 1 excepción (ver *Complexity Tracking*: `GET /permisos` sin paginar) |
| **III. Seguridad** | JWT Bearer y permiso declarado por endpoint (`autorizar`); 401/403 en el sobre C3; helmet y CORS por `CORS_ORIGIN`; SQL parametrizado; validación en el servidor. | ✅ con 1 excepción (validador propio, ver *Complexity Tracking*) |
| **IV. Integridad** | Sin ORM; snake_case; FK con CASCADE solo en la tabla intermedia; UNIQUE en `nombre_rol`, `PERMISO.nombre` y `(modulo, accion)`; `created_at`/`updated_at`; crear, editar, inactivar y reemplazar permisos se hacen en una transacción; cada RN con prueba de éxito y de rechazo. | ✅ |
| **V. Frontend vanilla** | Fuera del alcance de este plan (pantallas del equipo de frontend); el contrato expone lo que necesitan: `totalUsuariosActivos`, `updatedAt`, grupos por módulo. | N/A |
| **VI. Pruebas** | Cada escenario de aceptación tiene prueba con caso de éxito y de error; `seed.sql` con al menos 5 roles y al menos 1 usuario por rol; pruebas antes de la implementación en `tasks.md`. | ✅ |
| **VII. Simplicidad** | Ninguna dependencia nueva fuera de la lista permitida; sin abstracciones extra (el modelo recibe un ejecutor `db`/`tx`). | ✅ |

**Resultado**: APROBADO con 2 excepciones justificadas. Revisado después del diseño: sin cambios.

## Estructura del proyecto

### Documentación (esta spec)

```
specs/001-roles-permisos/
├── spec.md                     # Spec clarificada
├── plan.md                     # Este archivo
├── research.md                 # Phase 0: decisiones R-01..R-09
├── data-model.md               # Phase 1: tablas, validaciones, semilla
├── contracts/
│   └── roles-permisos.api.md   # Phase 1: contrato REST
├── quickstart.md               # Phase 1: cómo levantar y verificar
└── tasks.md                    # /speckit.tasks
```

### Código fuente

```
schema.sql                       # + ROL, PERMISO, ROL_PERMISO, USUARIO (idempotente, sin USE)
seed.sql                         # + 5 roles, 52 permisos, ROL_PERMISO, 5 usuarios
CAMBIOS.md                       # + entrada de la spec 001
BACKEND/
├── src/
│   ├── routes/
│   │   ├── index.js             # registra /roles y /permisos
│   │   ├── rol.routes.js
│   │   └── permiso.routes.js
│   ├── controllers/
│   │   ├── rol.controller.js
│   │   └── permiso.controller.js
│   ├── services/
│   │   ├── rol.service.js       # reemplaza services/rol.js (RN-01..03, FR-004)
│   │   └── permiso.service.js   # reemplaza services/permiso.js
│   ├── models/
│   │   ├── rol.model.js         # SQL de ROL (+ conteo e inactivación de USUARIO por rol)
│   │   ├── permiso.model.js     # SQL de PERMISO y ROL_PERMISO
│   │   └── usuario.model.js     # solo buscarSesion() para autenticar (la spec 002 lo amplía)
│   ├── middlewares/
│   │   ├── autenticar.js
│   │   └── autorizar.js
│   └── utils/
│       └── validacion.js        # + validador de :id y de updatedAt
└── tests/
    ├── helpers/                 # baseDatos.js (recrear dentalcare_test), token.js (firmar JWT)
    ├── unit/                    # rol.service.test.js, permiso.service.test.js, autorizar.test.js
    └── integration/             # roles.api.test.js, permisos.api.test.js, seguridad.api.test.js
```

**Decisión de estructura**:
- Se usan capas planas con sufijo de archivo, como pidió el equipo, en lugar de `src/modules/<modulo>/` que sugiere la constitución. La constitución presenta esa estructura como «sugerida», así que no es una violación.
- Se eliminan `models/Rol.js`, `models/Permiso.js`, `models/RolPermiso.js`, `services/rol.js` y `services/permiso.js`, y se actualizan los `require` de `services/acceso.js` y `services/especialista.js` (research R-06).

## Complexity Tracking

| Excepción | Por qué se necesita | Alternativa más simple descartada porque… |
|---|---|---|
| `GET /permisos` sin paginar (principio II: «listados siempre paginados») | HU-08 esc. 1 exige ver **todo** el catálogo agrupado por módulo para marcar casillas; son 52 filas fijas. | Paginar partiría los grupos de un módulo entre páginas y obligaría al frontend a pedir todas las páginas. |
| Validación con `utils/validacion.js` en lugar de express-validator, Joi o Zod (principio III) | El equipo limitó las dependencias a express, mysql2, dotenv, cors, morgan, jsonwebtoken, bcryptjs (y helmet por la constitución); el validador propio ya existe y está probado. | Agregar una librería obligaría a reescribir las validaciones existentes y a sumar una dependencia sin necesidad funcional. |

## Fases

- **Phase 0**: [research.md](research.md). Sin incógnitas abiertas; el riesgo de bloqueo del ADMINISTRADOR queda escalado al PO.
- **Phase 1**: [data-model.md](data-model.md), [contracts/roles-permisos.api.md](contracts/roles-permisos.api.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md), generado por `/speckit.tasks`.
