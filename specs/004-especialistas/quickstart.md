# Quickstart: Especialistas

Verificación manual de la spec 004 sobre `dentalcare_dev`.

```bash
cd BACKEND
npm run db:cargar          # schema.sql + seed.sql
npm run dev                # http://localhost:3000/api/v1
```

Token del administrador: `POST /auth/login` con `admin@dentalcare.com` / `Admin2026*`.

| # | Petición | Resultado esperado |
|---|---|---|
| 1 | `GET /especialistas` | Roberto (ODONTOLOGO, Endodoncia), `meta.total = 1` |
| 2 | `POST /especialistas` con el cuerpo del contrato | 201, `estado: ACTIVO`, `horario: []`; el nuevo correo inicia sesión |
| 3 | Repetir el paso 2 | 409 `DUPLICADO` |
| 4 | `POST` con `fechaNacimiento` de hace 10 años | 422, `details.fechaNacimiento` |
| 5 | `GET /especialistas/1` | Detalle con 10 franjas de horario y próximas citas |
| 6 | `GET /especialistas/me` con `dr.roberto@dentalcare.com` / `Especialista2026*` | Sus datos y horario |
| 7 | `PATCH /especialistas/1/estado` `{ "estado": "INACTIVO" }` | 409 `CITAS_POR_REASIGNAR` mientras Roberto tenga citas pendientes |
| 8 | Inactivar y luego `DELETE` el especialista del paso 2 | 200 y 200 `{ eliminado: true }` |

Pruebas automáticas:

```bash
npx jest tests/unit/especialista.service.test.js
npx jest --selectProjects integration tests/integration/especialistas.api.test.js
npm run test:postman
```
