# Plan de implementación: Pacientes

**Rama**: `feature/006-pacientes`, limpia desde `develop` una vez fusionadas la 003, la 007, la 008 y la 010 (research R-01) | **Fecha**: 2026-11-29 (rev. 2: regla de inmutabilidad) | **Spec**: [spec.md](spec.md)

## Resumen

Ficha completa del paciente (HU-42 a HU-49):
- **Registro**: Desde la recepción, con acudiente obligatorio para menores.
- **Listado y búsqueda**: Por nombre, documento normalizado, celular y estado.
- **Detalle**: Con alertas, próximas citas y saldo.
- **Edición, cambio de estado y eliminación**: El cambio de estado pide confirmación si hay citas pendientes. Solo se elimina un paciente sin registros (RN-11).
- **Portal «Mis datos»**: El paciente ve y edita sus datos de contacto.

**Regla de inmutabilidad**: No se modifica **ningún** archivo de las specs 001, 002, 003, 007, 008 y 010. La 006 solo crea archivos nuevos y **llama** a funciones públicas existentes. Los únicos archivos compartidos que se tocan son:
- `BACKEND/src/routes/index.js`: +1 línea.
- `schema.sql`: sección nueva con 2 tablas al final.

**Identidad**: Sigue en USUARIO + PACIENTE, como hoy (R-02). Los datos nuevos van en las tablas satélite PACIENTE_FICHA y PACIENTE_ACUDIENTE. Así las consultas de la 008 y la 010 no cambian.

## Bloqueo: la rama base

`develop` hoy solo tiene ROL, PERMISO, ROL_PERMISO y USUARIO. **No tiene** lo que la 006 necesita:

| Lo que necesita la 006 | Spec que lo crea | ¿Está en `develop`? |
|---|---|---|
| Tabla PACIENTE, `paciente.model.crearFichaMinima`, `auditoria.service` | 003 (PR #3 abierto) | No |
| `citaService.dePaciente` y `cambiarEstado`, CITA, puerto `alertas` | 008 | No |
| `cobroService.dePaciente`, COBRO | 010 | No |
| `utils/registro-verificadores`, `utils/fechas` (completo) | 007 / 008 | No |

Con una rama desde `develop`, las tablas satélite no tendrían a qué PACIENTE apuntar, `schema.sql` no cargaría y `npm test` fallaría. La 006 tampoco puede crear PACIENTE ella misma: duplicaría la definición de la 003 y generaría un conflicto al fusionar.

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | Ninguna nueva |
| **Almacenamiento** | MySQL 8. Tablas nuevas: PACIENTE_FICHA y PACIENTE_ACUDIENTE. Lee USUARIO y PACIENTE, y solo escribe `PACIENTE.estado` y el borrado (HU-47, HU-48) desde un modelo nuevo |
| **Pruebas** | Archivos nuevos: Jest unitarias + integración contra `dentalcare_test` + carpeta «006 - Pacientes» en Postman |
| **Alcance** | 8 endpoints, 2 tablas, 1 registro de verificadores, 0 archivos existentes modificados (salvo `index.js` y `schema.sql`) |

## Funciones existentes que la 006 llama (sin modificarlas)

| Función | Spec | Para qué |
|---|---|---|
| `usuarioService.validarDatosPersonales`, `normalizar`, `verificarDuplicados` | 002 | Validar la identidad y detectar duplicados (RN-10) |
| `usuarioModel.crear`, `actualizar`, `buscarPorId` | 002 | Crear y editar la identidad en USUARIO |
| `rolModel.idPorNombre('PACIENTE')` | 001 | Rol de la cuenta |
| `pacienteModel.crearFichaMinima`, `buscarPorUsuario` | 003 | Fila PACIENTE; `/me` |
| `auditoria.registrar` | 003 | Bitácora |
| `citaService.dePaciente`, `cambiarEstado` | 008 | Próximas citas; cancelación al inactivar (R-09); verificador `citas` |
| `cobroService.dePaciente` | 010 | Saldo; verificador `cobros` |
| `puertos.alertas.dePaciente` | 008 | Alertas (hasta la 009) |
| `Validador`, `paginar`, `fechas`, `crearRegistro`, `responder`, `ErrorNegocio` | utils | Convenciones del proyecto |

Las firmas exactas (por ejemplo, `usuarioModel.actualizar`) se verifican antes de implementar. Si alguna no sirve tal como está, la 006 escribe su propia consulta en un modelo nuevo y no modifica la existente.

## Constitution Check

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | Las desviaciones forzadas por la inmutabilidad (correo y celular únicos y obligatorios, sin RC, nombre ≤20) quedan documentadas en research R-03 con su solución de fondo. La anamnesis queda en la 009 (R-12) | ⚠️ con desviaciones registradas |
| **II. Capas + REST** | `routes → controllers → services → models`. POST → 201, sobre C3 y listados paginados. `/me` antes de `/:id` | ✅ |
| **III. Seguridad** | `pacientes.*` por endpoint. `/me` por identidad (RNF-PRI-03). La cuenta creada por la recepción tiene una contraseña aleatoria que nadie conoce (R-04). Sin datos clínicos (FR-007). Bitácora. SQL parametrizado | ✅ |
| **IV. Integridad** | Registro, edición y eliminación en transacción. Satélites con FK y CHECK | ✅ |
| **VI. Pruebas** | Los 17 escenarios y los 2 casos límite + las 519 pruebas anteriores sin cambios | ✅ |
| **VII. Simplicidad** | Sin dependencias, sin triggers y sin tocar puertos | ✅ |

### Choques con las pruebas anteriores

| Prueba existente | Riesgo | Cómo se evita |
|---|---|---|
| Todas (519) | Que cambie su código o su semilla | Ningún archivo suyo cambia y `seed.sql` no se toca |
| 001 · `roles.api` HU-04: el rol PACIENTE solo tiene `citas.*` | Dar `pacientes.*` al paciente | No se agrega: `/me` funciona por identidad |
| 001 · HU-04 cuenta `totalUsuariosActivos: 2` del rol PACIENTE | Que los pacientes creados por la 006 cambien el conteo | Cada bloque de pruebas recarga la base (`recrearBaseDePruebas`); la 006 no siembra pacientes |
| 008/010 · `schema.sql` | Romper la carga | Las tablas nuevas van al final, después de PACIENTE |
| Postman 248/248 | La colección se recarga en orden | La carpeta «006» va al final y limpia lo que crea |

## Estructura (solo archivos nuevos, salvo los dos marcados)

```
specs/006-pacientes/   plan.md · research.md · data-model.md · quickstart.md · tasks.md · contracts/pacientes.api.md
schema.sql             (modificado) + sección «Spec 006 · Pacientes»: PACIENTE_FICHA, PACIENTE_ACUDIENTE
BACKEND/src/
├── models/        paciente-gestion.model.js  (listar/contar/buscar sobre USUARIO+PACIENTE+satélites, estado, borrar)
│                  paciente-ficha.model.js    (PACIENTE_FICHA y PACIENTE_ACUDIENTE: upsert, leer)
├── services/      paciente.service.js        (reglas HU-42..HU-49, registro usosPaciente)
├── controllers/   paciente.controller.js · portal-paciente.controller.js (/me)
└── routes/        paciente.routes.js         (/me antes de /:id)
                   index.js (modificado, +1 línea después de paciente-cobros)
BACKEND/tests/unit/        paciente.service.test.js
BACKEND/tests/integration/ pacientes.api.test.js · portal-paciente.api.test.js
```

**Autorizados por el PO (2026-11-29), solo con cambios aditivos**:
- `postman/DentalCare.postman_collection.json`: carpeta «006 - Pacientes». La colección se genera desde `BACKEND/scripts/generar-postman.js` («no edite el JSON a mano»), así que la carpeta se agregó **en el generador**, con un bloque nuevo, 4 variables y 1 elemento en `item`, y después se regeneró el JSON. El diff solo tiene inserciones.
- `CAMBIOS.md`: filas nuevas en la tabla y la sección de desviaciones heredadas de USUARIO con el ajuste sugerido para la 002.

## Complexity Tracking

| Elemento | Por qué se necesita | Alternativa más simple descartada porque… |
|---|---|---|
| **2 tablas satélite** | No se puede alterar PACIENTE ni USUARIO | `ALTER TABLE PACIENTE` toca la definición de la 003 |
| **Cuenta con contraseña aleatoria para cada paciente** | `PACIENTE.id_usuario` es obligatorio y los JOIN de la 008 y la 010 lo exigen | `id_usuario` opcional exige modificar `cita.model`, `cobro.model` e `integracion.model` |
| **Cancelación de citas no atómica (R-09)** | La 006 no escribe en CITA | Un `UPDATE CITA` desde la 006 rompe el desacoplamiento |

## Fases

- **Phase 0**: [research.md](research.md) (rev. 2).
- **Phase 1**: [data-model.md](data-model.md) (rev. 2), [contracts/pacientes.api.md](contracts/pacientes.api.md) (ajustado a R-03) y [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md). Implementado y verificado: Jest 585/585 y Newman 281/281. Pendiente T022 (rama desde `develop` y PR).
