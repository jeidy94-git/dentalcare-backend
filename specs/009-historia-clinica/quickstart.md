# Quickstart: Historia clínica

```bash
cd BACKEND && npm run db:cargar && npm run dev
```

Tokens: Roberto (`dr.roberto@dentalcare.com` / `Especialista2026*`, tratante de Andrés y Carolina), administrador (`admin@dentalcare.com` / `Admin2026*`) y recepción (`recepcion@dentalcare.com` / `Recepcion2026*`).

| # | Petición | Resultado esperado |
|---|---|---|
| 1 | `GET /pacientes/1/historia-clinica` (Roberto) | Anamnesis, `alertas: []`, evolución 1 con su aclaración, odontograma (36 obturada) |
| 2 | `GET /historias-clinicas/2` (admin) y `GET /citas/2` (recepción) | Alertas «Penicilina» y «látex» en ambas |
| 3 | `GET /historias-clinicas/1` (recepción) | 403; en LOG_AUDITORIA aparecen los accesos `VER_HISTORIA_CLINICA` |
| 4 | `POST /pacientes/1/historia-clinica` | 409 `HISTORIA_YA_EXISTE` con `idHistoria: 1` |
| 5 | `POST /historias-clinicas/1/evoluciones` con `tratamientos: [4]` | 409 `CONSENTIMIENTO_REQUERIDO` |
| 6 | `POST /historias-clinicas/1/consentimientos` `{ "idTratamiento": 4, "textoVersion": "v2026.1", "aceptadoPor": "Andrés Galvis" }` y repetir el paso 5 | 201 y 201 |
| 7 | `PUT /evoluciones/1` | 409 `EVOLUCION_INMUTABLE` con la ruta de aclaraciones |
| 8 | `POST /historias-clinicas/1/odontograma` `{ "pieza": 36, "superficie": "OCLUSAL", "hallazgo": "CORONA" }` y `GET …/odontograma/piezas/36` | Historial CORONA (vigente), OBTURADO y CARIES |
| 9 | `curl -X POST -H "Authorization: Bearer …" -H "Content-Type: image/jpeg" --data-binary @pano.jpg "http://localhost:3000/api/v1/historias-clinicas/1/archivos?tipo=PANORAMICA&descripcion=Inicial"` | 201; el archivo queda en `BACKEND/almacenamiento/archivos-clinicos/1/` |
| 10 | `POST /historias-clinicas/1/planes-tratamiento` `{ "tratamientos": [{ "idTratamiento": 4, "pieza": 36 }, { "idTratamiento": 5 }] }`; luego estado ACEPTADO y marcar ítems | PROPUESTO $ 1.850.000 → ACEPTADO → EN_CURSO → TERMINADO |
| 11 | `GET /historias-clinicas/1/pdf` | PDF con todas las secciones y «DOCUMENTO RESERVADO» en cada página |

```bash
npx jest tests/unit/historia-clinica.service.test.js tests/unit/historia-clinica-anexos.test.js
npx jest --selectProjects integration tests/integration/historia-clinica.api.test.js
npm run test:postman
```
