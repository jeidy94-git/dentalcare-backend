# Guía rápida: Citas

## 1. Configuración (`BACKEND/.env`)

```
FESTIVOS_MODO=api            # api (Nager.Date + respaldo local) | local (solo cálculo local)
FESTIVOS_EXCLUIR=            # p. ej. 2026-07-13 si el PO confirma que no es festivo oficial
FESTIVOS_INCLUIR=            # p. ej. 2026-12-31:Cierre del consultorio
RECORDATORIOS_ACTIVOS=false  # true: el servidor envía recordatorios cada hora
CONSULTORIO_DIRECCION="Calle 50 # 51-20, Rionegro"
```

```bash
cd BACKEND
npm run db:cargar && npm test && npm run test:postman
npm run dev
npm run recordatorios        # una pasada manual de recordatorios
```

## 2. Resultados esperados

| Caso | Resultado |
|---|---|
| `GET /citas/festivos?anio=2026` | 200, `fuente: "nager"` (19 festivos, incluido el 2026-07-13) o `calculo-local` sin red (18); la segunda consulta, `fuente: "cache"` |
| `POST /citas` el 2026-12-25 | 422 `FECHA_FESTIVA`, «Es festivo: Navidad» |
| `POST /citas` lunes 2026-12-07 09:00 con Roberto y «Limpieza dental profunda» | 201 PENDIENTE, fin 09:45 propuesto (FR-004) |
| La misma hora otra vez con Roberto | 409 `CRUCE_ESPECIALISTA` |
| 13:00 (entre franjas) | 409 `FUERA_DE_HORARIO` con `franjas: [08:00–12:00, 14:00–18:00]` |
| `GET /especialistas/1/disponibilidad?fecha=2026-12-07&tratamiento=1` | Espacios cada 15 min sin el ocupado |
| Login de un paciente → `GET /citas/:id` de otro paciente | 403 |
| Paciente: `POST /pacientes/me/citas` y luego cancelación | 201 (correo en la consola) y 200 |
| `npm run recordatorios` con una cita para dentro de 24 h | Correo de recordatorio en la consola («1 citas revisadas, 1 enviados»); una segunda pasada no lo repite |

## 3. Verificación (2026-11-28)

Se ejecutó contra el servidor real (`dentalcare_dev` recién cargada, `FESTIVOS_MODO=api` con red y `CORREO_MODO=consola`). Todos los casos de la tabla dieron el resultado esperado.

- Nager.Date respondió con 19 festivos para 2026.
- Como el 2026-11-29 es domingo y Roberto no atiende, la cita del recordatorio se insertó directamente en la BD.
- Después se recargó `dentalcare_dev`.

Además: `npm test` 425/425 y `npm run test:postman` 189 peticiones y 665 aserciones, sin fallos.
