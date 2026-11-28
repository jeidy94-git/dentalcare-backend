# Guía rápida: Roles y permisos

Cómo levantar y verificar la spec 001 de punta a punta. Verificada el 2026-11-27 (T050).

## 1. Base de datos

En `BACKEND/.env` ponga `DB_NAME=dentalcare_dev` y luego:

```bash
cd BACKEND
npm run db:cargar      # crea dentalcare_dev si no existe y carga schema.sql + seed.sql
```

- **Sin cliente `mysql`**: el script no lo necesita.
- **Protección**: se niega a correr sobre `dentalcare_bd` (la base v2 con datos), porque `schema.sql` borra y vuelve a crear sus tablas.
- **Con el cliente `mysql`** (por ejemplo, desde `C:\Program Files\MySQL\MySQL Server 8.0\bin`):

  ```bash
  mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS dentalcare_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci"
  mysql -u root -p dentalcare_dev < schema.sql
  mysql -u root -p dentalcare_dev < seed.sql
  ```

## 2. Pruebas

```bash
cd BACKEND
npm run test:unit          # reglas de negocio con modelos simulados (sin MySQL)
npm run test:integration   # recrea dentalcare_test con schema.sql + seed.sql y prueba la API
npm test                   # todo
npm run test:coverage      # todo + reporte de cobertura
```

## 3. Prueba manual

Mientras no exista el login (spec 003), firme un token así. `sub` es el `id_usuario`: 1 es el administrador y 16 un paciente.

```bash
cd BACKEND
node -e "require('dotenv').config({quiet:true});console.log(require('jsonwebtoken').sign({sub:1},process.env.JWT_SECRET,{expiresIn:'1h'}))"
```

```bash
npm run dev
TOKEN=<token>
curl -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/v1/roles?q=aux&estado=activo"
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/v1/permisos
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"nombreRol":"Higienista","descripcion":"Profilaxis","permisos":[1,2]}' \
     http://localhost:3000/api/v1/roles
```

## 4. Resultados esperados (verificados)

| Caso | Resultado |
|---|---|
| `GET /roles?q=aux&estado=activo` | 200, solo AUXILIAR, `meta.total: 1` |
| `GET /permisos` | 200, 11 módulos, `meta.total: 52` |
| `POST /roles` Higienista | 201, `nombreRol: "HIGIENISTA"` (se guarda en mayúsculas) |
| Petición sin token | 401 `TOKEN_REQUERIDO` |
| Token de un paciente (`sub: 16`) en `POST /roles` | 403 `SIN_PERMISO` |
| `DELETE /roles/1` (ADMINISTRADOR) | 409 `ROL_BASE` |
| `DELETE /roles/5` (AUXILIAR, sin usuarios) | 200 `{ eliminado: true }` |

Para volver a la semilla después de probar, ejecute `npm run db:cargar`.
