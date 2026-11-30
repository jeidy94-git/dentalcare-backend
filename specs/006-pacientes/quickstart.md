# Quickstart: Pacientes

Verificación manual de punta a punta contra `dentalcare_dev`. Los tokens se obtienen con `POST /api/v1/auth/login`:

| Rol | Correo | Contraseña |
|---|---|---|
| Administrador | `admin@dentalcare.com` | `Admin2026*` |
| Recepcionista | `recepcion@dentalcare.com` | `Recepcion2026*` |
| Paciente (Andrés, paciente 1) | `andres.galvis@gmail.com` | `Paciente2026*` |

## 0. Preparación

```bash
cd BACKEND
npm run db:cargar          # schema.sql (con PACIENTE_FICHA y PACIENTE_ACUDIENTE) + seed.sql (sin cambios)
npm start
```

## 1. Registrar pacientes (HU-42), como recepción

1. Registrar a Lucía:
   ```
   POST /pacientes
   { "nombre": "Lucía", "apellido": "Restrepo Gil", "tipoDocumento": "CC", "numeroDocumento": "1.036.000.601",
     "fechaNacimiento": "1990-05-14", "sexo": "F", "correo": "lucia.restrepo@gmail.com", "celular": "3005550601",
     "direccion": "Calle 49 # 50-12", "ciudad": "Rionegro", "eps": "Sura", "contactoEmergencia": "Mario Restrepo",
     "telefonoEmergencia": "3005550602", "autorizaDatosSensibles": true }
   ```
   **Esperado**:
   - 201, `numeroDocumento: "1036000601"` (normalizado), `fichaCompleta: true` y `acciones.eliminar: false` (la recepción no tiene ese permiso).
   - `GET /usuarios/:idUsuario` (como administrador) muestra la cuenta con rol PACIENTE.
2. Repetir el POST. **Esperado**: 409 `DUPLICADO` con `details.numeroDocumento`, `correo` y `celular`.
3. Registrar a un menor: `fechaNacimiento: "2014-03-08"`, `tipoDocumento: "TI"`, y un documento, correo y celular nuevos, **sin** `acudiente`.
   **Esperado**: 422 con `details.acudiente`.
4. Repetir con `"acudiente": { "nombre": "Diana Mejía", "tipoDocumento": "CC", "numeroDocumento": "43000111", "parentesco": "Madre" }`.
   **Esperado**: 201 con `menorDeEdad: true` y el acudiente.
5. Con `tipoDocumento: "RC"`. **Esperado**: 422 «El registro civil (RC) aún no está soportado…». Es una desviación heredada de USUARIO (`CAMBIOS.md`).

## 2. Activar la cuenta del paciente (R-05)

1. `POST /auth/registro` con los datos de Lucía. **Esperado**: 409 `DUPLICADO`, la respuesta de la 003 sin cambios.
2. `POST /auth/recuperar` con `{ "correo": "lucia.restrepo@gmail.com" }`. **Esperado**: Con `CORREO_MODO=consola`, el enlace aparece en la consola del servidor.
3. `POST /auth/restablecer` con el token y una contraseña nueva. Después, `POST /auth/login`. **Esperado**: Inicia sesión con `nombreRol: "PACIENTE"`.

## 3. Listar, buscar y ver el detalle (HU-43 a HU-45)

1. `GET /pacientes`. **Esperado**: Andrés y Carolina, de la semilla, con `fichaCompleta: false` porque se registraron en línea, y los pacientes nuevos. `meta.total` coincide.
2. `GET /pacientes?q=1.036.000.101`. **Esperado**: Solo Andrés.
3. `GET /pacientes?q=zzzz`. **Esperado**: `data: []`.
4. `GET /pacientes/1`. **Esperado**:
   - `saldoPendiente: 1500000`: saldo de CB-000003, sin contar el anulado CB-000005.
   - `proximasCitas` con las citas pendientes de Andrés.
   - `alertas: []`.
   - Sin diagnósticos ni evoluciones.

## 4. Editar (HU-46)

1. `PUT /pacientes/1` con todos los datos de Andrés, `"nombre": "Andrés Felipe"` y la ficha (fecha de nacimiento, EPS, emergencia).
   **Esperado**: 200 con `fichaCompleta: true`.
2. `GET /citas/1` y `GET /cobros/1`. **Esperado**: El paciente aparece como «Andrés Felipe». Hay una sola fuente de datos y las specs 008 y 010 no se modificaron.

## 5. Inactivar con citas pendientes (HU-47)

1. Como recepción, agendar una cita futura para Lucía (`POST /citas`).
2. `PATCH /pacientes/:idLucia/estado` con `{ "estado": "INACTIVO" }`. **Esperado**: 409 `PACIENTE_CON_CITAS_PENDIENTES`, con la cita en `details.citas`.
3. Repetir con `"confirmar": true`. **Esperado**:
   - 200, `estado: "INACTIVO"` y `citasCanceladas: [idCita]`.
   - `GET /citas/:idCita` muestra `CANCELADA` con el motivo «Paciente inactivado».
4. `POST /citas` o `POST /cobros` para Lucía. **Esperado**: 409 `PACIENTE_INACTIVO`.
5. `PUT /pacientes/:idLucia`. **Esperado**: 409 `PACIENTE_INACTIVO`.

## 6. Eliminar (HU-48), como administrador

1. `DELETE /pacientes/1`. **Esperado**: 409 `PACIENTE_CON_REGISTROS`, con `usos` (citas y cobros) y `sugerencia: "INACTIVAR"`.
2. `DELETE /pacientes/:idMenor`. **Esperado**: 200 `{ eliminado: true }`. `GET /usuarios/:idUsuario` responde 404, porque también se borró su cuenta.

## 7. Mis datos (HU-49), como Andrés

1. `GET /pacientes/me`. **Esperado**: Sus datos, sin `acciones`.
2. `PUT /pacientes/me` con `{ "celular": "3001118888", "direccion": "Carrera 70 # 10-20" }`. **Esperado**: 200. Sigue iniciando sesión con su correo.
3. `PUT /pacientes/me` con `{ "numeroDocumento": "1", "correo": "x@x.co" }`. **Esperado**: 422 «No puede modificar este dato».
4. Como recepción, `GET /pacientes/me`. **Esperado**: 403.

## 8. Pruebas automáticas

```bash
npm test               # Jest: unitarias + integración contra dentalcare_test
npm run test:postman   # Newman: colección completa (carpeta «006 - Pacientes» al final)
```

**Resultado verificado (2026-11-29)**:
- Jest: 42 suites y 585/585 pruebas (519 anteriores + 66 de la 006). Cobertura del 96,97 % en sentencias y 98,16 % en líneas.
- Newman: 281/281 peticiones (248 anteriores + 33 de la 006) y 997 aserciones, sin fallos.
