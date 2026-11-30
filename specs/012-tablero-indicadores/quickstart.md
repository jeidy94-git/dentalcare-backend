# Quickstart: Tablero de indicadores

Verificación manual contra `dentalcare_dev`, recién cargada (`npm run db:cargar && npm start`). Los tokens se obtienen con `POST /api/v1/auth/login`:

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@dentalcare.com` | `Admin2026*` |
| Recepcionista | `recepcion@dentalcare.com` | `Recepcion2026*` |

Los valores esperados salen de la semilla de la 010.

| Paso | Petición | Esperado |
|---|---|---|
| 1 | Recepción: `GET /indicadores/tratamientos-por-especialista?fecha=2026-11-20` | Roberto con 1 tratamiento y `esMayor: true` |
| 2 | Recepción: `GET /indicadores/tratamientos-por-especialista?fecha=2026-11-05` | `total: 0` y «Sin datos para el periodo». CB-000002 no tiene cita |
| 3 | Recepción: `GET /indicadores/tratamientos-top?mes=2026-10` | Conducto (3; 1.050.000), resina (2), diseño (1) y valoración (1) |
| 4 | Recepción: `GET /indicadores/ingresos-dia?fecha=2026-11-20` | `total: 50000` en EFECTIVO. El pago del anulado CB-000005 no suma |
| 5 | Recepción: `POST /cobros` de contado hoy, y después `GET /indicadores/ingresos-dia` | El total sube. Al anularlo (administrador), vuelve al valor anterior |
| 6 | Recepción: `GET /tratamientos?estado=activo` | `meta.total: 5` (HU-94) |
| 7 | Recepción: `GET /indicadores/mensual` | 403: el tablero mensual es del administrador |
| 8 | Administrador: crear insumos y consumos (spec 011), y después `GET /indicadores/insumos` | Los más consumidos, y en alerta los que tienen existencia por debajo del mayor entre 5 y su mínimo |
| 9 | Administrador: `GET /indicadores/mensual?mes=2026-11` | Ganancias 220.000; pagos totales 720.000 (EF 120.000, TARJ 100.000, TRF 500.000); por especialista: sin cita 670.000 y Roberto 50.000 |
| 10 | Administrador: `GET /indicadores/mensual?mes=2025-01` | `sinDatos: true` (FR-007) |

## Pruebas automáticas

```bash
npm test && npm run test:postman
```

**Resultado verificado (2026-11-30)**:
- Jest: 43 suites y 579/579 pruebas (554 anteriores + 25 de la 012).
- Newman: 286/286 peticiones (270 + 16) y 1014 aserciones, sin fallos.
