# Quickstart: Horarios, novedades y asistencia

```bash
cd BACKEND && npm run db:cargar && npm run dev
```

Tokens: administrador (`admin@dentalcare.com` / `Admin2026*`), recepción (`recepcion@dentalcare.com` / `Recepcion2026*`) y Roberto (`dr.roberto@dentalcare.com` / `Especialista2026*`).

| # | Petición | Resultado esperado |
|---|---|---|
| 1 | `GET /horarios?especialista=1` | 10 franjas (lunes a viernes, mañana y tarde) |
| 2 | `POST /horarios` `{ "idEspecialista": 1, "diaSemana": 6, "horaInicio": "08:00", "horaFin": "12:00" }` | 201; `GET /especialistas/1/disponibilidad?fecha=<un sábado>&tratamiento=1` ya ofrece el sábado |
| 3 | Repetir con 10:00–13:00 | 409 `HORARIO_SUPERPUESTO` |
| 4 | Agendar una cita el lunes a las 10:00 y `PUT /horarios/1` con fin 09:30 | 409 `CITAS_AFECTADAS` con la cita |
| 5 | `POST /novedades` para un día futuro con entrada 13:00 y salida 18:00 | 201 PENDIENTE; ese día la agenda solo ofrece la tarde |
| 6 | La misma novedad con salida 15:30 | 422 (jornada < 3 h) |
| 7 | `PATCH /novedades/:id/estado` VIGENTE y luego PENDIENTE | 200 y 409 `TRANSICION_INVALIDA` |
| 8 | `GET /especialistas/me/novedades` como Roberto | Solo las suyas |
| 9 | `POST /asistencias/llegada` `{ "idEspecialista": 1 }` como recepción, y luego `/salida` | 201 con `retraso`; 200 con `minutosTrabajados` |
| 10 | `GET /asistencias?especialista=1&desde=2026-11-20&hasta=2026-11-27` | Resumen: 5 días trabajados, 1 retraso, 1 inasistencia (2026-11-27) |

```bash
npx jest tests/unit/horario.service.test.js tests/unit/novedad.service.test.js tests/unit/asistencia.service.test.js
npx jest --selectProjects integration tests/integration/horarios-novedades.api.test.js
npm run test:postman
```
