# Guía rápida: Tratamientos

```bash
cd BACKEND
npm run db:cargar && npm test && npm run test:postman
npm run dev
```

```bash
TOKEN=$(curl -s -X POST -H "Content-Type: application/json" \
  -d '{"correo":"admin@dentalcare.com","contrasena":"Admin2026*"}' http://localhost:3000/api/v1/auth/login \
  | node -pe "JSON.parse(require('fs').readFileSync(0)).data.token")
curl -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/v1/tratamientos?q=resina&precioMax=200000"
```

## Resultados esperados (verificados el 2026-11-28 contra el servidor real)

| Caso | Resultado |
|---|---|
| `POST /tratamientos` «Resina en una superficie», $ 120.000, 45 min (administrador) | 201, ACTIVO (HU-50 esc. 1) |
| El mismo nombre otra vez | 409 `TRATAMIENTO_DUPLICADO` |
| Precio 999 | 422 (RN-12) |
| `GET /tratamientos?q=resina&precioMax=200000` (recepcionista) | 200 con las 2 resinas (HU-55) |
| `POST /tratamientos` con el token del recepcionista | 403 `SIN_PERMISO` |
| `PATCH /tratamientos/6/estado` ACTIVO | 200 (HU-52 esc. 2) |
| `DELETE /tratamientos/6` (sin uso) | 200 `{ eliminado: true }` (HU-53 esc. 1) |
