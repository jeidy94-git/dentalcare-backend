# Quickstart: Insumos

Verificación manual contra `dentalcare_dev`. Los tokens se obtienen con `POST /api/v1/auth/login`:

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@dentalcare.com` | `Admin2026*` |
| Especialista (Roberto, especialista 1) | `dr.roberto@dentalcare.com` | `Especialista2026*` |

```bash
cd BACKEND && npm run db:cargar && npm start
```

## 1. Catálogo (HU-89), como administrador

1. `POST /insumos` con `{ "nombre": "Anestesia lidocaína", "unidad": "unidad", "stockMinimo": 5 }`. **Esperado**: 201, ACTIVO, `existencia: 0` y `bajoMinimo: true`.
2. Repetir con `"nombre": "ANESTESIA LIDOCAINA"`. **Esperado**: 409 `DUPLICADO`.
3. `GET /insumos?bajoMinimo=true`. **Esperado**: Aparece la anestesia, resaltada.
4. `PUT /insumos/:id` con `"existencia": 100`. **Esperado**: 422: la existencia solo cambia con movimientos.

## 2. Movimientos (HU-90)

1. **Entrada** (administrador): `POST /insumos/:id/movimientos` con `{ "tipo": "ENTRADA", "cantidad": 50 }`. **Esperado**: Existencia 50.
2. **Consumo** (Roberto): `{ "tipo": "CONSUMO", "cantidad": 2, "idCita": 5 }`. La cita 5 está REALIZADA y es suya. **Esperado**: Existencia 48 y el movimiento asociado a la cita 5.
3. **Consumo en cita pendiente** (Roberto): Lo mismo con `"idCita": 1`. **Esperado**: 409 `CITA_NO_REALIZADA`.
4. **Entrada del especialista** (Roberto): `{ "tipo": "ENTRADA", "cantidad": 1 }`. **Esperado**: 403.
5. **Consumo excesivo** (administrador): `{ "tipo": "CONSUMO", "cantidad": 1000 }`. **Esperado**: 409 `EXISTENCIA_INSUFICIENTE` con `existencia: 48`.
6. **Ajuste**: `{ "tipo": "AJUSTE", "existenciaFisica": 45.5, "observacion": "Conteo físico" }`. **Esperado**: `variacion: -2.5` y existencia 45,5.
7. **Historial**: `GET /insumos/:id/movimientos`. **Esperado**: 4 movimientos, el más reciente primero.
8. **Insumo inactivo**: `PATCH /insumos/:id/estado` con `{ "estado": "INACTIVO" }` y después una entrada. **Esperado**: 409 `INSUMO_INACTIVO`.

## 3. Pruebas automáticas

```bash
npm test && npm run test:postman
```

**Resultado verificado (2026-11-30)**:
- Jest: 41 suites y 554/554 pruebas (519 anteriores + 35 de la 011).
- Newman: 270/270 peticiones (248 + 22) y 954 aserciones, sin fallos.
