# Guía rápida: Gestión de usuarios

## 1. Base de datos y pruebas

```bash
cd BACKEND
npm run db:cargar          # dentalcare_dev con la semilla (incluye los usuarios de esta spec)
npm test                   # Jest: unitarias + integración
npm run test:postman       # Newman: carpetas 001 y 002 de la colección
```

## 2. Prueba manual

Firme un token (`sub` = `id_usuario`): 1 es el administrador, 2 el recepcionista y 16 un paciente.

```bash
node -e "require('dotenv').config({quiet:true});console.log(require('jsonwebtoken').sign({sub:2},process.env.JWT_SECRET,{expiresIn:'1h'}))"
```

```bash
curl -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/v1/usuarios?q=1036"
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/v1/usuarios/me
```

## 3. Resultados esperados (verificados el 2026-11-28 contra el servidor real)

| Caso | Resultado |
|---|---|
| `GET /usuarios?q=1036` (recepcionista) | 200, solo los 2 pacientes (HU-13 esc. 1) |
| `POST /usuarios` (recepcionista) | 403 `SIN_PERMISO` (registrar es del Administrador) |
| `PUT /usuarios/3` cambiando `idRol` (recepcionista) | 403 `SIN_PERMISO` (RN-26) |
| `PATCH /usuarios/1/estado` INACTIVO (único administrador) | 409 `ULTIMO_ADMINISTRADOR` (RN-27) |
| `DELETE /usuarios/2` (activo) | 409 `USUARIO_ACTIVO` (RN-05) |
| `DELETE /usuarios/4` (inactivo, sin pendientes) | 200 `{ eliminado: true }` |
| `GET /reportes/usuarios?formato=csv` (administrador) | 200, `data.contenido` con el CSV |
| `GET /reportes/usuarios?formato=pdf` | 422 `FORMATO_NO_SOPORTADO` |
