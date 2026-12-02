<p align="center">
  <img src="docs/branding/banner-readme.svg" alt="DentalCare · Sistema de gestión del consultorio odontológico" width="100%">
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Node.js_%2F_Express-20_%7C_5-0F766E?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 20 / Express 5">
  <img src="https://img.shields.io/badge/MySQL-8.0-115E59?style=for-the-badge&logo=mysql&logoColor=white" alt="MySQL 8.0">
  <img src="https://img.shields.io/badge/Jest-519%2F519_%2897.9%25%29-1E293B?style=for-the-badge&logo=jest&logoColor=white" alt="Jest 519/519 (97,9 % de cobertura de líneas)">
  <img src="https://img.shields.io/badge/Postman_%2F_Newman-248_requests-0F766E?style=for-the-badge&logo=postman&logoColor=white" alt="Postman / Newman: 248 peticiones">
</p>

# DentalCare · Centro Odontológico

Sistema de gestión del consultorio odontológico. Monolito **Node.js 20 + Express + MySQL 8** que expone una API REST bajo `/api/v1`. El frontend está hecho en HTML, CSS (Atomic Design) y JavaScript vanilla.

## Estructura

```
/
├── BACKEND/
│   ├── index.js            Punto de entrada (levanta el servidor)
│   ├── src/
│   │   ├── config/         app.js (Express) · database.js (pool mysql2/promise)
│   │   ├── routes/         Endpoints (/api/v1/...)
│   │   ├── controllers/    Reciben req y responden res
│   │   ├── services/       Reglas de negocio (RN-)
│   │   ├── models/         Consultas SQL
│   │   ├── middlewares/    Manejo global de errores, autenticación, validación
│   │   └── utils/          Contrato de respuesta, validaciones, errores
│   ├── tests/              Jest + Supertest (unit/ e integration/)
│   ├── scripts/            db:cargar, test:postman, postman:generar, recordatorios, cartera
│   └── legacy/             Código v2 de referencia que aún no se reescribe (no se ejecuta)
├── FRONTEND/
├── .specify/memory/        constitution.md (Spec-Kit)
├── specs/NNN-modulo/       spec.md · plan.md · tasks.md (una carpeta por spec)
├── SRS/                    SRS, historias de usuario y script SQL original
├── schema.sql              Estructura de la base de datos
├── seed.sql                Datos semilla
├── CAMBIOS.md              Registro de cambios de la base de datos
└── .env.example            Plantilla de variables de entorno
```

## Puesta en marcha

Requisitos: Node.js 20 o superior y MySQL 8.

```bash
# 1. Variables de entorno
cp .env.example BACKEND/.env      # complete los valores; DB_NAME=dentalcare_dev

# 2. Dependencias y base de datos
cd BACKEND
npm install
npm run db:cargar                 # crea dentalcare_dev y carga schema.sql + seed.sql

# 3. Servidor
npm run dev                       # desarrollo (se reinicia al guardar)
npm start                         # producción
```

Verificación: `GET http://localhost:3000/api/v1/health`.

### Bases de datos

| Base | Uso |
|---|---|
| `dentalcare_dev` | Desarrollo (`DB_NAME` en `BACKEND/.env`). `npm run db:cargar` la reinicia con la semilla. |
| `dentalcare_test` | Pruebas de integración. Jest la recrea sola; nunca usa la de desarrollo. |
| `dentalcare_bd` | Base v2 anterior, con datos. **Protegida**: `db:cargar` se niega a tocarla. |

`schema.sql` borra y vuelve a crear sus tablas: ejecútelo solo sobre una base que pueda reiniciar.

## Scripts (en `BACKEND/`)

| Comando | Descripción |
|---|---|
| `npm start` | Inicia el servidor |
| `npm run dev` | Inicia con recarga automática (`node --watch`) |
| `npm run db:cargar` | Carga `schema.sql` + `seed.sql` en `DB_NAME` (sin necesitar el cliente `mysql`) |
| `npm test` | Todas las pruebas (unitarias + integración contra `dentalcare_test`) |
| `npm run test:unit` | Solo unitarias (no necesitan MySQL) |
| `npm run test:integration` | Solo integración (necesitan MySQL) |
| `npm run test:coverage` | Todas las pruebas con reporte de cobertura |
| `npm run recordatorios` | Una pasada de recordatorios de citas (spec 008 · HU-70), para el programador de tareas |
| `npm run cartera` | Una pasada de cartera: cuotas vencidas y planes en mora (spec 010 · HU-88), para el programador de tareas |

## Pruebas de API con Postman y Newman (C8)

En [`postman/`](postman/) están la colección `DentalCare.postman_collection.json` y el entorno `DentalCare.postman_environment.json`. Cada spec tiene su carpeta (`001 - Roles y Permisos`, `002 - Gestión de Usuarios`, `003 - Gestión de Acceso`, `007 - Tratamientos`, `008 - Citas`, `010 - Cobros`) con los casos de éxito y de error (400, 401, 403, 404, 409 y 422). Todas las respuestas se validan contra el contrato C3.

La colección **se genera** con `npm run postman:generar` desde `BACKEND/scripts/generar-postman.js`: cada spec agrega allí su carpeta y no se edita el JSON a mano.

```bash
cd BACKEND
npm run test:postman     # recrea dentalcare_test, levanta la API y corre la colección con Newman
```

**En la app de Postman:**
1. Importe los dos archivos.
2. En el entorno, ponga en `jwtSecret` el valor de `JWT_SECRET` de `BACKEND/.env`. **No suba ese valor a Git.** La colección firma los tokens sola en cada petición.
3. Ejecute `npm run db:cargar` antes de correrla: las carpetas dependen de la semilla y van en orden.

La carpeta `008 - Citas` calcula sus fechas sola: `{{fechaCita}}` es un miércoles hábil a 14 días o más y `{{fechaNavidad}}` es la próxima Navidad. Newman usa `FESTIVOS_MODO=local` para no depender de la red.

La carpeta `010 - Cobros` corre después de la 008: cobra la cita `{{idCita}}` que esa carpeta dejó REALIZADA y calcula `{{fechaPrimeraCuota}}` (hoy + 20 días). Sus peticiones de PDF validan el binario (`%PDF-1.4`); la prueba de contrato C3 de la colección se omite en las respuestas `application/pdf`.

## Autenticación

- **Cabecera**: Todas las rutas de negocio exigen `Authorization: Bearer <jwt>` y un permiso `modulo.accion` (por ejemplo, `roles.crear`).
- **Permisos en cada petición**: Se leen de la base de datos en cada petición, así que retirar un permiso surte efecto de inmediato.
- **Errores**: Sin token o con un token inválido → 401. Sin el permiso → 403.

### Iniciar sesión

```bash
curl -X POST -H "Content-Type: application/json"      -d '{"correo":"admin@dentalcare.com","contrasena":"Admin2026*"}' http://localhost:3000/api/v1/auth/login
```

La respuesta trae `token` (JWT de 8 h), `expiraEn` y el `usuario` con sus `permisos`. Envíe el token en `Authorization: Bearer <token>`.

**Contraseñas de demo de la semilla** (solo para demostración):

| Rol | Usuarios | Contraseña |
|---|---|---|
| Administrador | admin@dentalcare.com | `Admin2026*` |
| Recepcionista | recepcion@dentalcare.com | `Recepcion2026*` |
| Especialista | dr.roberto@dentalcare.com, dra.sofia@dentalcare.com (inactiva) | `Especialista2026*` |
| Paciente | andres.galvis@gmail.com, carolina.villa@hotmail.com | `Paciente2026*` |

**Reglas de la sesión:**
- **Intentos fallidos**: 5 intentos fallidos en 15 minutos bloquean el correo 15 minutos → 429 `CUENTA_BLOQUEADA` con la cabecera `Retry-After`.
- **Cierre de sesión**: Cerrar sesión (`POST /auth/logout`) o restablecer la contraseña invalida **todos** los tokens anteriores del usuario → 401 `SESION_CERRADA`.

### Correo (recuperación de contraseña)

| `CORREO_MODO` | Comportamiento |
|---|---|
| `consola` (por defecto) | El correo, con el enlace de recuperación, se escribe en la consola del servidor. **Solo desarrollo.** |
| `smtp` | Se envía con nodemailer usando `SMTP_HOST`, `SMTP_PORT`, `SMTP_SEGURO`, `SMTP_USER`, `SMTP_PASS` y `CORREO_REMITENTE`. |

El enlace apunta a `${FRONTEND_URL}/restablecer.html?token=…`, vale 1 hora y sirve una sola vez.

## Endpoints

### Spec 001: Roles y permisos

Contrato completo en [`specs/001-roles-permisos/contracts/roles-permisos.api.md`](specs/001-roles-permisos/contracts/roles-permisos.api.md).

| Método | Ruta | Permiso | HU |
|---|---|---|---|
| GET | `/api/v1/roles?page&limit&q&estado` | `roles.ver` | HU-03, HU-05 |
| POST | `/api/v1/roles` | `roles.crear` | HU-01 |
| GET | `/api/v1/roles/:id` | `roles.ver` | HU-02, HU-04 |
| PUT | `/api/v1/roles/:id` (requiere `updatedAt`) | `roles.editar` | HU-02 |
| PATCH | `/api/v1/roles/:id/estado` | `roles.cambiar_estado` | HU-06 |
| DELETE | `/api/v1/roles/:id` | `roles.eliminar` | HU-07 |
| GET | `/api/v1/permisos` | `roles.ver` | HU-08 |
| GET | `/api/v1/roles/:id/permisos` | `roles.ver` | HU-10 |
| PUT | `/api/v1/roles/:id/permisos` | `roles.editar` | HU-08 |
| DELETE | `/api/v1/roles/:id/permisos/:idPermiso` | `roles.editar` | HU-09 |

### Spec 002: Gestión de usuarios

Contrato completo en [`specs/002-gestion-usuarios/contracts/usuarios.api.md`](specs/002-gestion-usuarios/contracts/usuarios.api.md).

| Método | Ruta | Permiso | HU |
|---|---|---|---|
| POST | `/api/v1/usuarios` | `usuarios.crear` | HU-11 |
| GET | `/api/v1/usuarios?page&limit&q&rol&estado` | `usuarios.ver` | HU-12, HU-13 |
| GET | `/api/v1/usuarios/:id` | `usuarios.ver` | HU-14 |
| PUT | `/api/v1/usuarios/:id` (requiere `updatedAt`) | `usuarios.editar` | HU-15 |
| PATCH | `/api/v1/usuarios/:id/estado` | `usuarios.cambiar_estado` | HU-16 |
| DELETE | `/api/v1/usuarios/:id` | `usuarios.eliminar` | HU-17 |
| GET / PUT | `/api/v1/usuarios/me` | solo autenticación | HU-18 |
| GET | `/api/v1/reportes/usuarios?rol&estado&formato=json|csv` | `usuarios.ver` + `usuarios.crear` | HU-19 |

**Reglas de las cuentas:**
- Ninguna respuesta incluye la contraseña; se guarda con bcrypt de costo 10.
- **RN-26**: Cambiar el rol de un usuario, o crear, editar, inactivar o eliminar una cuenta de administrador, exige además `roles.editar` → 403.
- **RN-27**: Siempre queda al menos un administrador activo → 409 `ULTIMO_ADMINISTRADOR`.

**Reporte en CSV:** viaja **dentro** del sobre C3: `data = { nombreArchivo, tipoContenido, contenido }`. El frontend lo descarga con un `Blob`, y el PDF lo genera con su vista de impresión.

### Spec 003: Gestión de acceso

Contrato completo en [`specs/003-gestion-acceso/contracts/acceso.api.md`](specs/003-gestion-acceso/contracts/acceso.api.md).

| Método | Ruta | Acceso | HU |
|---|---|---|---|
| POST | `/api/v1/auth/login` | pública | HU-20 |
| POST | `/api/v1/auth/registro` (paciente, con `autorizaDatosSensibles: true`) | pública | HU-21 |
| POST | `/api/v1/auth/logout` | token | HU-22 |
| POST | `/api/v1/auth/recuperar` (respuesta siempre genérica) | pública | HU-23 |
| POST | `/api/v1/auth/restablecer` | pública (con el token del correo) | HU-23 |

### Spec 007: Tratamientos

Contrato completo en [`specs/007-tratamientos/contracts/tratamientos.api.md`](specs/007-tratamientos/contracts/tratamientos.api.md).

| Método | Ruta | Permiso | HU |
|---|---|---|---|
| GET | `/api/v1/tratamientos?page&limit&q&estado&precioMin&precioMax` | `tratamientos.ver` | HU-54, HU-55 |
| GET | `/api/v1/tratamientos/:id` | `tratamientos.ver` | HU-51 |
| POST | `/api/v1/tratamientos` | `tratamientos.crear` | HU-50 |
| PUT | `/api/v1/tratamientos/:id` (requiere `updatedAt`) | `tratamientos.editar` | HU-51 |
| PATCH | `/api/v1/tratamientos/:id/estado` | `tratamientos.cambiar_estado` | HU-52 |
| DELETE | `/api/v1/tratamientos/:id` | `tratamientos.eliminar` | HU-53 |

**Reglas:**
- **Precio**: En COP como número, mínimo $ 1.000 y con hasta 2 decimales (RN-12). El nombre es único.
- **Eliminar**: Un tratamiento usado no se elimina → 409 `TRATAMIENTO_EN_USO` con `sugerencia: 'desactivar'` (RN-13).

**Para las specs 008 (citas) y 010 (cobros):**
- Antes de crear una cita o un cobro, llamar a `tratamientoService.exigirActivo(idTratamiento)`, que rechaza los inactivos con 409 `TRATAMIENTO_INACTIVO`.
- Registrar el uso con `tratamientoService.usos.registrar('citas' | 'cobros', fn)` para que HU-53 lo detecte.

### Spec 008: Citas

Contrato completo en [`specs/008-citas/contracts/citas.api.md`](specs/008-citas/contracts/citas.api.md).

Además del permiso, cada consulta aplica el **alcance por identidad** (RNF-PRI-03):
- Un paciente solo ve sus citas y un especialista solo su agenda.
- Crear, editar, gestionar tratamientos y eliminar son operaciones de la recepción y la administración.

| Método | Ruta | Acceso | HU |
|---|---|---|---|
| GET | `/api/v1/citas/festivos?anio` | autenticado | FR-027 |
| GET | `/api/v1/citas?desde&hasta&fecha&especialista&paciente&estado&q&page&limit` | `citas.ver` | HU-57, HU-59 |
| GET | `/api/v1/citas/:id` (con `alertas` y `cobro`) | `citas.ver` | HU-58 |
| POST | `/api/v1/citas` | `citas.crear` (personal) | HU-56 |
| PUT | `/api/v1/citas/:id` (requiere `updatedAt`) | `citas.editar` | HU-60 |
| PATCH | `/api/v1/citas/:id/estado` | `citas.cambiar_estado` (el especialista, solo las suyas) | HU-62 |
| DELETE | `/api/v1/citas/:id` | `citas.eliminar` | HU-61 |
| GET · POST | `/api/v1/citas/:id/tratamientos` | `citas.ver` · `citas.editar` | HU-65, HU-63 |
| DELETE | `/api/v1/citas/:id/tratamientos/:idTratamiento` | `citas.editar` | HU-64 |
| GET | `/api/v1/especialistas/:id/disponibilidad?fecha&duracion|tratamiento` | `citas.ver` | HU-56 |
| GET | `/api/v1/especialistas/me/citas` | especialista | HU-66 |
| GET | `/api/v1/disponibilidad?tratamiento&especialista&desde&hasta` (máx. 31 días) | autenticado | HU-68 |
| GET · POST | `/api/v1/pacientes/me/citas` | paciente | HU-67, HU-68 |
| PUT | `/api/v1/pacientes/me/citas/:id` (requiere `updatedAt`) | paciente | HU-69 |
| PATCH | `/api/v1/pacientes/me/citas/:id/cancelacion` | paciente | HU-69 |

**Reglas:**
- **Cruces (RN-14)**: Ni el especialista ni el paciente pueden tener dos citas pendientes que se crucen → 409 `CRUCE_ESPECIALISTA` o `CRUCE_PACIENTE`. Se verifica dentro de una transacción con `SELECT … FOR UPDATE`, así que dos solicitudes simultáneas no toman el mismo espacio. En el portal, el 409 trae `details.alternativas`.
- **Horario**: La cita debe caber en una franja del especialista ese día (o en su novedad vigente) → si no, 409 `FUERA_DE_HORARIO` con `details.franjas`. Sin `horaFin`, se propone el inicio más la suma de las duraciones de los tratamientos.
- **Ventanas**: La recepción no edita una cita a menos de 48 horas (409 `CITA_PROXIMA`, que sugiere cancelarla, RN-15). El paciente no reprograma ni cancela a menos de 24 horas (409 `FUERA_DE_PLAZO`, RN-16).
- **Estados**: Solo se editan las citas `PENDIENTE`. Las `REALIZADA` o `CANCELADA` solo permiten `ver` (campo `acciones`). Para cancelar hay que dar un motivo. Solo se elimina una cita cancelada y sin cobro.

**Festivos (RN-28, FR-026, FR-027):**
- Ninguna cita se agenda ni se mueve a un festivo de Colombia → 422 `FECHA_FESTIVA`, con `details.fecha = "Es festivo: Navidad"`.
- La fuente es [Nager.Date](https://date.nager.at) (`fetch` nativo, sin API key, con caché de 24 h por año). Si no responde, se usa un cálculo local de los 18 festivos de ley (Ley Emiliani y Pascua), que no se guarda en caché.
- **Spec 013 · fallas del proveedor:** `GET /citas/festivos` ya no oculta la falla: responde **504** `PROVEEDOR_TIEMPO_AGOTADO`, **503** `PROVEEDOR_NO_DISPONIBLE` (con `Retry-After` si Nager.Date lo envía) o **502** `PROVEEDOR_RESPUESTA_INVALIDA`. Con `?respaldo=local` acepta el cálculo local y lo indica en `errorProveedor`. Agendar y la disponibilidad siguen usando el respaldo (RN-28) y registran la falla en el log. Contrato: [`specs/013-api-festivos-nager/contracts/festivos.api.md`](specs/013-api-festivos-nager/contracts/festivos.api.md).
- `FESTIVOS_MODO=local` no usa la red (pruebas). `FESTIVOS_EXCLUIR` y `FESTIVOS_INCLUIR` ajustan fechas puntuales: por ejemplo, Nager.Date incluye el 2026-07-13 (Virgen de Chiquinquirá), que el PO debe confirmar.

**Recordatorios (HU-70):** Se envía un correo 24 horas antes de cada cita pendiente (ventana de 23 a 25 h). Si falla, se reintenta hasta 3 veces y la cita queda con `recordatorio: 'FALLIDO'` para que la recepción llame. Hay dos formas de activarlos:
- `npm run recordatorios`: una pasada, para el programador de tareas del sistema operativo.
- `RECORDATORIOS_ACTIVOS=true`: el servidor los envía cada hora. No active ambas.

**Para las compañeras de las specs 004, 005, 006 y 009:** La 008 lee especialistas, horarios, novedades, pacientes, alertas y cobros solo por **puertos** (`BACKEND/src/integraciones/`). Cada puerto trae una implementación por defecto que su spec reemplaza con `configurar(nombre, implementacion)`. También ofrece `citaService.pendientesFuturasDeEspecialista` y `citaService.dePaciente`. Las tablas mínimas que crea, las rutas compartidas en `/especialistas` y `/pacientes` y la semilla están en [`specs/008-citas/contracts/integracion-004-005-006.md`](specs/008-citas/contracts/integracion-004-005-006.md). **Léalo antes de fusionar.**

### Spec 010: Cobros y planes de pago

Contrato completo en [`specs/010-cobros-pagos/contracts/cobros.api.md`](specs/010-cobros-pagos/contracts/cobros.api.md).

| Método | Ruta | Acceso | HU |
|---|---|---|---|
| POST | `/api/v1/cobros` | `cobros.crear` | HU-78, HU-79, HU-80 |
| GET | `/api/v1/cobros?q&paciente&desde&hasta&estado&formaPago&page&limit` (con `meta.totales`) | `cobros.ver` | HU-81, HU-82 |
| GET | `/api/v1/cobros/:id` | `cobros.ver` | HU-81 |
| PATCH | `/api/v1/cobros/:id/anulacion` | `cobros.anular` (administrador) | HU-83 |
| GET | `/api/v1/cobros/:id/pdf?descargar=true` | personal con `cobros.ver` o el paciente dueño | HU-84 |
| POST | `/api/v1/cobros/:id/plan-pago` | `cobros.crear` | HU-86 |
| GET | `/api/v1/planes-pago/:id` | `cobros.ver` | HU-86 |
| POST | `/api/v1/planes-pago/:id/abonos` | `cobros.crear` | HU-87 |
| GET | `/api/v1/pagos/:id/pdf` (comprobante del abono) | personal con `cobros.ver` o el paciente dueño | HU-87 |
| GET | `/api/v1/cuotas?estado=PENDIENTE,VENCIDA&venceHasta` | `cobros.ver` | HU-88 |
| POST | `/api/v1/cuotas/:id/recordatorio` | `cobros.crear` | HU-88 |
| GET | `/api/v1/pacientes/me/cobros` | paciente | HU-85 |
| GET | `/api/v1/pacientes/:id/citas?estado=REALIZADA&cobrada=false` | `citas.ver` + `cobros.ver` | HU-79 |

**Reglas:**
- **Montos (FR-002, SC-001)**: Subtotal, descuento, total, saldos y cuotas los calcula el servidor en centavos enteros; el precio que envíe el cliente se ignora. El descuento va de 0 al subtotal.
- **Contado (FR-003)**: Uno o varios pagos (`EFECTIVO`, `TARJETA`, `TRANSFERENCIA`; la referencia es obligatoria si no es efectivo) que deben sumar **exactamente** el total → si no, 422 `PAGOS_NO_CUADRAN`. El cobro queda `PAGADO` con número consecutivo `CB-000001`.
- **Cita (RN-20)**: Solo se cobran citas `REALIZADA` del mismo paciente, una sola vez (409 `CITA_YA_COBRADA`, garantizado por un UNIQUE en la base de datos). Sin lista de tratamientos se cargan los de la cita con el precio de la cita.
- **Plan de pago (FR-017 a FR-019)**: El cobro `PLAN_PAGO` queda `PENDIENTE`. El plan registra la cuota inicial como primer pago (0 a menos del total), de 1 a `PLAN_MAX_CUOTAS` cuotas (12 por defecto, TBD-04) `QUINCENAL` o `MENSUAL`, en pesos enteros con el ajuste en la última.
- **Abonos (RN-21)**: No superan el saldo (422 `ABONO_MAYOR_AL_SALDO`) y se aplican a la cuota más antigua. Con saldo 0, el plan y el cobro quedan `PAGADO`. Cada abono tiene su comprobante en PDF.
- **Anulación (RN-22)**: Solo el administrador, con motivo. Libera la cita y deja de sumar en los totales. Si el cobro a plazos tiene pagos, exige `devolucion: { metodo, valor, referencia }` por lo abonado (409 `DEVOLUCION_REQUERIDA`). Queda en la bitácora.
- **PDF (HU-84)**: Generador propio sin dependencias (`utils/pdf.js`). Responde `application/pdf` (en línea o adjunto con `?descargar=true`); sus errores sí usan el sobre C3. El encabezado sale de `CONSULTORIO_NOMBRE`, `CONSULTORIO_NIT`, `CONSULTORIO_DIRECCION` y `CONSULTORIO_TELEFONO`.

**Cartera (HU-88):** `GET /cuotas` lista las cuotas que vencen hoy y las vencidas con el celular del paciente, los días de mora y el saldo del plan; «Recordar» envía el correo (503 `CORREO_NO_ENVIADO` si falla). La pasada de mora (cuota vencida → `VENCIDA`, plan → `EN_MORA`) es idempotente y corre:
- Con `npm run cartera`, una vez al día desde el programador de tareas.
- Con `CARTERA_ACTIVA=true`, el servidor la repite cada hora.
- Siempre antes de `GET /cuotas`.

**Para las compañeras de las specs 006, 009 y 012:** La 010 se conecta con el mismo patrón de puertos de la 008. Implementa el puerto `cobros` de la 008 y los verificadores `cobros` (007) y `cobros_pendientes` (002). **Amplía el puerto `pacientes`** con `tipoDocumento`, `celular` y el método `obtenerVarios(ids)`, que la 006 debe incluir al reemplazarlo. También ofrece `cobroService.dePaciente(idPaciente)` y las reglas de ingresos para el tablero (los cobros anulados no suman). Todo está en [`specs/010-cobros-pagos/contracts/integracion-006-009-012.md`](specs/010-cobros-pagos/contracts/integracion-006-009-012.md). **Léalo antes de fusionar.**

## Contrato de respuesta (C3)

Toda respuesta, de éxito o de error, tiene exactamente esta forma:

```json
{ "ok": true,  "data": { }, "meta": null, "error": null }
{ "ok": true,  "data": [ ], "meta": { "page": 1, "limit": 10, "total": 42 }, "error": null }
{ "ok": false, "data": null, "meta": null, "error": { "code": "VALIDACION", "message": "Hay campos inválidos", "details": { "email": "Obligatorio" } } }
```

**DELETE** responde `200 OK` con el sobre completo (`204` no admite cuerpo y rompería C3):

```json
{ "ok": true, "data": { "eliminado": true }, "meta": null, "error": null }
```

| Código | Cuándo |
|---|---|
| 200 | Consulta, actualización o eliminación exitosa |
| 201 | Recurso creado (POST) |
| 400 | Petición mal formada (p. ej. JSON inválido) |
| 401 | Sin token o token inválido/vencido |
| 403 | Sin permiso |
| 404 | No existe |
| 409 | Conflicto (duplicado, estado inválido, regla de negocio) |
| 422 | Validación de campos |
| 429 | Demasiados intentos de inicio de sesión (con `Retry-After`) |
| 500 | Error interno (sin detalles para el cliente) |

## Flujo de trabajo

- **Gitflow (C7):**
  - `main`: solo versiones estables.
  - `develop`: rama de integración.
  - `feature/<NNN-spec>`: una por spec, **creada desde `develop`** y fusionada de vuelta a `develop` por Pull Request revisado.
  - `develop` se fusiona a `main` al cerrar cada entrega.
- **Spec-Driven Development (Spec-Kit):** `/speckit.clarify` → `/speckit.plan` → `/speckit.tasks` → `/speckit.analyze` → `/speckit.implement`.
- **Commits:** Conventional Commits con trazabilidad, p. ej. `feat(roles): crear rol [HU-01][RF-ROL-01]`.
- Cualquier dependencia fuera de la constitución se justifica en el `plan.md` de la spec.
