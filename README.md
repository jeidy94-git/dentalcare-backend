# DentalCare · Centro Odontológico

Sistema de gestión del consultorio odontológico. Monolito **Node.js 20 + Express + MySQL 8** que expone una API REST bajo `/api/v1`. El frontend está hecho en HTML, CSS (Atomic Design) y JavaScript vanilla.

## Estructura

```
/
├── BACKEND/
│   ├── index.js            Punto de entrada (levanta el servidor)
│   ├── src/
│   │   ├── config/         app.js (Express) · database.js (pool mysql2/promise)
│   │   ├── routes/         Endpoints (/api/v1/...)
│   │   ├── controllers/    Reciben req y responden res
│   │   ├── services/       Reglas de negocio (RN-)
│   │   ├── models/         Consultas SQL
│   │   ├── middlewares/    Manejo global de errores, autenticación, validación
│   │   └── utils/          Contrato de respuesta, validaciones, errores
│   └── tests/              Jest + Supertest
├── FRONTEND/
├── .specify/memory/        constitution.md (Spec-Kit)
├── specs/NNN-modulo/       spec.md · plan.md · tasks.md (una carpeta por spec)
├── SRS/                    SRS, historias de usuario y script SQL original
├── schema.sql              Estructura de la base de datos
├── seed.sql                Datos semilla
├── CAMBIOS.md              Registro de cambios de la base de datos
└── .env.example            Plantilla de variables de entorno
```

## Puesta en marcha

Requisitos: Node.js 20 o superior y MySQL 8.

```bash
# 1. Base de datos
mysql -u root -p < schema.sql
mysql -u root -p dentalcare_bd < seed.sql

# 2. Variables de entorno
cp .env.example BACKEND/.env      # y complete los valores

# 3. Backend
cd BACKEND
npm install
npm run dev                       # desarrollo (se reinicia al guardar)
npm start                         # producción
```

Verificación: `GET http://localhost:3000/api/v1/health`.

## Scripts (en `BACKEND/`)

| Comando | Descripción |
|---|---|
| `npm start` | Inicia el servidor |
| `npm run dev` | Inicia con recarga automática (`node --watch`) |
| `npm test` | Ejecuta las pruebas con Jest |
| `npm run test:coverage` | Pruebas con reporte de cobertura |

## Contrato de respuesta (C3)

Toda respuesta, de éxito o de error, tiene exactamente esta forma:

```json
{ "ok": true,  "data": { }, "meta": null, "error": null }
{ "ok": true,  "data": [ ], "meta": { "page": 1, "limit": 10, "total": 42 }, "error": null }
{ "ok": false, "data": null, "meta": null, "error": { "code": "VALIDACION", "message": "Hay campos inválidos", "details": { "email": "Obligatorio" } } }
```

**DELETE** responde `200 OK` con el sobre completo (`204` no admite cuerpo y rompería C3):

```json
{ "ok": true, "data": { "eliminado": true }, "meta": null, "error": null }
```

| Código | Cuándo |
|---|---|
| 200 | Consulta, actualización o eliminación exitosa |
| 201 | Recurso creado (POST) |
| 400 | Petición mal formada (p. ej. JSON inválido) |
| 401 | Sin token o token inválido/vencido |
| 403 | Sin permiso |
| 404 | No existe |
| 409 | Conflicto (duplicado, estado inválido, regla de negocio) |
| 422 | Validación de campos |
| 500 | Error interno (sin detalles para el cliente) |

## Flujo de trabajo

- **Gitflow (C7):**
  - `main`: solo versiones estables.
  - `develop`: rama de integración.
  - `feature/<NNN-spec>`: una por spec, **creada desde `develop`** y fusionada de vuelta a `develop` por Pull Request revisado.
  - `develop` se fusiona a `main` al cerrar cada entrega.
- **Spec-Driven Development (Spec-Kit):** `/speckit.clarify` → `/speckit.plan` → `/speckit.tasks` → `/speckit.analyze` → `/speckit.implement`.
- **Commits:** Conventional Commits con trazabilidad, p. ej. `feat(roles): crear rol [HU-01][RF-ROL-01]`.
- Cualquier dependencia fuera de la constitución se justifica en el `plan.md` de la spec.
