# Plan de implementación: Gestión de usuarios

**Rama**: `feature/002-gestion-usuarios` | **Fecha**: 2026-11-28 | **Spec**: [spec.md](spec.md)
**Entrada**: Spec clarificada el 2026-11-28 (ver *Aclaraciones*).

## Resumen

API REST para administrar las cuentas de todos los roles con sus datos personales (HU-11 a HU-19):
- Registro con contraseña bcrypt.
- Listado y búsqueda.
- Detalle.
- Edición con bloqueo optimista.
- Activar e inactivar.
- Eliminar con verificación de pendientes.
- «Mi perfil».
- Reporte en JSON y CSV.

Incluye las dos reglas nuevas del PO:
- **RN-26**: Las cuentas de administrador y los cambios de rol exigen `roles.editar`.
- **RN-27**: Siempre queda un administrador activo.

USUARIO concentra la cuenta y los datos personales. PERSONAL desaparece, y el código v2 que no se ha reescrito pasa a `BACKEND/legacy/`.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje / versión** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | express 5, mysql2/promise (sin ORM), bcryptjs (ya instalada), jsonwebtoken, helmet, cors, morgan, dotenv. **Ninguna nueva.** |
| **Almacenamiento** | MySQL 8. USUARIO ampliada; ROL y ROL_PERMISO de la spec 001 |
| **Pruebas** | Jest unitarias (modelos simulados, una prueba de éxito y otra de rechazo por RN) + integración contra `dentalcare_test` + carpeta «002 - Usuarios» en Postman/Newman |
| **Restricciones** | Sobre C3 al 100 % (el CSV viaja dentro de `data`); la contraseña nunca sale; transacción con `FOR UPDATE` en RN-27 |
| **Alcance** | 10 endpoints, 1 servicio de extensión (pendientes), 6 usuarios semilla |

## Constitution Check

*Compuerta: debe pasar antes de la fase 0 y se revisa de nuevo después del diseño.*

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Spec clarificada. RN-26 y RN-27 aprobadas por el PO. HU-16 esc. 3 se traza hacia la spec 008 sin inventar comportamiento. Trazabilidad HU/RF/RN/FR en tareas y pruebas. | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`; `/api/v1/usuarios` en plural; `PATCH /:id/estado`; POST → 201; DELETE → 200 `{eliminado:true}`; sobre C3 también en el reporte CSV; listados paginados. | ✅ |
| **III. Seguridad** | bcrypt costo 10; el hash nunca se selecciona en las lecturas; permiso declarado por endpoint; RN-26 evita la escalada de privilegios; los usuarios inactivos se rechazan en cada petición (FR-009, vía `autenticar`); la Ley 1581 se aplica pidiendo solo los datos de la spec. | ✅ |
| **IV. Integridad** | UNIQUE en correo, documento y celular; FK a ROL; transacciones en RN-27; `created_at`/`updated_at`; cada RN con prueba de éxito y de rechazo. | ✅ |
| **V. Frontend** | Fuera del alcance (pantallas a cargo del frontend; el PDF del reporte se genera allí con `window.print`). | N/A |
| **VI. Pruebas** | Todos los escenarios con Jest y Postman; semilla con al menos 5 usuarios y uno por rol. | ✅ |
| **VII. Simplicidad** | Sin dependencias nuevas; el punto de extensión es una función con registro, sin framework. | ✅ |

**Resultado**: APROBADO sin excepciones nuevas. Siguen vigentes las 2 de la spec 001 (validador propio y catálogo de permisos sin paginar).

## Estructura

### Documentación

```
specs/002-gestion-usuarios/
├── spec.md · plan.md · research.md · data-model.md · quickstart.md · tasks.md
└── contracts/usuarios.api.md
```

### Código

```
schema.sql · seed.sql · CAMBIOS.md            # USUARIO ampliada; semilla de 6 usuarios; permisos del recepcionista
BACKEND/
├── legacy/                                   # código v2 de referencia (R-12) + README.md
├── src/
│   ├── routes/      usuario.routes.js, reporte.routes.js (+ index.js)
│   ├── controllers/ usuario.controller.js, reporte.controller.js
│   ├── services/    usuario.service.js, pendientes.service.js, reporte.service.js
│   ├── models/      usuario.model.js (CRUD, búsqueda y bloqueo FOR UPDATE), rol.model.js (correo)
│   └── utils/       validacion.js (+ contraseña, documento), csv.js
├── tests/unit/          usuario.service.test.js, pendientes.service.test.js, reporte.service.test.js, csv.test.js
├── tests/integration/   usuarios.api.test.js, reportes.api.test.js
postman/DentalCare.postman_collection.json    # + carpeta «002 - Usuarios»
```

## Complexity Tracking

Sin excepciones nuevas a la constitución.

## Fases

- **Phase 0**: [research.md](research.md), decisiones R-01 a R-12.
- **Phase 1**: [data-model.md](data-model.md), [contracts/usuarios.api.md](contracts/usuarios.api.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
