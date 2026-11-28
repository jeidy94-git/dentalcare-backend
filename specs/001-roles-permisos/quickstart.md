# Guía rápida: Roles y permisos

Cómo levantar y verificar la spec 001 de punta a punta.

## 1. Base de datos

```bash
# Desarrollo (base nueva; no toca la base v2 "dentalcare_bd")
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS dentalcare_dev CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci"
mysql -u root -p dentalcare_dev < schema.sql
mysql -u root -p dentalcare_dev < seed.sql
```

En `BACKEND/.env` ponga `DB_NAME=dentalcare_dev`.

## 2. Pruebas

```bash
cd BACKEND
npm run test:unit          # reglas de negocio con modelos simulados (sin MySQL)
npm run test:integration   # recrea dentalcare_test con schema.sql + seed.sql y prueba la API
npm test                   # todo
```

## 3. Prueba manual

Mientras no exista el login (spec 003), se puede firmar un token de administrador así:

```bash
cd BACKEND
node -e "require('dotenv').config({quiet:true});console.log(require('jsonwebtoken').sign({sub:1},process.env.JWT_SECRET,{expiresIn:'1h'}))"
```

```bash
TOKEN=<token>
curl -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/v1/roles?q=aux&estado=activo"
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/v1/permisos
curl -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
     -d '{"nombreRol":"Higienista","descripcion":"Profilaxis","permisos":[1,2]}' \
     http://localhost:3000/api/v1/roles
```

## 4. Resultados esperados

| Caso | Resultado |
|---|---|
| Petición sin token | 401 `TOKEN_REQUERIDO` |
| Token de un paciente (`sub: 16`) en `POST /roles` | 403 `SIN_PERMISO` |
| `DELETE /roles/1` (ADMINISTRADOR) | 409 `ROL_BASE` |
| `DELETE /roles/5` (AUXILIAR, sin usuarios) | 200 `{ eliminado: true }` |
