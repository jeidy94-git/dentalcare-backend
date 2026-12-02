# Research: Integración con Nager.Date (spec 013)

Parte de la research R-02 de la [spec 008](../008-citas/research.md) (fuente, caché de 24 h, cálculo local y ajustes), que sigue vigente. Aquí se documentan solo las decisiones nuevas.

## R-01 · Mapeo de fallas a 502 / 503 / 504

| Falla observada | Cómo se detecta | HTTP | Razón |
|---|---|---|---|
| Tiempo agotado | `fetch` rechaza con `TimeoutError` (de `AbortSignal.timeout`) o `AbortError` | 504 | Semántica de *Gateway Timeout*: actuamos como pasarela hacia el proveedor |
| Proveedor responde 504 | `respuesta.status === 504` | 504 | Se conserva el significado |
| Sin conexión | `fetch` rechaza con `TypeError('fetch failed')` (`cause.code`: `ENOTFOUND`, `ECONNREFUSED`…) | 503 | El servicio del que dependemos no está disponible |
| Proveedor responde 503 o 429 | `respuesta.status` | 503 | Indisponibilidad temporal; se reenvía `Retry-After` |
| Otro HTTP de error, JSON inválido, formato inesperado | `!respuesta.ok`, `json()` lanza, validación del arreglo | 502 | *Bad Gateway*: respuesta inválida del proveedor |

- **Alternativa descartada**: devolver siempre 502. Pierde la diferencia entre «reintente luego» (503/504) y «el proveedor cambió su contrato» (502).
- **Alternativa descartada**: 500. Oculta que la causa es externa.

## R-02 · Estricto en el endpoint, respaldo en las reglas internas

- El calendario (`GET /citas/festivos`) es una **consulta de datos del proveedor**: si el dato no vino del proveedor, el cliente debe saberlo → estricto por defecto.
- Agendar es una **regla de negocio** con una decisión ya aprobada por el PO en la 008: «nunca se agenda un festivo por falta de red» → respaldo, pero visible (`errorProveedor` + log con el código).
- `?respaldo=local` deja al cliente elegir el respaldo de forma explícita (p. ej. un calendario en pantalla que prefiere mostrar algo a mostrar un error).
- **Alternativa descartada**: bloquear el agendamiento con 503 cuando el proveedor cae. Contradice la aclaración del PO en la 008 y RNF-01.

## R-03 · Caché frente a fallas

- La caché solo guarda éxitos del proveedor (sin cambios). Un éxito vigente se entrega aunque el proveedor esté caído, también en modo estricto: el dato sí vino de la fuente.
- No hay caché «vencida» (stale) de respaldo: se mantiene la simplicidad (constitución VII).

## R-04 · Privacidad de los detalles

`details` lleva `proveedor` y la causa técnica mínima (`timeoutMs`, `statusProveedor` o `cause.code`). No lleva la URL configurada, trazas ni datos del usuario.
