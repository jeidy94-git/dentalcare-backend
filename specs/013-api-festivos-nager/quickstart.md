# Quickstart: Integración con Nager.Date (spec 013)

Requiere el servidor corriendo (`cd BACKEND && npm run dev`) y un token (`POST /api/v1/auth/login`).

## 1. Proveedor disponible (con red)

```bash
# .env: FESTIVOS_MODO=api
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/v1/citas/festivos?anio=2026"
# 200 · fuente "nager" (la segunda vez "cache") · errorProveedor null
```

## 2. Proveedor caído → 503 / 504 / 502

Reinicie el servidor con una de estas variables y repita la consulta (use un año que no esté en caché):

| Variable en `.env` | Resultado esperado |
|---|---|
| `FESTIVOS_URL=http://127.0.0.1:9/api` (puerto cerrado) | 503 `PROVEEDOR_NO_DISPONIBLE` |
| `FESTIVOS_URL=http://10.255.255.1/api` y `FESTIVOS_TIMEOUT_MS=500` (IP no enrutable) | 504 `PROVEEDOR_TIEMPO_AGOTADO` |
| `FESTIVOS_URL=https://date.nager.at/api/v3/NoExiste` | 502 `PROVEEDOR_RESPUESTA_INVALIDA` (`statusProveedor` 404) |

## 3. Respaldo explícito

```bash
curl -s -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/v1/citas/festivos?anio=2026&respaldo=local"
# 200 · fuente "calculo-local" · errorProveedor { status, code, message }
```

## 4. Agendar sigue protegido (RN-28)

Con el proveedor caído (paso 2), `POST /api/v1/citas` en `2026-12-25` → 422 `FECHA_FESTIVA` «Navidad». El log del servidor muestra `[festivos] 503 PROVEEDOR_NO_DISPONIBLE …; se usa el cálculo local`.

## 5. Pruebas automáticas (sin red)

```bash
cd BACKEND
npx jest --selectProjects unit festivos
npx jest --selectProjects integration --runInBand festivos.api
```
