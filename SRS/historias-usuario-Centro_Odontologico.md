# Historias de Usuario — Sistema de Gestión del Consultorio Odontológico (Centro Odontológico (Rionegro))

> **Versión 2.0 — 2026-11-21.** Reemplaza la v1.0 (archivada en `v1.0/`). Cubre el total del proyecto: todas las historias de la matriz Excel (`Matriz Historias de Usuario/Matriz Historias de Usuario_Odontología MDV2.xlsx`), depuradas y redactadas con criterios Given-When-Then, más las historias inferidas de la ficha del proyecto para los procesos que la matriz no cubría. Cada historia referencia los requerimientos funcionales (`RF-`) de `SRS-Centro_Odontologico-v2.0.md` y la spec de GitHub spec-kit (`specs/NNN-modulo/spec.md`) donde se implementa.

## Resumen

**96 historias** (77 de la matriz Excel, 19 inferidas de la ficha) · **227 puntos** de estimación relativa · **12 módulos** (una spec por módulo).

| # | Épica / módulo | Spec | HU | Alta | Media | Baja | Puntos |
|---|---|---|---|---|---|---|---|
| 1 | Roles y permisos | `001-roles-permisos` | HU-01 – HU-10 (10) | 4 | 6 | 0 | 21 |
| 2 | Gestión de usuarios | `002-gestion-usuarios` | HU-11 – HU-19 (9) | 3 | 4 | 2 | 19 |
| 3 | Gestión de acceso | `003-gestion-acceso` | HU-20 – HU-23 (4) | 4 | 0 | 0 | 10 |
| 4 | Especialistas | `004-especialistas` | HU-24 – HU-31 (8) | 4 | 2 | 2 | 14 |
| 5 | Horarios, novedades y asistencia | `005-horarios-novedades` | HU-32 – HU-41 (10) | 2 | 5 | 3 | 20 |
| 6 | Pacientes | `006-pacientes` | HU-42 – HU-49 (8) | 3 | 4 | 1 | 17 |
| 7 | Tratamientos | `007-tratamientos` | HU-50 – HU-55 (6) | 3 | 2 | 1 | 9 |
| 8 | Citas | `008-citas` | HU-56 – HU-70 (15) | 9 | 5 | 1 | 35 |
| 9 | Historia clínica | `009-historia-clinica` | HU-71 – HU-77 (7) | 5 | 2 | 0 | 30 |
| 10 | Cobros y planes de pago | `010-cobros-pagos` | HU-78 – HU-88 (11) | 6 | 5 | 0 | 32 |
| 11 | Insumos | `011-insumos` | HU-89 – HU-90 (2) | 0 | 0 | 2 | 6 |
| 12 | Tablero de indicadores | `012-tablero-indicadores` | HU-91 – HU-96 (6) | 0 | 4 | 2 | 14 |

## Convenciones

- **HU-NN**: identificador estable de la historia en la v2.0. La columna *Excel* indica el código original de la matriz (`HU_xx`, `HU-UM-001`, etc.) y cuántos criterios (CA) traía; *Inferida* significa que la historia no estaba en la matriz y se dedujo de la ficha del proyecto.
- **Origen**: *Matriz Excel* (redactada de nuevo a partir de sus criterios), *Excel + completada* (se agregaron criterios o caminos de error que faltaban) o *Inferida* (nueva).
- **Prioridad** Alta / Media / Baja = P1 / P2 / P3 en las specs. **Estimación** en puntos de historia (Fibonacci 1-2-3-5-8), relativa dentro del proyecto.
- **Criterios de aceptación** en formato Dado / cuando / entonces; cada criterio es una prueba. Toda historia incluye al menos un camino de error.
- **API** y **Interfaz** son la ruta REST y la pantalla sugeridas para implementar la historia (insumo para `/speckit.plan`); el contrato definitivo lo fija el plan de cada spec.

### Definición de Terminado (común a todas las historias)

- Los escenarios de aceptación de la HU pasan como pruebas (colección Postman/Newman o pruebas automatizadas de API) y en la pantalla correspondiente.
- El endpoint valida la entrada en el servidor y responde con el sobre JSON `{ ok, data, meta, error }` y el código HTTP correcto (200/201/204/400/401/403/404/409/422).
- La pantalla valida en línea, muestra mensajes de error junto al campo, funciona de 360 a 1920 px y es operable con teclado.
- Las reglas de negocio (RN) asociadas se aplican en la capa de servicios del backend, no solo en el frontend.
- El commit/PR referencia la HU y los FR/RF que implementa (p. ej. `feat(roles): crear rol [HU-01][RF-ROL-01]`).
- Ningún secreto queda en el repositorio; los datos personales se tratan según Ley 1581 de 2012.

## Épica 1: Roles y permisos

> Proceso: Configuración · Spec: `specs/001-roles-permisos/spec.md` · SRS §4.1 · Actores: Administrador

Administra los roles y los permisos que cada rol tiene sobre los módulos; un módulo puede tener varios permisos (ver, crear, editar, cambiar estado, eliminar).

### HU-01 — Registrar un rol

**Como** Administrador  
**quiero** registrar un rol con nombre, descripción, estado y permisos  
**para** configurar los accesos al aplicativo

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Excel + completada | HU01.1.1 (4 CA) | RF-ROL-01, RF-ROL-02 |

**Criterios de aceptación**

1. **Dado** que ingreso el nombre «Auxiliar», una descripción de hasta 120 caracteres y selecciono al menos un permiso, **cuando** guardo, **entonces** el sistema crea el rol y muestra «Rol registrado».
2. **Dado** un nombre ya registrado, **cuando** guardo, **entonces** el sistema responde «Ya existe un rol con ese nombre» (409).
3. **Dado** campos vacíos, un nombre de más de 40 caracteres o ningún permiso, **cuando** guardo, **entonces** el sistema muestra el error junto al campo (422).

- **Datos:** nombre (3–40, único); descripcion (≤120); estado (activo | inactivo); permisos (≥1)
- **Interfaz:** Configuración › Roles › Nuevo rol
- **API:** `POST /api/v1/roles`

### HU-02 — Editar un rol

**Como** Administrador  
**quiero** editar el nombre, la descripción y los permisos de un rol  
**para** actualizar sus accesos

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Excel + completada | HU01.1.2 (3 CA) | RF-ROL-03, RF-ROL-04, RF-ROL-05 |

**Criterios de aceptación**

1. **Dado** un rol, **cuando** abro Editar, **entonces** el formulario muestra sus datos y permisos actuales y puedo seleccionar o deseleccionar permisos.
2. **Dado** cambios válidos, **cuando** guardo, **entonces** el sistema actualiza el rol y muestra «Rol actualizado».
3. **Dado** que el formulario lleva abierto más de 20 minutos y otro usuario modificó el rol, **cuando** guardo, **entonces** el sistema responde 409 y pide recargar los datos.
4. **Dado** un campo vacío o un nombre duplicado, **cuando** guardo, **entonces** el sistema lo indica (422/409).

- **Interfaz:** Configuración › Roles › Editar
- **API:** `GET /api/v1/roles/:id`; `PUT /api/v1/roles/:id`

### HU-03 — Listar roles

**Como** Administrador  
**quiero** ver los roles en una tabla con su estado y acciones  
**para** visualizar la información de forma organizada

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU01.1.3 (4 CA) | RF-ROL-06 |

**Criterios de aceptación**

1. **Dado** roles registrados, **cuando** abro Roles, **entonces** veo una tabla con nombre, estado y acciones (ver, editar, eliminar), con los inactivos diferenciados visualmente.
2. **Dado** un rol inactivo, **cuando** reviso sus acciones, **entonces** solo están habilitadas Ver y Activar.

- **Interfaz:** Configuración › Roles (listado)
- **API:** `GET /api/v1/roles?page&limit&estado`

### HU-04 — Ver el detalle de un rol

**Como** Administrador  
**quiero** ver la información de un rol  
**para** conocer sus usuarios, módulos y permisos

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU0.1.1.0 (5 CA) | RF-ROL-07 |

**Criterios de aceptación**

1. **Dado** un rol, **cuando** abro su detalle, **entonces** veo nombre, descripción, usuarios asociados, y módulos con sus permisos, y un botón Editar.
2. **Dado** un id inexistente, **cuando** abro el detalle, **entonces** veo «Rol no encontrado» (404).

- **Interfaz:** Configuración › Roles › Detalle
- **API:** `GET /api/v1/roles/:id`

### HU-05 — Buscar roles

**Como** Administrador  
**quiero** buscar roles por nombre y estado  
**para** encontrar la información que necesito

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU01.1.9 (3 CA) | RF-ROL-08 |

**Criterios de aceptación**

1. **Dado** roles, **cuando** busco «aux» y filtro por activos, **entonces** la tabla muestra solo los que coinciden.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo «No se encontraron roles».

- **Interfaz:** Configuración › Roles (buscador)
- **API:** `GET /api/v1/roles?q&estado`

### HU-06 — Cambiar el estado de un rol

**Como** Administrador  
**quiero** activar o desactivar un rol  
**para** controlar su uso

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel | HU01.1.5 (3 CA) | RF-ROL-09, RF-ROL-10, RF-ROL-11 |

**Criterios de aceptación**

1. **Dado** un rol activo con 3 usuarios, **cuando** lo desactivo, **entonces** el sistema me pide confirmar indicando que se desactivarán 3 usuarios; al confirmar, rol y usuarios quedan inactivos.
2. **Dado** un rol inactivo, **cuando** lo activo y confirmo, **entonces** queda activo (sus usuarios se reactivan uno a uno desde Usuarios).
3. **Dado** un rol base, **cuando** intento desactivarlo, **entonces** el sistema lo impide.

- **Interfaz:** Configuración › Roles (acción Cambiar estado)
- **API:** `PATCH /api/v1/roles/:id/estado`

### HU-07 — Eliminar un rol

**Como** Administrador  
**quiero** eliminar un rol que no se usa  
**para** mantener organizada la información

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU01.1.4 (3 CA) | RF-ROL-12, RF-ROL-13 |

**Criterios de aceptación**

1. **Dado** un rol sin usuarios, **cuando** lo elimino y confirmo, **entonces** se elimina y la lista se actualiza.
2. **Dado** un rol con usuarios activos, **cuando** intento eliminarlo, **entonces** el sistema lo impide (409).
3. **Dado** un rol base, **cuando** intento eliminarlo, **entonces** el sistema lo impide.

- **Interfaz:** Configuración › Roles (acción Eliminar)
- **API:** `DELETE /api/v1/roles/:id`

### HU-08 — Asignar permisos a un rol

**Como** Administrador  
**quiero** asignar permisos de los módulos a un rol  
**para** autorizar el acceso a partes de la aplicación

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel | HU01.1.6 (3 CA) | RF-ROL-14, RF-ROL-15 |

**Criterios de aceptación**

1. **Dado** un rol, **cuando** abro Asignar permisos, **entonces** veo todos los permisos del catálogo agrupados por módulo y puedo marcar más de uno por módulo.
2. **Dado** que marco «citas.ver» y «citas.crear», **cuando** guardo, **entonces** quedan asociados al rol.
3. **Dado** que intento guardar sin ningún permiso, **cuando** confirmo, **entonces** el sistema lo rechaza (422).

- **Interfaz:** Configuración › Roles › Permisos
- **API:** `GET /api/v1/permisos`; `PUT /api/v1/roles/:id/permisos`

### HU-09 — Retirar un permiso de un rol

**Como** Administrador  
**quiero** retirar un permiso asignado a un rol  
**para** quitarle un acceso

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU01.1.7 (3 CA) | RF-ROL-16, RF-ROL-17 |

**Criterios de aceptación**

1. **Dado** un permiso asociado, **cuando** lo retiro, **entonces** se desasocia del rol y los usuarios con ese rol pierden la función en su siguiente petición.
2. **Dado** que es el último permiso del rol, **cuando** intento retirarlo, **entonces** el sistema lo impide (409).

- **Interfaz:** Configuración › Roles › Permisos (Retirar)
- **API:** `DELETE /api/v1/roles/:id/permisos/:idPermiso`

### HU-10 — Listar los permisos de un rol

**Como** Administrador  
**quiero** ver los permisos asociados a un rol con su módulo  
**para** visualizar sus accesos

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU01.1.8 (3 CA) | RF-ROL-18 |

**Criterios de aceptación**

1. **Dado** un rol, **cuando** abro Permisos, **entonces** veo una tabla con permiso y nombre del módulo, y casillas para seleccionar o deseleccionar cada permiso del módulo.

- **Interfaz:** Configuración › Roles › Permisos
- **API:** `GET /api/v1/roles/:id/permisos`

## Épica 2: Gestión de usuarios

> Proceso: Usuarios · Spec: `specs/002-gestion-usuarios/spec.md` · SRS §4.2 · Actores: Administrador, Recepcionista, Especialista, Paciente

Administra las cuentas del personal y de los pacientes. Las historias de la matriz para «Administrador» y «Usuario» sobre la misma acción se unifican.

### HU-11 — Registrar un usuario

**Como** Administrador  
**quiero** registrar un usuario con sus datos, rol y contraseña  
**para** crearle una cuenta

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel | HU02.1.2 (7 CA) | RF-USR-01, RF-USR-02 |

**Criterios de aceptación**

1. **Dado** nombre, apellido, correo, tipo y número de documento, celular, dirección, ciudad, rol y contraseña válidos, **cuando** guardo, **entonces** el sistema crea el usuario activo y muestra «Usuario registrado».
2. **Dado** un correo, celular o documento ya registrados, **cuando** guardo, **entonces** el sistema responde 409 indicando cuál.
3. **Dado** un campo vacío o sin rol, **cuando** guardo, **entonces** el sistema lo señala (422).

- **Datos:** nombre (≤20); apellido (≤40); correo (≤40, único); tipo_documento; numero_documento (≤13, único); celular (10–12 dígitos, único); direccion (≤50); ciudad (≤40); id_rol (activo); contraseña (8–30, al menos una mayúscula y un número)
- **Interfaz:** Configuración › Usuarios › Nuevo usuario
- **API:** `POST /api/v1/usuarios`

### HU-12 — Listar usuarios

**Como** Administrador o Recepcionista  
**quiero** ver la tabla de usuarios  
**para** conocer los usuarios registrados

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel (HU02.1.4 y HU02.1.8 son la misma historia para dos roles) | HU02.1.4 (3 CA), HU02.1.8 (3 CA) | RF-USR-03 |

**Criterios de aceptación**

1. **Dado** usuarios, **cuando** abro Usuarios, **entonces** veo nombre, apellido, identificación, correo, teléfono, rol, estado y acciones, con los inactivos diferenciados y con acciones limitadas.

- **Interfaz:** Configuración › Usuarios (listado)
- **API:** `GET /api/v1/usuarios?page&limit`

### HU-13 — Buscar usuarios

**Como** Administrador o Recepcionista  
**quiero** buscar usuarios por nombre, apellido, identificación, correo, rol, teléfono o estado  
**para** filtrar la información

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU02.1.1 y HU02.1.10) | HU02.1.1 (5 CA), HU02.1.10 (3 CA) | RF-USR-04 |

**Criterios de aceptación**

1. **Dado** el buscador, **cuando** escribo «1036», **entonces** la tabla muestra solo los usuarios cuyos campos contienen ese texto.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo «No se encontraron usuarios».

- **Interfaz:** Configuración › Usuarios (buscador)
- **API:** `GET /api/v1/usuarios?q&rol&estado`

### HU-14 — Ver el detalle de un usuario

**Como** Administrador o Recepcionista  
**quiero** ver toda la información de un usuario  
**para** consultarla completa

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel (HU02.1.0 y HU02.1.7) | HU02.1.0 (3 CA), HU02.1.7 (2 CA) | RF-USR-05 |

**Criterios de aceptación**

1. **Dado** un usuario, **cuando** abro su detalle, **entonces** veo todos sus datos excepto la contraseña.
2. **Dado** un error al cargar, **cuando** abro el detalle, **entonces** veo un mensaje de error claro.

- **Interfaz:** Configuración › Usuarios › Detalle
- **API:** `GET /api/v1/usuarios/:id`

### HU-15 — Editar un usuario

**Como** Administrador o Recepcionista  
**quiero** editar los datos de un usuario  
**para** mantener su información actualizada

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Matriz Excel (HU02.1.3 y HU02.1.9) | HU02.1.3 (7 CA), HU02.1.9 (5 CA) | RF-USR-06, RF-USR-07 |

**Criterios de aceptación**

1. **Dado** un usuario activo, **cuando** cambio su celular y ciudad y guardo, **entonces** el sistema actualiza los datos y lo confirma.
2. **Dado** un usuario inactivo, **cuando** intento editarlo, **entonces** el sistema lo impide.
3. **Dado** campos vacíos o datos duplicados, **cuando** guardo, **entonces** el sistema lo indica (422/409).
4. **Dado** el formulario abierto más de 20 minutos, **cuando** guardo, **entonces** el sistema pide recargar (409).

- **Interfaz:** Configuración › Usuarios › Editar
- **API:** `PUT /api/v1/usuarios/:id`

### HU-16 — Cambiar el estado de un usuario

**Como** Administrador o Recepcionista  
**quiero** activar o desactivar un usuario en cualquier momento  
**para** controlar su acceso

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel (HU02.1.5 y HU02.1.11) | HU02.1.5 (5 CA), HU02.1.11 (5 CA) | RF-USR-08, RF-USR-09 |

**Criterios de aceptación**

1. **Dado** un usuario activo, **cuando** lo desactivo y confirmo, **entonces** queda inactivo y no puede iniciar sesión ni realizar acciones.
2. **Dado** un usuario inactivo, **cuando** lo activo y confirmo, **entonces** recupera el acceso.
3. **Dado** un especialista con citas futuras, **cuando** intento desactivarlo, **entonces** el sistema advierte y lista las citas a reasignar.

- **Interfaz:** Configuración › Usuarios (acción Cambiar estado)
- **API:** `PATCH /api/v1/usuarios/:id/estado`

### HU-17 — Eliminar un usuario

**Como** Administrador  
**quiero** eliminar un usuario que ya no se necesita  
**para** retirar información no útil

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 2 pts | Matriz Excel | HU02.1.6 (5 CA) | RF-USR-10 |

**Criterios de aceptación**

1. **Dado** un usuario inactivo sin citas ni cobros pendientes, **cuando** lo elimino y confirmo, **entonces** se elimina y veo «Usuario eliminado».
2. **Dado** un usuario activo o con acciones pendientes, **cuando** intento eliminarlo, **entonces** el sistema lo impide con el motivo (409).

- **Interfaz:** Configuración › Usuarios (acción Eliminar)
- **API:** `DELETE /api/v1/usuarios/:id`

### HU-18 — Ver y editar mi información

**Como** Usuario autenticado  
**quiero** ver y actualizar mis datos personales  
**para** mantenerlos al día

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU02.1.12 y HU02.1.13) | HU02.1.12 (2 CA), HU02.1.13 (4 CA) | RF-USR-11 |

**Criterios de aceptación**

1. **Dado** que inicié sesión, **cuando** abro Mi perfil, **entonces** veo mis datos completos.
2. **Dado** Mi perfil, **cuando** edito mi celular y dirección y guardo, **entonces** se actualizan; mi rol no es editable.
3. **Dado** un campo vacío, **cuando** guardo, **entonces** el sistema lo impide.

- **Interfaz:** Mi perfil
- **API:** `GET /api/v1/usuarios/me`; `PUT /api/v1/usuarios/me`

### HU-19 — Generar el reporte de usuarios

**Como** Administrador  
**quiero** generar un reporte de usuarios por rol y estado  
**para** revisar las cuentas del consultorio

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 2 pts | Inferida (ficha §Alcance — generación de reportes de los usuarios) | Inferida de la ficha del proyecto | RF-USR-12 |

**Criterios de aceptación**

1. **Dado** usuarios, **cuando** genero el reporte filtrando por rol, **entonces** veo la lista con totales por estado y puedo exportarla a PDF o CSV.

- **Interfaz:** Configuración › Usuarios › Reporte
- **API:** `GET /api/v1/reportes/usuarios?rol&estado&formato`

## Épica 3: Gestión de acceso

> Proceso: Usuarios · Spec: `specs/003-gestion-acceso/spec.md` · SRS §4.3 · Actores: Administrador, Recepcionista, Especialista, Paciente

Controla el ingreso al sistema con correo y contraseña, el registro de pacientes y la recuperación de contraseña por correo.

### HU-20 — Iniciar sesión

**Como** Usuario registrado  
**quiero** iniciar sesión con mi correo y contraseña  
**para** usar las funciones del aplicativo

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel | HU02.2.1 (5 CA) | RF-ACC-01, RF-ACC-02, RF-ACC-03 |

**Criterios de aceptación**

1. **Dado** un correo registrado en una cuenta activa y la contraseña correcta, **cuando** ingreso, **entonces** el sistema crea la sesión y me lleva al inicio de mi rol.
2. **Dado** datos que no coinciden con los registrados, **cuando** ingreso, **entonces** veo «Correo o contraseña incorrectos» (401).
3. **Dado** una cuenta desactivada, **cuando** ingreso, **entonces** veo «Su cuenta está inactiva. Comuníquese con el consultorio».
4. **Dado** 5 intentos fallidos en 15 minutos, **cuando** intento de nuevo, **entonces** el sistema bloquea el correo 15 minutos.

- **Interfaz:** Inicio de sesión
- **API:** `POST /api/v1/auth/login`

### HU-21 — Crear mi cuenta como paciente

**Como** Paciente  
**quiero** registrarme con mis datos y una contraseña  
**para** agendar y consultar mis citas en línea

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel (HU02.2.2 y HU_07.1.16 describen el mismo registro) | HU02.2.2 (5 CA), HU_07.1.16 | RF-ACC-04, RF-ACC-05, RF-ACC-06 |

**Criterios de aceptación**

1. **Dado** nombre, apellido, tipo y número de documento, correo, celular, dirección, ciudad, contraseña válida y la autorización de datos sensibles, **cuando** me registro, **entonces** el sistema crea mi usuario con rol Paciente y mi ficha de paciente y muestra «Registro exitoso».
2. **Dado** una contraseña de menos de 8 caracteres o sin mayúscula, **cuando** me registro, **entonces** el sistema lo rechaza indicando la regla.
3. **Dado** un correo o documento ya registrado, **cuando** me registro, **entonces** el sistema responde 409.
4. **Dado** que la recepción ya me había registrado como paciente con el mismo documento, **cuando** creo la cuenta, **entonces** se vincula a mi ficha existente.

- **Interfaz:** Registro de paciente
- **API:** `POST /api/v1/auth/registro`

### HU-22 — Cerrar sesión

**Como** Usuario autenticado  
**quiero** cerrar mi sesión  
**para** finalizarla de forma segura

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 1 pts | Matriz Excel | HU02.2.3 (3 CA) | RF-ACC-07 |

**Criterios de aceptación**

1. **Dado** una sesión activa, **cuando** cierro sesión, **entonces** el sistema la invalida y me redirige a Iniciar sesión.
2. **Dado** la sesión cerrada, **cuando** intento usar una función, **entonces** el sistema exige una nueva sesión (401).

- **Interfaz:** Menú de usuario › Cerrar sesión
- **API:** `POST /api/v1/auth/logout`

### HU-23 — Recuperar mi contraseña

**Como** Usuario registrado  
**quiero** recuperar mi contraseña con el correo de mi cuenta  
**para** volver a tener acceso

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel | HU02.2.4 (6 CA) | RF-ACC-08, RF-ACC-09, RF-ACC-10 |

**Criterios de aceptación**

1. **Dado** el correo de una cuenta activa, **cuando** solicito recuperar, **entonces** recibo un enlace válido por 1 hora y de un solo uso.
2. **Dado** el enlace vigente, **cuando** ingreso la nueva contraseña y su confirmación iguales, **entonces** se actualiza y recibo un correo de confirmación del cambio.
3. **Dado** que la confirmación no coincide, el enlace ya se usó o venció, **cuando** intento cambiarla, **entonces** el sistema lo rechaza con el motivo.

- **Interfaz:** Recuperar contraseña; Restablecer contraseña
- **API:** `POST /api/v1/auth/recuperar`; `POST /api/v1/auth/restablecer`

## Épica 4: Especialistas

> Proceso: Gestión de personal · Spec: `specs/004-especialistas/spec.md` · SRS §4.4 · Actores: Administrador, Especialista

Gestiona la información del personal especializado: datos personales y de contacto, especialidad, registro profesional y fecha de contrato, con su cuenta de acceso.

### HU-24 — Registrar un especialista

**Como** Administrador  
**quiero** registrar un especialista con sus datos personales, contrato y cuenta de acceso  
**para** darle acceso al sistema y llevar el registro del personal

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Excel + completada | HU_13.1.4 (5 CA) | RF-ESP-01, RF-ESP-02 |

**Criterios de aceptación**

1. **Dado** nombre, apellido, fecha de nacimiento, fecha de contrato, tipo y número de documento, celular, correo, contraseña, tipo odontólogo, especialidad y registro profesional, **cuando** guardo, **entonces** el sistema crea el especialista activo y su usuario con rol Especialista.
2. **Dado** un documento o correo ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** campos vacíos o datos incorrectos (menor de edad, fecha de contrato futura de más de 30 días), **cuando** guardo, **entonces** el sistema no crea el especialista (422).

- **Datos:** nombre y apellido (≤50); fecha_nacimiento (≥18 años); fecha_contrato; tipo_documento (CC, CE); numero_documento (≤14, único); celular (≤14); correo (≤40, único); tipo; especialidad (≤60); registro_profesional (obligatorio si tipo es odontólogo o especialista); contraseña
- **Interfaz:** Especialistas › Nuevo especialista
- **API:** `POST /api/v1/especialistas`

### HU-25 — Listar especialistas

**Como** Administrador  
**quiero** ver la lista de especialistas  
**para** mantener la información accesible y organizada

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Excel + completada | HU_13.1.1 (5 CA) | RF-ESP-03 |

**Criterios de aceptación**

1. **Dado** especialistas, **cuando** abro Especialistas, **entonces** veo nombre, identificación, teléfono, correo, tipo, estado y acciones, diferenciando los inactivos.
2. **Dado** que no hay especialistas, **cuando** abro el listado, **entonces** veo «No hay especialistas registrados».

- **Interfaz:** Especialistas (listado)
- **API:** `GET /api/v1/especialistas?page&limit&estado`

### HU-26 — Buscar especialistas

**Como** Administrador  
**quiero** buscar especialistas por nombre, identificación y estado  
**para** encontrar rápidamente la información

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU_13.1.2 (3 CA) | RF-ESP-04 |

**Criterios de aceptación**

1. **Dado** el buscador, **cuando** escribo un nombre o documento y filtro por estado, **entonces** veo los coincidentes o «No se encontraron especialistas».

- **Interfaz:** Especialistas (buscador)
- **API:** `GET /api/v1/especialistas?q&estado&tipo`

### HU-27 — Ver el detalle de un especialista

**Como** Administrador  
**quiero** ver toda la información de un especialista  
**para** estar al tanto de sus datos

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU_13.1.3 (2 CA) | RF-ESP-05 |

**Criterios de aceptación**

1. **Dado** un especialista, **cuando** abro su detalle, **entonces** veo sus datos organizados por secciones (personales, profesionales, contacto), su horario semanal y sus próximas citas.

- **Interfaz:** Especialistas › Detalle
- **API:** `GET /api/v1/especialistas/:id`

### HU-28 — Editar un especialista

**Como** Administrador  
**quiero** editar la información de un especialista  
**para** mantenerla organizada y actualizada

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel | HU_13.1.5 (6 CA) | RF-ESP-06 |

**Criterios de aceptación**

1. **Dado** un especialista, **cuando** cambio su celular y especialidad, **entonces** el sistema guarda los cambios.
2. **Dado** un nuevo documento o correo ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** campos vacíos o incorrectos, **cuando** guardo, **entonces** el sistema no edita (422).

- **Interfaz:** Especialistas › Editar
- **API:** `PUT /api/v1/especialistas/:id`

### HU-29 — Cambiar el estado de un especialista

**Como** Administrador  
**quiero** activar o desactivar un especialista  
**para** limitar sus funciones cuando no esté trabajando

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel | HU_13.1.6 (3 CA) | RF-ESP-07, RF-ESP-08 |

**Criterios de aceptación**

1. **Dado** un especialista sin citas pendientes, **cuando** lo desactivo y confirmo, **entonces** queda inactivo, su usuario se inactiva y no aparece para agendar.
2. **Dado** un especialista con citas pendientes, **cuando** intento desactivarlo, **entonces** el sistema lista las citas y pide reasignarlas o cancelarlas primero (409).

- **Interfaz:** Especialistas (acción Cambiar estado)
- **API:** `PATCH /api/v1/especialistas/:id/estado`

### HU-30 — Eliminar un especialista

**Como** Administrador  
**quiero** eliminar el registro de un especialista desactivado  
**para** mantener el orden del sistema

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 2 pts | Matriz Excel | HU_13.1.7 (4 CA) | RF-ESP-09 |

**Criterios de aceptación**

1. **Dado** un especialista inactivo sin citas, **cuando** lo elimino y confirmo, **entonces** se elimina y veo «Especialista eliminado».
2. **Dado** un especialista activo, con citas pendientes o con historias clínicas firmadas, **cuando** intento eliminarlo, **entonces** el sistema lo impide (409).

- **Interfaz:** Especialistas (acción Eliminar)
- **API:** `DELETE /api/v1/especialistas/:id`

### HU-31 — Ver mi información como especialista

**Como** Especialista  
**quiero** ver la información que el consultorio tiene sobre mí  
**para** verificar que esté correcta

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 1 pts | Matriz Excel | HU_13.1.13 (2 CA) | RF-ESP-10 |

**Criterios de aceptación**

1. **Dado** que inicié sesión como Especialista, **cuando** abro Mi información, **entonces** veo mis datos organizados y mi horario.

- **Interfaz:** Portal del especialista › Mi información
- **API:** `GET /api/v1/especialistas/me`

## Épica 5: Horarios, novedades y asistencia

> Proceso: Gestión de personal · Spec: `specs/005-horarios-novedades/spec.md` · SRS §4.5 · Actores: Administrador, Recepcionista, Especialista

Define el horario semanal de atención de cada especialista (base de la agenda), registra las novedades puntuales de horario y controla la asistencia del personal.

### HU-32 — Configurar el horario de un especialista

**Como** Administrador  
**quiero** registrar las franjas semanales de atención de un especialista  
**para** que la agenda solo ofrezca citas cuando el especialista atiende

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Inferida (ficha §Alcance — control de horarios y gestión de turnos; recurso /horarios de la Evidencia 2) | Inferida de la ficha del proyecto | RF-HOR-01, RF-HOR-02 |

**Criterios de aceptación**

1. **Dado** un especialista activo, **cuando** registro lunes de 08:00 a 12:00 y de 14:00 a 18:00 en el consultorio 2, **entonces** las dos franjas quedan activas y la agenda las muestra disponibles.
2. **Dado** una franja de 10:00 a 13:00 el mismo lunes, **cuando** la registro, **entonces** el sistema la rechaza por superposición (409).
3. **Dado** una hora de fin anterior o igual a la de inicio, **cuando** guardo, **entonces** el sistema la rechaza (422).

- **Datos:** id_especialista (activo); dia_semana (1–7); hora_inicio y hora_fin (HH:MM, fin > inicio, dentro de 06:00–21:00); consultorio (≤20)
- **Interfaz:** Especialistas › Detalle › Horario semanal
- **API:** `POST /api/v1/horarios`

### HU-33 — Consultar, editar e inactivar horarios

**Como** Administrador o Recepcionista  
**quiero** consultar los horarios de los especialistas y ajustarlos  
**para** mantener la agenda alineada con la disponibilidad real

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Inferida (gestión completa del recurso Horarios) | Inferida de la ficha del proyecto | RF-HOR-03, RF-HOR-04 |

**Criterios de aceptación**

1. **Dado** horarios registrados, **cuando** filtro por especialista o por día, **entonces** veo las franjas con hora de inicio, fin, consultorio y estado.
2. **Dado** una franja sin citas futuras, **cuando** cambio su hora de fin o la inactivo, **entonces** el cambio se aplica a la agenda.
3. **Dado** una franja con citas futuras que quedarían por fuera, **cuando** intento reducirla o inactivarla, **entonces** el sistema lista las citas afectadas y lo impide hasta reasignarlas (409).

- **Interfaz:** Horarios (listado por especialista)
- **API:** `GET /api/v1/horarios?especialista&dia&estado`; `GET /api/v1/horarios/:id`; `PUT /api/v1/horarios/:id`; `DELETE /api/v1/horarios/:id (inactivación lógica)`

### HU-34 — Registrar una novedad de horario

**Como** Administrador  
**quiero** registrar una novedad de entrada y salida de un especialista en una fecha con su motivo  
**para** reflejar los cambios puntuales de horario

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Excel + completada | HU_08.1.4 (5 CA) | RF-HOR-05, RF-HOR-06, RF-HOR-07 |

**Criterios de aceptación**

1. **Dado** un especialista, **cuando** registro para el 10/12/2026 entrada 13:00 y salida 18:00 con motivo «Capacitación en la mañana», **entonces** la novedad queda pendiente y la agenda de ese día usa ese horario.
2. **Dado** una jornada menor a 3 horas entre entrada y salida, **cuando** guardo, **entonces** el sistema la rechaza (422).
3. **Dado** citas agendadas fuera del nuevo horario, **cuando** guardo, **entonces** el sistema las lista para reprogramarlas.

- **Interfaz:** Horarios › Novedades › Nueva novedad
- **API:** `POST /api/v1/novedades`

### HU-35 — Listar novedades

**Como** Administrador o Especialista  
**quiero** ver las novedades registradas  
**para** tener conocimiento y orden sobre ellas

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_08.1.1 administrador y HU_08.1.15 especialista) | HU_08.1.1 (5 CA), HU_08.1.15 (5 CA) | RF-HOR-08, RF-HOR-09 |

**Criterios de aceptación**

1. **Dado** novedades, **cuando** abro la lista, **entonces** veo especialista, fecha, hora de entrada, hora de salida, motivo, estado y acciones, diferenciando las canceladas o terminadas.
2. **Dado** que soy Especialista, **cuando** abro Mis novedades, **entonces** solo veo las mías.
3. **Dado** que no hay novedades, **cuando** abro la lista, **entonces** veo un mensaje que lo indica.

- **Interfaz:** Horarios › Novedades; Portal del especialista › Mis novedades
- **API:** `GET /api/v1/novedades?page&limit`; `GET /api/v1/especialistas/me/novedades`

### HU-36 — Ver el detalle de una novedad

**Como** Administrador o Especialista  
**quiero** ver la información completa de una novedad  
**para** conocer los cambios de horario

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 1 pts | Matriz Excel (HU_08.1.2 y HU_08.1.14) | HU_08.1.2 (2 CA), HU_08.1.14 (2 CA) | RF-HOR-10 |

**Criterios de aceptación**

1. **Dado** una novedad, **cuando** abro su detalle, **entonces** veo todos sus datos y las citas del día.

- **Interfaz:** Horarios › Novedades › Detalle
- **API:** `GET /api/v1/novedades/:id`

### HU-37 — Buscar novedades

**Como** Administrador  
**quiero** buscar novedades por especialista, fecha y estado  
**para** filtrarlas rápidamente

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 1 pts | Matriz Excel | HU_08.1.3 (4 CA) | RF-HOR-11 |

**Criterios de aceptación**

1. **Dado** el buscador, **cuando** filtro por especialista y rango de fechas, **entonces** veo solo las coincidentes o un mensaje si no hay.

- **Interfaz:** Horarios › Novedades (buscador)
- **API:** `GET /api/v1/novedades?especialista&desde&hasta&estado`

### HU-38 — Editar una novedad

**Como** Administrador  
**quiero** modificar los datos de una novedad  
**para** mantenerla actualizada

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU_08.1.5 (4 CA) | RF-HOR-12 |

**Criterios de aceptación**

1. **Dado** una novedad pendiente, **cuando** cambio su hora de salida y guardo, **entonces** se actualiza y veo «Novedad modificada exitosamente».
2. **Dado** una novedad cancelada o terminada, **cuando** intento editarla, **entonces** el sistema lo impide.

- **Interfaz:** Horarios › Novedades › Editar
- **API:** `PUT /api/v1/novedades/:id`

### HU-39 — Eliminar una novedad

**Como** Administrador  
**quiero** eliminar una novedad registrada por error  
**para** evitar confusiones

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 1 pts | Matriz Excel | HU_08.1.6 (4 CA) | RF-HOR-13 |

**Criterios de aceptación**

1. **Dado** una novedad pendiente, **cuando** la elimino y confirmo, **entonces** se elimina y la agenda vuelve al horario semanal.
2. **Dado** una novedad vigente o terminada, **cuando** intento eliminarla, **entonces** el sistema sugiere cancelarla en su lugar (409).

- **Interfaz:** Horarios › Novedades (acción Eliminar)
- **API:** `DELETE /api/v1/novedades/:id`

### HU-40 — Cambiar el estado de una novedad

**Como** Administrador  
**quiero** marcar una novedad como vigente, cancelada o terminada  
**para** registrar si sigue aplicando

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU_08.1.7 (4 CA) | RF-HOR-14 |

**Criterios de aceptación**

1. **Dado** una novedad pendiente, **cuando** la cambio a vigente y confirmo, **entonces** queda vigente.
2. **Dado** una novedad en estado distinto de pendiente, **cuando** intento cambiar su estado a uno anterior, **entonces** el sistema lo impide y limita sus acciones.

- **Interfaz:** Horarios › Novedades (acción Cambiar estado)
- **API:** `PATCH /api/v1/novedades/:id/estado`

### HU-41 — Registrar la asistencia del personal

**Como** Recepcionista o Especialista  
**quiero** registrar la hora de llegada y de salida de cada especialista  
**para** monitorear la asistencia del personal

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Inferida (ficha §Alcance — monitoreo de la asistencia del personal) | Inferida de la ficha del proyecto | RF-HOR-15, RF-HOR-16 |

**Criterios de aceptación**

1. **Dado** que el especialista llega, **cuando** registro su llegada, **entonces** queda la hora del servidor; si llega 15 minutos o más tarde que su horario, se marca como retraso.
2. **Dado** una llegada registrada, **cuando** registro la salida, **entonces** se calcula el tiempo trabajado.
3. **Dado** un periodo, **cuando** el Administrador consulta la asistencia, **entonces** ve por especialista días trabajados, retrasos e inasistencias.

- **Interfaz:** Horarios › Asistencia
- **API:** `POST /api/v1/asistencias/llegada`; `POST /api/v1/asistencias/salida`; `GET /api/v1/asistencias?especialista&desde&hasta`

## Épica 6: Pacientes

> Proceso: Gestión de pacientes · Spec: `specs/006-pacientes/spec.md` · SRS §4.6 · Actores: Administrador, Recepcionista, Paciente

Captura y mantiene la información personal de los pacientes y su contacto de emergencia. Unifica las historias de la matriz para Administrador, Recepcionista y Paciente sobre la misma acción.

### HU-42 — Registrar un paciente

**Como** Administrador o Recepcionista  
**quiero** registrar un nuevo paciente con sus datos personales y de contacto  
**para** usar su información en citas, historia clínica y cobros

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel (HU_07.1.4 y HU_07.1.8, completada con contacto de emergencia y acudiente) | HU_07.1.4 (3 CA), HU_07.1.8 (3 CA) | RF-PAC-01, RF-PAC-02, RF-PAC-03 |

**Criterios de aceptación**

1. **Dado** nombre, apellido, tipo y número de documento, fecha de nacimiento, correo, dirección, ciudad, celular, EPS, contacto de emergencia y la autorización de datos sensibles, **cuando** guardo, **entonces** el sistema crea el paciente activo y muestra «Paciente registrado».
2. **Dado** un documento o correo ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** un paciente menor de 18 años sin acudiente, **cuando** guardo, **entonces** el sistema exige los datos del acudiente (422).
4. **Dado** campos obligatorios vacíos, **cuando** guardo, **entonces** el sistema los señala.

- **Datos:** nombre y apellido (≤30); tipo_documento; numero_documento (≤13, único); fecha_nacimiento (pasada); correo (≤40); direccion (≤50); ciudad (≤30); celular (10–13 dígitos); eps (≤60); contacto y teléfono de emergencia; acudiente (si < 18 años); autorización de datos sensibles (obligatoria)
- **Interfaz:** Pacientes › Nuevo paciente
- **API:** `POST /api/v1/pacientes`

### HU-43 — Listar pacientes

**Como** Administrador o Recepcionista  
**quiero** ver la lista de pacientes  
**para** mantener el orden de los pacientes

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel (HU_07.1.1 y HU_07.1.9) | HU_07.1.1 (3 CA), HU_07.1.9 | RF-PAC-04 |

**Criterios de aceptación**

1. **Dado** pacientes, **cuando** abro Pacientes, **entonces** veo nombre, apellido, documento, celular, estado y acciones, con los inactivos diferenciados y acciones limitadas.
2. **Dado** que no hay pacientes, **cuando** abro la lista, **entonces** veo «No hay pacientes registrados».

- **Interfaz:** Pacientes (listado)
- **API:** `GET /api/v1/pacientes?page&limit&estado`

### HU-44 — Buscar pacientes

**Como** Administrador o Recepcionista  
**quiero** buscar pacientes por nombre, documento, celular o estado  
**para** encontrarlos rápidamente

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Excel + completada (la matriz copiaba campos de otro módulo: categoría, proveedor, marca; se corrigen a datos del paciente) | HU_07.1.3 (3 CA), HU_07.1.11 | RF-PAC-05 |

**Criterios de aceptación**

1. **Dado** el buscador, **cuando** escribo «1.036.555» o un nombre, **entonces** solo se listan los pacientes coincidentes.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo «No se encontraron pacientes».

- **Interfaz:** Pacientes (buscador)
- **API:** `GET /api/v1/pacientes?q&estado`

### HU-45 — Ver el detalle de un paciente

**Como** Administrador o Recepcionista  
**quiero** ver la información completa de un paciente  
**para** conocerla antes de atenderlo o cobrarle

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_07.1.2 y HU_07.1.12) | HU_07.1.2 (3 CA), HU_07.1.12 (3 CA) | RF-PAC-06, RF-PAC-07 |

**Criterios de aceptación**

1. **Dado** un paciente, **cuando** abro su detalle, **entonces** veo sus datos personales, contacto de emergencia, alertas médicas (alergias), próximas citas y saldo pendiente.
2. **Dado** que soy Recepcionista, **cuando** abro el detalle, **entonces** no veo diagnósticos ni evoluciones de la historia clínica.

- **Interfaz:** Pacientes › Detalle
- **API:** `GET /api/v1/pacientes/:id`

### HU-46 — Editar un paciente

**Como** Administrador o Recepcionista  
**quiero** editar la información de un paciente  
**para** mantenerla actualizada

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_07.1.5 y HU_07.1.10) | HU_07.1.5 (3 CA), HU_07.1.10 (3 CA) | RF-PAC-08 |

**Criterios de aceptación**

1. **Dado** un paciente, **cuando** abro Editar, **entonces** veo sus datos actuales; al cambiar el celular y guardar, se actualiza y veo el mensaje de éxito.
2. **Dado** campos vacíos o un documento duplicado, **cuando** guardo, **entonces** el sistema lo indica.

- **Interfaz:** Pacientes › Editar
- **API:** `PUT /api/v1/pacientes/:id`

### HU-47 — Cambiar el estado de un paciente

**Como** Administrador o Recepcionista  
**quiero** activar o desactivar un paciente  
**para** restringirlo en caso de alguna eventualidad

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_07.1.6 y HU_07.1.13) | HU_07.1.6 (3 CA), HU_07.1.13 (3 CA) | RF-PAC-09, RF-PAC-10 |

**Criterios de aceptación**

1. **Dado** un paciente activo, **cuando** lo desactivo y confirmo, **entonces** queda inactivo y no se le pueden crear citas ni cobros.
2. **Dado** un paciente con citas pendientes, **cuando** lo desactivo, **entonces** el sistema advierte que esas citas se cancelarán y pide confirmación.

- **Interfaz:** Pacientes (acción Cambiar estado)
- **API:** `PATCH /api/v1/pacientes/:id/estado`

### HU-48 — Eliminar un paciente

**Como** Administrador  
**quiero** eliminar un paciente registrado por error  
**para** mantener limpia la información de pacientes

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 2 pts | Excel + completada (la matriz repetía los criterios de cambio de estado) | HU_07.1.7 (3 CA) | RF-PAC-11, RF-PAC-12 |

**Criterios de aceptación**

1. **Dado** un paciente sin citas, cobros ni historia clínica, **cuando** lo elimino y confirmo, **entonces** se elimina.
2. **Dado** un paciente con citas o historia clínica, **cuando** intento eliminarlo, **entonces** el sistema lo impide e indica que la historia clínica se conserva 15 años; ofrece desactivarlo (409).

- **Interfaz:** Pacientes (acción Eliminar)
- **API:** `DELETE /api/v1/pacientes/:id`

### HU-49 — Ver y editar mi información como paciente

**Como** Paciente  
**quiero** ver y actualizar mis datos  
**para** verificar que estén correctos y al día

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_07.1.14 y HU_07.1.15) | HU_07.1.14, HU_07.1.15 | RF-PAC-13 |

**Criterios de aceptación**

1. **Dado** que inicié sesión como Paciente, **cuando** abro Mis datos, **entonces** veo mi información personal y de contacto.
2. **Dado** que cambio mi celular y dirección y guardo, **entonces** se actualizan; el documento no es editable por mí.

- **Interfaz:** Portal del paciente › Mis datos
- **API:** `GET /api/v1/pacientes/me`; `PUT /api/v1/pacientes/me`

## Épica 7: Tratamientos

> Proceso: Tratamientos · Spec: `specs/007-tratamientos/spec.md` · SRS §4.7 · Actores: Administrador, Recepcionista

Mantiene el catálogo de tratamientos que ofrece el consultorio con su precio, descripción y duración estimada, base de las citas, los planes de tratamiento y los cobros.

### HU-50 — Crear un tratamiento

**Como** Administrador  
**quiero** registrar un nuevo tratamiento con nombre, precio y descripción  
**para** ofrecerlo en citas y cobros

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Excel + completada | HU_09.1.1 (4 CA) | RF-TRT-01, RF-TRT-02 |

**Criterios de aceptación**

1. **Dado** el nombre «Resina en una superficie», precio $ 120.000, descripción y duración de 45 minutos, **cuando** guardo, **entonces** el tratamiento queda activo y veo «Tratamiento creado».
2. **Dado** un nombre ya registrado, **cuando** guardo, **entonces** el sistema responde 409.
3. **Dado** un precio menor a $ 1.000, **cuando** guardo, **entonces** el sistema lo rechaza (422).

- **Datos:** nombre (3–40, único); precio (≥ 1000); descripcion (≤120); duracion_min (15–240)
- **Interfaz:** Tratamientos › Nuevo tratamiento
- **API:** `POST /api/v1/tratamientos`

### HU-51 — Editar un tratamiento

**Como** Administrador  
**quiero** editar la información de un tratamiento  
**para** mantener el catálogo actualizado

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU_09.1.2 (1 CA) | RF-TRT-03 |

**Criterios de aceptación**

1. **Dado** un tratamiento, **cuando** abro Editar, **entonces** veo sus datos actuales y al guardar cambios válidos se actualiza con mensaje de éxito.
2. **Dado** un precio menor a $ 1.000 o un nombre duplicado, **cuando** guardo, **entonces** el sistema lo rechaza.

- **Interfaz:** Tratamientos › Editar
- **API:** `PUT /api/v1/tratamientos/:id`

### HU-52 — Cambiar el estado de un tratamiento

**Como** Administrador  
**quiero** activar o desactivar un tratamiento  
**para** saber cuáles están disponibles

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 1 pts | Excel + completada | HU_09.1.3 (1 CA) | RF-TRT-04 |

**Criterios de aceptación**

1. **Dado** un tratamiento activo, **cuando** lo desactivo y confirmo, **entonces** deja de ofrecerse en citas y cobros nuevos.
2. **Dado** un tratamiento inactivo, **cuando** lo activo, **entonces** vuelve a ofrecerse.

- **Interfaz:** Tratamientos (acción Cambiar estado)
- **API:** `PATCH /api/v1/tratamientos/:id/estado`

### HU-53 — Eliminar un tratamiento

**Como** Administrador  
**quiero** eliminar un tratamiento que no se ofrece  
**para** evitar vender un servicio no disponible

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 1 pts | Excel + completada | HU_09.1.4 (1 CA) | RF-TRT-05 |

**Criterios de aceptación**

1. **Dado** un tratamiento nunca usado, **cuando** lo elimino y confirmo, **entonces** se elimina del catálogo.
2. **Dado** un tratamiento usado en citas o cobros, **cuando** intento eliminarlo, **entonces** el sistema ofrece desactivarlo (409).

- **Interfaz:** Tratamientos (acción Eliminar)
- **API:** `DELETE /api/v1/tratamientos/:id`

### HU-54 — Listar los tratamientos

**Como** Administrador o Recepcionista  
**quiero** ver todos los tratamientos con nombre, precio y descripción  
**para** conocer los servicios disponibles

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel (HU_09.1.5 y HU_09.1.7 son la misma consulta) | HU_09.1.5 (1 CA), HU_09.1.7 (1 CA) | RF-TRT-06 |

**Criterios de aceptación**

1. **Dado** tratamientos registrados, **cuando** abro Tratamientos, **entonces** veo nombre, precio, descripción, duración y estado, diferenciando los inactivos.
2. **Dado** que no hay tratamientos, **cuando** abro la lista, **entonces** veo «No hay tratamientos registrados».

- **Interfaz:** Tratamientos (listado)
- **API:** `GET /api/v1/tratamientos?page&limit&estado`

### HU-55 — Buscar tratamientos

**Como** Administrador o Recepcionista  
**quiero** buscar tratamientos por nombre y rango de precio  
**para** filtrarlos según la necesidad

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU_09.1.6 (1 CA) | RF-TRT-07 |

**Criterios de aceptación**

1. **Dado** el buscador, **cuando** escribo «resina» y un precio máximo de $ 200.000, **entonces** veo los tratamientos coincidentes.

- **Interfaz:** Tratamientos (buscador)
- **API:** `GET /api/v1/tratamientos?q&precioMin&precioMax`

## Épica 8: Citas

> Proceso: Gestión de citas · Spec: `specs/008-citas/spec.md` · SRS §4.8 · Actores: Administrador, Recepcionista, Especialista, Paciente

Gestiona el agendamiento de citas sin duplicaciones dentro del horario de cada especialista, sus tratamientos y estados, la agenda de los especialistas y la solicitud, reprogramación y cancelación por parte de los pacientes.

### HU-56 — Registrar una cita

**Como** Administrador o Recepcionista  
**quiero** agendar una cita a un paciente con especialista, fecha, horas, tratamientos y descripción  
**para** organizar la atención sin duplicaciones

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 5 pts | Excel + completada | HU_07.2.4 (4 CA) | RF-CIT-01, RF-CIT-02, RF-CIT-03, RF-CIT-04 |

**Criterios de aceptación**

1. **Dado** un paciente activo, el especialista Dra. Gómez con horario el martes de 08:00 a 12:00 y el tratamiento «Profilaxis» activo, **cuando** agendo el martes 09:00–09:30, **entonces** el sistema crea la cita pendiente y muestra «Cita registrada».
2. **Dado** que la Dra. Gómez ya tiene una cita de 09:00 a 09:30 ese día, **cuando** agendo otra que se cruza, **entonces** el sistema la rechaza (409).
3. **Dado** una hora fuera del horario del especialista o en una novedad que lo excluye, **cuando** agendo, **entonces** el sistema la rechaza indicando el horario disponible.
4. **Dado** campos vacíos o sin tratamiento, **cuando** guardo, **entonces** el sistema lo señala (422).

- **Datos:** id_paciente (activo); id_especialista (activo); fecha (≥ hoy); hora_inicio y hora_fin (fin > inicio, dentro del horario); tratamientos (≥1, activos, sin repetir); descripcion (≤120)
- **Interfaz:** Agenda › Nueva cita
- **API:** `POST /api/v1/citas`; `GET /api/v1/especialistas/:id/disponibilidad?fecha`

### HU-57 — Ver la agenda de citas

**Como** Administrador o Recepcionista  
**quiero** ver todas las citas organizadas en la agenda  
**para** mantener el orden y el control

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel | HU_07.2.1 (6 CA) | RF-CIT-05, RF-CIT-06 |

**Criterios de aceptación**

1. **Dado** citas registradas, **cuando** abro la Agenda del día, **entonces** veo por especialista cada cita con paciente, hora de inicio y fin, tratamientos y descripción, con color y etiqueta según estado (pendiente, realizada, cancelada).
2. **Dado** la agenda, **cuando** cambio a vista semanal o a lista, **entonces** veo las mismas citas en ese formato.
3. **Dado** una cita realizada o cancelada, **cuando** reviso sus acciones, **entonces** solo puedo ver su detalle.
4. **Dado** que no hay citas, **cuando** abro la agenda, **entonces** veo «No hay citas registradas para este periodo».

- **Interfaz:** Agenda (día, semana, lista)
- **API:** `GET /api/v1/citas?desde&hasta&especialista&estado`

### HU-58 — Ver el detalle de una cita

**Como** Administrador o Recepcionista  
**quiero** ver la información completa de una cita  
**para** consultarla antes de atender o cobrar

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU_07.2.2 (2 CA) | RF-CIT-07 |

**Criterios de aceptación**

1. **Dado** una cita, **cuando** abro su detalle, **entonces** veo paciente (con alertas médicas), especialista, fecha, horas, tratamientos con precio, descripción, estado y si ya fue cobrada.

- **Interfaz:** Agenda › Detalle de cita
- **API:** `GET /api/v1/citas/:id`

### HU-59 — Buscar citas

**Como** Administrador o Recepcionista  
**quiero** buscar citas por fecha, estado, paciente o especialista  
**para** filtrarlas según la necesidad

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel | HU_07.2.3 (4 CA) | RF-CIT-08 |

**Criterios de aceptación**

1. **Dado** el buscador, **cuando** filtro por el paciente «Laura Pérez» y estado pendiente, **entonces** solo veo sus citas pendientes.
2. **Dado** filtros sin resultados, **cuando** busco, **entonces** veo un mensaje que lo indica.

- **Interfaz:** Agenda (buscador)
- **API:** `GET /api/v1/citas?q&fecha&estado&paciente&especialista`

### HU-60 — Editar una cita

**Como** Administrador o Recepcionista  
**quiero** modificar la fecha, las horas, los tratamientos o la descripción de una cita  
**para** mantener los datos actualizados

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel | HU_07.2.5 (8 CA) | RF-CIT-09, RF-CIT-10 |

**Criterios de aceptación**

1. **Dado** una cita pendiente a más de 2 días, **cuando** cambio su fecha y hora a un espacio libre del especialista, **entonces** el sistema la actualiza.
2. **Dado** una cita a menos de 2 días de su realización, **cuando** intento editarla, **entonces** el sistema lo impide y ofrece cancelarla.
3. **Dado** una nueva fecha y hora ya ocupada, **cuando** guardo, **entonces** el sistema la rechaza (409).
4. **Dado** el formulario de edición, **cuando** lo abro, **entonces** muestra la información actual y la lista de tratamientos de la cita.

- **Interfaz:** Agenda › Editar cita
- **API:** `PUT /api/v1/citas/:id`

### HU-61 — Eliminar una cita

**Como** Administrador  
**quiero** eliminar una cita registrada por error  
**para** evitar confusiones

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 1 pts | Excel + completada | HU_07.2.6 (4 CA) | RF-CIT-11, RF-CIT-12 |

**Criterios de aceptación**

1. **Dado** una cita cancelada registrada por error, **cuando** la elimino y confirmo, **entonces** se elimina y veo el mensaje de éxito.
2. **Dado** una cita pendiente, **cuando** intento eliminarla, **entonces** el sistema muestra el error y sugiere cancelarla.
3. **Dado** una cita realizada o cobrada, **cuando** intento eliminarla, **entonces** el sistema lo impide (409).

- **Interfaz:** Agenda › Detalle (Eliminar)
- **API:** `DELETE /api/v1/citas/:id`

### HU-62 — Cambiar el estado de una cita

**Como** Administrador, Recepcionista o Especialista  
**quiero** marcar una cita como realizada o cancelada  
**para** saber si se completó o no

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel | HU_07.2.7 (4 CA) | RF-CIT-13, RF-CIT-14 |

**Criterios de aceptación**

1. **Dado** una cita pendiente, **cuando** la marco realizada y confirmo, **entonces** queda realizada y disponible para cobrar.
2. **Dado** una cita pendiente, **cuando** la cancelo con motivo y confirmo, **entonces** queda cancelada y el espacio se libera en la agenda.
3. **Dado** una cita realizada o cancelada, **cuando** intento cambiar su estado, **entonces** el sistema lo impide.

- **Interfaz:** Agenda › Detalle (Cambiar estado)
- **API:** `PATCH /api/v1/citas/:id/estado`

### HU-63 — Añadir tratamientos a una cita

**Como** Administrador o Recepcionista  
**quiero** agregar uno o más tratamientos a una cita  
**para** registrar los tratamientos que se realizarán y cobrarán

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel | HU_07.2.8 (3 CA) | RF-CIT-15 |

**Criterios de aceptación**

1. **Dado** una cita pendiente, **cuando** agrego «Resina» y «Profilaxis» activos, **entonces** quedan en la cita con su precio vigente.
2. **Dado** que «Resina» ya está en la cita, **cuando** intento agregarla de nuevo, **entonces** el sistema lo impide.
3. **Dado** el selector de tratamientos, **cuando** lo abro, **entonces** solo muestra los activos.

- **Interfaz:** Agenda › Editar cita › Tratamientos
- **API:** `POST /api/v1/citas/:id/tratamientos`

### HU-64 — Quitar un tratamiento de una cita

**Como** Administrador o Recepcionista  
**quiero** quitar un tratamiento de una cita  
**para** evitar un cobro erróneo

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU_07.2.9 (3 CA) | RF-CIT-16 |

**Criterios de aceptación**

1. **Dado** una cita con dos tratamientos, **cuando** quito uno y confirmo, **entonces** se retira de la lista y veo el mensaje de éxito.
2. **Dado** que es el único tratamiento de la cita, **cuando** intento quitarlo, **entonces** el sistema lo impide (la cita requiere al menos uno).

- **Interfaz:** Agenda › Editar cita › Tratamientos (Quitar)
- **API:** `DELETE /api/v1/citas/:id/tratamientos/:idTratamiento`

### HU-65 — Listar los tratamientos de una cita

**Como** Administrador o Recepcionista  
**quiero** ver los tratamientos agregados a una cita  
**para** llevar el orden de lo que se cobrará

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 1 pts | Matriz Excel | HU_07.2.10 (3 CA) | RF-CIT-17 |

**Criterios de aceptación**

1. **Dado** una cita, **cuando** abro sus tratamientos, **entonces** veo cada uno con su precio y el total, verificando que exista al menos uno.

- **Interfaz:** Agenda › Detalle de cita (tratamientos)
- **API:** `GET /api/v1/citas/:id/tratamientos`

### HU-66 — Ver mi agenda como especialista

**Como** Especialista  
**quiero** ver mis citas agendadas y su detalle  
**para** mantenerme informado y prepararme para cada atención

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Matriz Excel (HU_07.2.20 y HU_07.2.21) | HU_07.2.20 (6 CA), HU_07.2.21 (2 CA) | RF-CIT-18 |

**Criterios de aceptación**

1. **Dado** que inicié sesión como Especialista, **cuando** abro Mi agenda, **entonces** veo solo mis citas del día o la semana con paciente, horas, tratamientos y estado.
2. **Dado** una cita, **cuando** abro su detalle, **entonces** veo los datos del paciente, sus alertas médicas y un acceso a su historia clínica.

- **Interfaz:** Portal del especialista › Mi agenda
- **API:** `GET /api/v1/especialistas/me/citas?desde&hasta`

### HU-67 — Ver mis citas como paciente

**Como** Paciente  
**quiero** ver mis citas agendadas y su detalle  
**para** mantenerme informado

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Excel + completada (la matriz decía «todas las citas»; el paciente solo ve las suyas) | HU_07.2.22 (6 CA), HU_07.2.23 (2 CA) | RF-CIT-19 |

**Criterios de aceptación**

1. **Dado** que inicié sesión como Paciente, **cuando** abro Mis citas, **entonces** veo solo mis citas con especialista, fecha, horas, tratamientos y estado.
2. **Dado** una cita de otro paciente, **cuando** intento abrirla, **entonces** el sistema responde 403.

- **Interfaz:** Portal del paciente › Mis citas
- **API:** `GET /api/v1/pacientes/me/citas`

### HU-68 — Solicitar una cita como paciente

**Como** Paciente  
**quiero** agendar una cita en línea eligiendo tratamiento, especialista y horario disponible  
**para** no tener que llamar al consultorio

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 5 pts | Inferida (ficha §Alcance — permite a los pacientes agendar citas; v1 HU-06) | Inferida de la ficha del proyecto | RF-CIT-20, RF-CIT-21 |

**Criterios de aceptación**

1. **Dado** que elijo «Valoración» y la Dra. Gómez, **cuando** consulto la disponibilidad de la próxima semana, **entonces** veo solo los espacios libres dentro de su horario.
2. **Dado** un espacio libre, **cuando** lo confirmo, **entonces** el sistema crea la cita pendiente de origen paciente y me envía la confirmación por correo.
3. **Dado** que otro paciente tomó el espacio un instante antes, **cuando** confirmo, **entonces** el sistema responde 409 y me muestra otros espacios.
4. **Dado** que ya tengo una cita pendiente a esa hora, **cuando** confirmo, **entonces** el sistema lo impide.

- **Interfaz:** Portal del paciente › Solicitar cita
- **API:** `GET /api/v1/disponibilidad?tratamiento&especialista&desde&hasta`; `POST /api/v1/pacientes/me/citas`

### HU-69 — Reprogramar o cancelar mi cita

**Como** Paciente  
**quiero** reprogramar o cancelar mis citas  
**para** ajustar la atención a mis tiempos

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Inferida (ficha §Alcance — modificar o cancelar citas; v1 HU-07) | Inferida de la ficha del proyecto | RF-CIT-22, RF-CIT-23 |

**Criterios de aceptación**

1. **Dado** una cita pendiente a más de 24 horas, **cuando** la reprogramo a otro espacio libre, **entonces** se actualiza y recibo la confirmación.
2. **Dado** una cita pendiente a más de 24 horas, **cuando** la cancelo indicando el motivo, **entonces** queda cancelada y el espacio se libera.
3. **Dado** que faltan menos de 24 horas, **cuando** intento reprogramar o cancelar, **entonces** el sistema me indica que debo llamar al consultorio.

- **Interfaz:** Portal del paciente › Mis citas › Reprogramar / Cancelar
- **API:** `PUT /api/v1/pacientes/me/citas/:id`; `PATCH /api/v1/pacientes/me/citas/:id/cancelacion`

### HU-70 — Recordar las citas a los pacientes

**Como** Paciente  
**quiero** recibir un recordatorio de mi cita  
**para** no olvidarla

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Inferida (ficha §Problemas 1 — esperas y errores en citas) | Inferida de la ficha del proyecto | RF-CIT-24, RF-CIT-25 |

**Criterios de aceptación**

1. **Dado** una cita pendiente para mañana a las 09:00, **cuando** corre el proceso a las 09:00 de hoy, **entonces** recibo un correo con fecha, hora, especialista, dirección y la opción de cancelar.
2. **Dado** que el envío falla, **cuando** el sistema reintenta 3 veces sin éxito, **entonces** la cita queda marcada sin recordatorio para que recepción llame.

- **Interfaz:** Agenda (indicador de recordatorio)
- **API:** `(tarea programada cada hora)`

## Épica 9: Historia clínica

> Proceso: Gestión de pacientes · Spec: `specs/009-historia-clinica/spec.md` · SRS §4.9 · Actores: Especialista, Administrador, Paciente

Mantiene el expediente clínico digital del paciente —anamnesis, evoluciones de cada atención, odontograma, radiografías, plan de tratamiento y consentimientos informados— con acceso restringido y trazabilidad de cada consulta. La matriz no traía historias para este proceso; todas se infieren de la ficha.

### HU-71 — Abrir la historia clínica con la anamnesis

**Como** Especialista  
**quiero** abrir la historia clínica de un paciente registrando antecedentes, alergias, medicamentos y hábitos  
**para** tener la información médica disponible antes de tratarlo

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 5 pts | Inferida (ficha §Objetivos 7 y §Alcance — expedientes clínicos; problema 2) | Inferida de la ficha del proyecto | RF-HCL-01, RF-HCL-02, RF-HCL-03 |

**Criterios de aceptación**

1. **Dado** un paciente sin historia, **cuando** registro sus antecedentes médicos y odontológicos, alergia a la penicilina y medicamentos actuales, **entonces** el sistema abre la historia con fecha y especialista.
2. **Dado** un paciente con alergias registradas, **cuando** abro su historia o su cita, **entonces** veo la alerta destacada en la cabecera.
3. **Dado** un paciente que ya tiene historia, **cuando** intento abrir otra, **entonces** el sistema me lleva a la existente.

- **Interfaz:** Historia clínica › Anamnesis
- **API:** `POST /api/v1/pacientes/:id/historia-clinica`; `GET /api/v1/pacientes/:id/historia-clinica`; `PATCH /api/v1/historias-clinicas/:id/anamnesis`

### HU-72 — Registrar la evolución de una atención

**Como** Especialista  
**quiero** registrar en la historia lo realizado en cada cita (motivo, diagnóstico, procedimiento, observaciones)  
**para** dejar el seguimiento clínico del paciente

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 5 pts | Inferida (ficha §Alcance — historial con diagnósticos y tratamientos) | Inferida de la ficha del proyecto | RF-HCL-04, RF-HCL-05, RF-HCL-06 |

**Criterios de aceptación**

1. **Dado** una cita pendiente o realizada de mi agenda, **cuando** registro la evolución con motivo, diagnóstico y procedimiento, **entonces** queda guardada con fecha y hora del servidor y mi nombre, y la cita pasa a realizada.
2. **Dado** una evolución guardada, **cuando** intento modificarla, **entonces** el sistema no lo permite y ofrece agregar una aclaración vinculada.
3. **Dado** un paciente que no es de mi agenda, **cuando** intento registrar una evolución, **entonces** el sistema responde 403.

- **Interfaz:** Historia clínica › Evoluciones
- **API:** `POST /api/v1/historias-clinicas/:id/evoluciones`; `POST /api/v1/evoluciones/:id/aclaraciones`

### HU-73 — Registrar y consultar el odontograma

**Como** Especialista  
**quiero** marcar en el odontograma el estado de cada pieza y superficie y ver su evolución en el tiempo  
**para** tener el mapa dental actualizado del paciente

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 8 pts | Inferida (ficha §Objetivos 7 — seguimiento con odontograma; v1 HU-04) | Inferida de la ficha del proyecto | RF-HCL-07, RF-HCL-08, RF-HCL-09 |

**Criterios de aceptación**

1. **Dado** la historia de un paciente adulto, **cuando** abro el odontograma, **entonces** veo las piezas 11 a 48 con numeración FDI y su estado vigente, diferenciado por color y por símbolo o texto.
2. **Dado** la pieza 36, **cuando** registro caries en la superficie oclusal, **entonces** se guarda con fecha y especialista y el odontograma la muestra.
3. **Dado** la pieza 36 con caries, **cuando** registro «obturado» en la misma superficie, **entonces** el nuevo registro reemplaza al vigente y el anterior queda en el historial de la pieza.
4. **Dado** un paciente menor de 12 años, **cuando** abro el odontograma, **entonces** también puedo registrar piezas temporales 51 a 85.

- **Interfaz:** Historia clínica › Odontograma
- **API:** `GET /api/v1/historias-clinicas/:id/odontograma`; `POST /api/v1/historias-clinicas/:id/odontograma`; `GET /api/v1/historias-clinicas/:id/odontograma/piezas/:pieza`

### HU-74 — Adjuntar radiografías e imágenes

**Como** Especialista  
**quiero** adjuntar radiografías y fotos a la historia clínica  
**para** tener todas las ayudas diagnósticas en un solo lugar

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Inferida (ficha §Alcance — historial digital que incluya radiografías) | Inferida de la ficha del proyecto | RF-HCL-10, RF-HCL-11 |

**Criterios de aceptación**

1. **Dado** la historia de un paciente, **cuando** adjunto una radiografía panorámica JPG de 6 MB con descripción, **entonces** queda listada con tipo, fecha y miniatura.
2. **Dado** un archivo de más de 10 MB o en formato no permitido, **cuando** lo adjunto, **entonces** el sistema lo rechaza (422).
3. **Dado** un usuario sin permiso sobre historias clínicas, **cuando** intenta descargar el archivo, **entonces** el sistema responde 403.

- **Interfaz:** Historia clínica › Radiografías
- **API:** `POST /api/v1/historias-clinicas/:id/archivos`; `GET /api/v1/archivos-clinicos/:id`

### HU-75 — Consultar la historia clínica

**Como** Especialista o Administrador  
**quiero** consultar la historia clínica completa de un paciente  
**para** tomar decisiones de tratamiento informadas

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Inferida (ficha §Problemas 2 — acceso rápido y seguro a los datos del paciente) | Inferida de la ficha del proyecto | RF-HCL-12, RF-HCL-13, RF-HCL-14 |

**Criterios de aceptación**

1. **Dado** un paciente de mi agenda, **cuando** abro su historia, **entonces** veo anamnesis, alertas, evoluciones en orden cronológico, odontograma, radiografías, plan de tratamiento y consentimientos.
2. **Dado** que soy Recepcionista, **cuando** intento abrir una historia clínica, **entonces** el sistema responde 403.
3. **Dado** cualquier acceso a la historia, **cuando** se realiza, **entonces** queda en la bitácora con usuario, fecha y hora.
4. **Dado** la historia, **cuando** pulso Imprimir, **entonces** obtengo un PDF con todas las secciones y la marca «Documento reservado».

- **Interfaz:** Historia clínica (vista completa)
- **API:** `GET /api/v1/pacientes/:id/historia-clinica`; `GET /api/v1/historias-clinicas/:id/pdf`

### HU-76 — Registrar el plan de tratamiento

**Como** Especialista  
**quiero** registrar el plan de tratamiento propuesto al paciente con sus tratamientos y costo  
**para** acordar con el paciente lo que se hará y cuánto costará

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Inferida (ficha §Objetivos 8 — planes de pago de los tratamientos) | Inferida de la ficha del proyecto | RF-HCL-15, RF-HCL-16 |

**Criterios de aceptación**

1. **Dado** la historia de un paciente, **cuando** registro un plan con «Endodoncia pieza 36» y «Corona pieza 36» con sus precios, **entonces** el plan queda propuesto con el total calculado.
2. **Dado** un plan propuesto, **cuando** el paciente lo acepta, **entonces** lo marco aceptado y queda disponible para crear el plan de pago.
3. **Dado** un tratamiento del plan realizado en una cita, **cuando** se registra la evolución, **entonces** puedo marcarlo realizado y el plan muestra el avance.

- **Interfaz:** Historia clínica › Plan de tratamiento
- **API:** `POST /api/v1/historias-clinicas/:id/planes-tratamiento`; `PATCH /api/v1/planes-tratamiento/:id/estado`; `PATCH /api/v1/planes-tratamiento/:id/detalles/:idDetalle`

### HU-77 — Registrar el consentimiento informado

**Como** Especialista  
**quiero** registrar la aceptación del consentimiento informado antes de un procedimiento  
**para** cumplir la obligación legal y ética antes de intervenir al paciente

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Inferida (Ley 35 de 1989; buena práctica clínica) | Inferida de la ficha del proyecto | RF-HCL-17, RF-HCL-18 |

**Criterios de aceptación**

1. **Dado** una endodoncia por realizar, **cuando** el paciente (o su acudiente) acepta el consentimiento, **entonces** registro quién aceptó, la fecha y hora y adjunto el documento firmado escaneado.
2. **Dado** un tratamiento marcado como «requiere consentimiento» sin consentimiento aceptado, **cuando** intento registrar su evolución, **entonces** el sistema lo impide (409).

- **Interfaz:** Historia clínica › Consentimientos
- **API:** `POST /api/v1/historias-clinicas/:id/consentimientos`

## Épica 10: Cobros y planes de pago

> Proceso: Gestión de ventas · Spec: `specs/010-cobros-pagos/spec.md` · SRS §4.10 · Actores: Administrador, Recepcionista, Paciente

Registra el cobro de los tratamientos realizados (con o sin cita), las formas de pago, los comprobantes en PDF, los planes de pago por cuotas con sus abonos y el seguimiento de los pagos pendientes. Varias historias de la matriz llegaron incompletas («con los campos…»); se completaron.

### HU-78 — Registrar un cobro

**Como** Administrador o Recepcionista  
**quiero** registrar el cobro de los tratamientos de un paciente con su forma de pago  
**para** ingresar la venta de forma eficiente

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 5 pts | Excel + completada (la matriz dejaba los campos sin definir) | HU_12.1.4 | RF-PAG-01, RF-PAG-02, RF-PAG-03 |

**Criterios de aceptación**

1. **Dado** un paciente activo y los tratamientos cobrados, **cuando** elijo forma de pago contado, registro el pago en efectivo y confirmo, **entonces** el sistema crea el cobro pagado con número consecutivo y muestra «Cobro registrado».
2. **Dado** que elijo forma de pago «plan de pago», **cuando** confirmo, **entonces** el cobro queda pendiente y se abre el formulario del plan (HU-86).
3. **Dado** un descuento mayor que el subtotal o campos inválidos, **cuando** confirmo, **entonces** el sistema lo rechaza con el error (422).

- **Datos:** id_paciente (activo); tratamientos (≥1, activos, cantidad ≥ 1); descuento (0..subtotal); forma_pago (contado | plan_pago); pagos (método, valor > 0, referencia si no es efectivo)
- **Interfaz:** Cobros › Nuevo cobro
- **API:** `POST /api/v1/cobros`

### HU-79 — Seleccionar la cita del cobro

**Como** Administrador o Recepcionista  
**quiero** listar las citas realizadas del paciente, agregar una al cobro o quitarla  
**para** cobrar rápidamente lo realizado en la cita

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel (tres pasos del mismo formulario agrupados en una historia) | HU_12.1.7, HU_12.1.8, HU_12.1.9 | RF-PAG-04, RF-PAG-05, RF-PAG-06 |

**Criterios de aceptación**

1. **Dado** el formulario de cobro de un paciente, **cuando** abro «Agregar cita», **entonces** veo sus citas realizadas sin cobrar; las canceladas no se pueden seleccionar.
2. **Dado** una cita seleccionada, **cuando** la agrego, **entonces** sus tratamientos se cargan al cobro; solo puedo agregar una cita por cobro.
3. **Dado** una cita ya cobrada, **cuando** intento agregarla, **entonces** el sistema lo impide (409).
4. **Dado** una cita agregada, **cuando** la quito y confirmo, **entonces** se retiran sus tratamientos del cobro.

- **Interfaz:** Cobros › Nuevo cobro (sección Cita)
- **API:** `GET /api/v1/pacientes/:id/citas?estado=realizada&cobrada=false`

### HU-80 — Agregar o quitar tratamientos del cobro

**Como** Administrador o Recepcionista  
**quiero** buscar, listar, agregar y quitar tratamientos en el cobro  
**para** cobrar exactamente lo realizado

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Matriz Excel (cuatro pasos del mismo formulario agrupados en una historia) | HU_12.1.10, HU_12.1.11, HU_12.1.12, HU_12.1.13 | RF-PAG-07, RF-PAG-08 |

**Criterios de aceptación**

1. **Dado** el formulario de cobro, **cuando** busco «resina», **entonces** veo los tratamientos activos coincidentes con nombre y precio, o un mensaje si no hay.
2. **Dado** la lista de tratamientos, **cuando** agrego dos, **entonces** aparecen en el detalle con su precio y el total se recalcula.
3. **Dado** un tratamiento en el detalle, **cuando** lo quito y confirmo, **entonces** se retira y veo el mensaje de resultado.

- **Interfaz:** Cobros › Nuevo cobro (sección Tratamientos)
- **API:** `GET /api/v1/tratamientos?q&estado=activo`

### HU-81 — Listar y ver los cobros

**Como** Administrador o Recepcionista  
**quiero** ver los cobros registrados y el detalle de cada uno  
**para** mantener la información organizada y legible

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 2 pts | Excel + completada (HU_12.1.1 y HU_12.1.3) | HU_12.1.1, HU_12.1.3 | RF-PAG-09, RF-PAG-10 |

**Criterios de aceptación**

1. **Dado** cobros registrados, **cuando** abro Cobros, **entonces** veo número, fecha, paciente, total, forma de pago, saldo y estado, con los anulados diferenciados.
2. **Dado** un cobro, **cuando** abro su detalle, **entonces** veo los tratamientos, los pagos y, si aplica, el plan de pago con sus cuotas.
3. **Dado** que no hay cobros, **cuando** abro la lista, **entonces** veo «No hay cobros registrados».

- **Interfaz:** Cobros (listado); Cobros › Detalle
- **API:** `GET /api/v1/cobros?page&limit`; `GET /api/v1/cobros/:id`

### HU-82 — Buscar cobros

**Como** Administrador o Recepcionista  
**quiero** buscar cobros por número, paciente, fecha, estado o forma de pago  
**para** encontrar rápidamente la información

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Excel + completada | HU_12.1.2 | RF-PAG-11 |

**Criterios de aceptación**

1. **Dado** el buscador, **cuando** filtro por paciente y rango de fechas, **entonces** solo veo los cobros coincidentes con su total.
2. **Dado** una búsqueda sin coincidencias, **cuando** la ejecuto, **entonces** veo un mensaje que lo indica.

- **Interfaz:** Cobros (buscador)
- **API:** `GET /api/v1/cobros?q&paciente&desde&hasta&estado&formaPago`

### HU-83 — Anular un cobro

**Como** Administrador  
**quiero** anular un cobro con motivo  
**para** mantener el orden y corregir errores

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_12.1.5 y HU_12.1.14) | HU_12.1.5, HU_12.1.14 | RF-PAG-12, RF-PAG-13 |

**Criterios de aceptación**

1. **Dado** un cobro pagado de contado, **cuando** lo anulo con motivo y confirmo, **entonces** queda anulado con aspecto visual distinto, la cita vuelve a estar disponible para cobrar y veo el mensaje de resultado.
2. **Dado** un cobro anulado, **cuando** intento anularlo de nuevo, **entonces** el sistema lo impide.
3. **Dado** un cobro con plan de pago y abonos, **cuando** lo anulo, **entonces** el sistema exige registrar la devolución de lo abonado.

- **Interfaz:** Cobros › Detalle (Anular)
- **API:** `PATCH /api/v1/cobros/:id/anulacion`

### HU-84 — Generar el comprobante en PDF

**Como** Administrador, Recepcionista o Paciente  
**quiero** generar el PDF del comprobante de un cobro con vista previa  
**para** exportarlo o guardarlo

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_12.1.6 y HU_12.1.30) | HU_12.1.6, HU_12.1.30 | RF-PAG-14, RF-PAG-15 |

**Criterios de aceptación**

1. **Dado** un cobro, **cuando** pulso «Generar PDF», **entonces** veo una vista previa con datos del consultorio, número, fecha, paciente, tratamientos, pagos y saldo, y puedo descargarlo o cancelar.
2. **Dado** que soy Paciente, **cuando** intento generar el PDF de un cobro ajeno, **entonces** el sistema responde 403.

- **Interfaz:** Cobros › Detalle (Vista previa PDF)
- **API:** `GET /api/v1/cobros/:id/pdf`

### HU-85 — Ver mis pagos como paciente

**Como** Paciente  
**quiero** ver mis cobros, pagos y saldos  
**para** tener mi información organizada

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_12.1.28 y HU_12.1.29) | HU_12.1.28, HU_12.1.29 | RF-PAG-16 |

**Criterios de aceptación**

1. **Dado** que inicié sesión como Paciente, **cuando** abro Mis pagos, **entonces** veo en una tabla solo mis cobros con fecha, tratamientos, total, pagado, saldo y próximas cuotas.
2. **Dado** un cobro, **cuando** lo abro, **entonces** no tengo acciones para anularlo ni eliminarlo.

- **Interfaz:** Portal del paciente › Mis pagos
- **API:** `GET /api/v1/pacientes/me/cobros`

### HU-86 — Crear un plan de pago por cuotas

**Como** Administrador o Recepcionista  
**quiero** crear un plan de pago con cuota inicial, número de cuotas y periodicidad para un cobro  
**para** facilitar al paciente el pago de tratamientos costosos

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 5 pts | Inferida (ficha §Objetivos 8 — planes de pago; §Alcance Ventas — abonos; v1 HU-09) | Inferida de la ficha del proyecto | RF-PAG-17, RF-PAG-18, RF-PAG-19 |

**Criterios de aceptación**

1. **Dado** un cobro de $ 2.400.000 con forma de pago plan, **cuando** registro cuota inicial de $ 400.000 y 4 cuotas mensuales, **entonces** el sistema crea el plan vigente con 4 cuotas de $ 500.000 y sus fechas de vencimiento.
2. **Dado** un número de cuotas mayor al máximo configurado o una cuota inicial mayor que el total, **cuando** guardo, **entonces** el sistema lo rechaza (422).
3. **Dado** el plan creado, **cuando** lo consulto, **entonces** veo el cronograma de cuotas con valor, vencimiento y estado.

- **Datos:** cuota_inicial (0..total); numero_cuotas (1–12, TBD-04); periodicidad (quincenal | mensual); fecha_primera_cuota (futura)
- **Interfaz:** Cobros › Plan de pago
- **API:** `POST /api/v1/cobros/:id/plan-pago`; `GET /api/v1/planes-pago/:id`

### HU-87 — Registrar un abono

**Como** Administrador o Recepcionista  
**quiero** registrar abonos de un paciente a su plan de pago  
**para** llevar el saldo al día

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Alta | 3 pts | Inferida (ficha §Alcance Ventas — abonos) | Inferida de la ficha del proyecto | RF-PAG-20, RF-PAG-21, RF-PAG-22 |

**Criterios de aceptación**

1. **Dado** un plan con saldo $ 2.000.000 y la cuota 1 de $ 500.000 pendiente, **cuando** registro un abono de $ 500.000 en efectivo, **entonces** la cuota 1 queda pagada, el saldo baja a $ 1.500.000 y se genera el comprobante del abono.
2. **Dado** un abono de $ 700.000, **cuando** lo registro, **entonces** cubre la cuota 1 y abona $ 200.000 a la cuota 2.
3. **Dado** un abono mayor que el saldo, **cuando** lo registro, **entonces** el sistema lo rechaza (422).
4. **Dado** que el saldo llega a cero, **cuando** se registra el último abono, **entonces** el plan y el cobro quedan pagados.

- **Interfaz:** Cobros › Plan de pago › Registrar abono
- **API:** `POST /api/v1/planes-pago/:id/abonos`

### HU-88 — Consultar los pagos pendientes

**Como** Administrador o Recepcionista  
**quiero** ver las cuotas que vencen hoy y las vencidas  
**para** hacer seguimiento a la cartera y recordar a los pacientes

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Inferida (v1 HU-10; ficha §Problemas 3 — liquidez del consultorio) | Inferida de la ficha del proyecto | RF-PAG-23, RF-PAG-24, RF-PAG-25 |

**Criterios de aceptación**

1. **Dado** cuotas pendientes, **cuando** abro Pagos pendientes, **entonces** veo las que vencen hoy y las vencidas con paciente, celular, cuota, valor, días de mora y saldo total.
2. **Dado** una cuota cuya fecha de vencimiento pasó sin pago, **cuando** corre el proceso diario, **entonces** pasa a vencida y el plan a en mora.
3. **Dado** la lista, **cuando** pulso «Recordar», **entonces** se envía un correo al paciente con el valor y la fecha de la cuota.

- **Interfaz:** Cobros › Pagos pendientes
- **API:** `GET /api/v1/cuotas?estado=pendiente,vencida&venceHasta`; `POST /api/v1/cuotas/:id/recordatorio`

## Épica 11: Insumos

> Proceso: Gestión de ventas · Spec: `specs/011-insumos/spec.md` · SRS §4.11 · Actores: Administrador, Especialista

Control básico de existencias de los insumos odontológicos más utilizados, necesario para el indicador de insumos de la matriz (HU_03.1.4). La ficha no lo incluye en el alcance; su inclusión queda sujeta a TBD-05.

### HU-89 — Registrar y consultar insumos

**Como** Administrador  
**quiero** registrar los insumos con su unidad y existencia mínima y consultar sus existencias  
**para** saber qué materiales hay disponibles

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 3 pts | Inferida (soporte del indicador de insumos de HU_03.1.4) | Inferida de la ficha del proyecto | RF-INS-01, RF-INS-02 |

**Criterios de aceptación**

1. **Dado** que registro «Anestesia lidocaína» en unidades con mínimo 5, **cuando** guardo, **entonces** queda activo con existencia 0.
2. **Dado** insumos registrados, **cuando** abro Insumos, **entonces** veo nombre, unidad, existencia y mínimo, resaltando los que están por debajo del mínimo.

- **Interfaz:** Insumos (listado y formulario)
- **API:** `POST /api/v1/insumos`; `GET /api/v1/insumos`; `PUT /api/v1/insumos/:id`

### HU-90 — Registrar entradas y consumos de insumos

**Como** Administrador o Especialista  
**quiero** registrar las entradas de insumos y los consumos en las citas  
**para** mantener la existencia al día

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 3 pts | Inferida (soporte del indicador de insumos de HU_03.1.4) | Inferida de la ficha del proyecto | RF-INS-03, RF-INS-04 |

**Criterios de aceptación**

1. **Dado** una compra de 50 unidades de anestesia, **cuando** registro la entrada, **entonces** la existencia aumenta en 50.
2. **Dado** una cita realizada, **cuando** el especialista registra el consumo de 2 unidades, **entonces** la existencia disminuye en 2 y el consumo queda asociado a la cita.
3. **Dado** un consumo mayor que la existencia, **cuando** lo registro, **entonces** el sistema lo rechaza (409).

- **Interfaz:** Insumos › Movimientos
- **API:** `POST /api/v1/insumos/:id/movimientos`; `GET /api/v1/insumos/:id/movimientos`

## Épica 12: Tablero de indicadores

> Proceso: Dashboard · Spec: `specs/012-tablero-indicadores/spec.md` · SRS §4.12 · Actores: Administrador, Recepcionista

Muestra los indicadores de negocio del consultorio: tratamientos por especialista, tratamientos más vendidos, ingresos del día, tratamientos activos, insumos críticos y un tablero mensual con gráficos. Las historias de la matriz para Administrador y «usuario» se unifican; el acceso se controla por permiso.

### HU-91 — Ver los tratamientos del día por especialista

**Como** Administrador o Recepcionista  
**quiero** ver cuántos tratamientos realizó hoy cada especialista  
**para** saber cuáles especialistas son los más solicitados

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Matriz Excel (HU_03.1.0 y HU_03.2.0) | HU_03.1.0 (4 CA), HU_03.2.0 (4 CA) | RF-DES-01 |

**Criterios de aceptación**

1. **Dado** cobros del día, **cuando** abro el tablero, **entonces** veo por especialista el número de tratamientos realizados y destacado el que más tiene.
2. **Dado** que no hay tratamientos hoy, **cuando** abro el tablero, **entonces** el indicador muestra 0.

- **Interfaz:** Inicio › Tablero
- **API:** `GET /api/v1/indicadores/tratamientos-por-especialista?fecha`

### HU-92 — Ver los tratamientos más vendidos del mes

**Como** Administrador o Recepcionista  
**quiero** ver los tratamientos más vendidos del mes  
**para** saber cuáles son los más demandados

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_03.1.1 y HU_03.2.1) | HU_03.1.1 (4 CA), HU_03.2.1 (4 CA) | RF-DES-02 |

**Criterios de aceptación**

1. **Dado** cobros del mes, **cuando** abro el tablero, **entonces** veo el top 5 de tratamientos por cantidad vendida con su ingreso.

- **Interfaz:** Inicio › Tablero
- **API:** `GET /api/v1/indicadores/tratamientos-top?mes`

### HU-93 — Ver los ingresos del día

**Como** Administrador o Recepcionista  
**quiero** ver el total cobrado en el día  
**para** conocer el movimiento de caja

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 2 pts | Matriz Excel (HU_03.1.2 y HU_03.2.2) | HU_03.1.2 (4 CA), HU_03.2.2 (4 CA) | RF-DES-03 |

**Criterios de aceptación**

1. **Dado** pagos del día, **cuando** abro el tablero, **entonces** veo el total recaudado por método de pago.
2. **Dado** que se anula un cobro, **cuando** vuelvo al tablero, **entonces** el total se actualiza sin ese cobro.

- **Interfaz:** Inicio › Tablero
- **API:** `GET /api/v1/indicadores/ingresos-dia?fecha`

### HU-94 — Ver los tratamientos activos

**Como** Administrador o Recepcionista  
**quiero** ver los tratamientos activos registrados  
**para** saber qué servicios se pueden ofrecer

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 1 pts | Matriz Excel (HU_03.1.3 y HU_03.2.3) | HU_03.1.3 (3 CA), HU_03.2.3 (4 CA) | RF-DES-04 |

**Criterios de aceptación**

1. **Dado** el tablero, **cuando** lo abro, **entonces** veo el número de tratamientos activos y un acceso a su lista, sin incluir los inactivos.

- **Interfaz:** Inicio › Tablero
- **API:** `GET /api/v1/tratamientos?estado=activo`

### HU-95 — Ver los insumos con baja existencia

**Como** Administrador  
**quiero** ver los insumos más utilizados en la semana y los que tienen baja existencia  
**para** llevar un mejor control de los insumos

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Baja | 3 pts | Matriz Excel (depende del módulo de insumos, TBD-05) | HU_03.1.4 (3 CA) | RF-DES-05 |

**Criterios de aceptación**

1. **Dado** consumos de la semana, **cuando** abro el tablero, **entonces** veo los insumos más consumidos y los que tienen menos de 5 unidades, con un mensaje de alerta.

- **Interfaz:** Inicio › Tablero
- **API:** `GET /api/v1/indicadores/insumos`

### HU-96 — Ver el tablero mensual con gráficos

**Como** Administrador  
**quiero** ver los indicadores del mes en gráficos de barras y circulares  
**para** analizar el desempeño del consultorio de un vistazo

| Prioridad | Estimación | Origen | Excel | Requerimientos |
|---|---|---|---|---|
| Media | 3 pts | Matriz Excel | HU_03.2.4 (5 CA) | RF-DES-06, RF-DES-07 |

**Criterios de aceptación**

1. **Dado** el mes en curso, **cuando** abro el tablero mensual, **entonces** veo en gráficos los tratamientos más vendidos, las ganancias, los pagos totales, los pagos por especialista y los insumos.
2. **Dado** un mes sin datos, **cuando** lo selecciono, **entonces** veo un mensaje que lo indica.

- **Interfaz:** Inicio › Tablero mensual
- **API:** `GET /api/v1/indicadores/mensual?mes`

## Anexo A. Cobertura RF → HU

| RF | Historia | Prioridad |
|---|---|---|
| RF-ROL-01 | HU-01 | Alta |
| RF-ROL-02 | HU-01 | Alta |
| RF-ROL-03 | HU-02 | Alta |
| RF-ROL-04 | HU-02 | Alta |
| RF-ROL-05 | HU-02 | Alta |
| RF-ROL-06 | HU-03 | Media |
| RF-ROL-07 | HU-04 | Media |
| RF-ROL-08 | HU-05 | Media |
| RF-ROL-09 | HU-06 | Alta |
| RF-ROL-10 | HU-06 | Alta |
| RF-ROL-11 | HU-06 | Alta |
| RF-ROL-12 | HU-07 | Media |
| RF-ROL-13 | HU-07 | Media |
| RF-ROL-14 | HU-08 | Alta |
| RF-ROL-15 | HU-08 | Alta |
| RF-ROL-16 | HU-09 | Media |
| RF-ROL-17 | HU-09 | Media |
| RF-ROL-18 | HU-10 | Media |
| RF-USR-01 | HU-11 | Alta |
| RF-USR-02 | HU-11 | Alta |
| RF-USR-03 | HU-12 | Alta |
| RF-USR-04 | HU-13 | Media |
| RF-USR-05 | HU-14 | Media |
| RF-USR-06 | HU-15 | Media |
| RF-USR-07 | HU-15 | Media |
| RF-USR-08 | HU-16 | Alta |
| RF-USR-09 | HU-16 | Alta |
| RF-USR-10 | HU-17 | Baja |
| RF-USR-11 | HU-18 | Media |
| RF-USR-12 | HU-19 | Baja |
| RF-ACC-01 | HU-20 | Alta |
| RF-ACC-02 | HU-20 | Alta |
| RF-ACC-03 | HU-20 | Alta |
| RF-ACC-04 | HU-21 | Alta |
| RF-ACC-05 | HU-21 | Alta |
| RF-ACC-06 | HU-21 | Alta |
| RF-ACC-07 | HU-22 | Alta |
| RF-ACC-08 | HU-23 | Alta |
| RF-ACC-09 | HU-23 | Alta |
| RF-ACC-10 | HU-23 | Alta |
| RF-ESP-01 | HU-24 | Alta |
| RF-ESP-02 | HU-24 | Alta |
| RF-ESP-03 | HU-25 | Alta |
| RF-ESP-04 | HU-26 | Media |
| RF-ESP-05 | HU-27 | Media |
| RF-ESP-06 | HU-28 | Alta |
| RF-ESP-07 | HU-29 | Alta |
| RF-ESP-08 | HU-29 | Alta |
| RF-ESP-09 | HU-30 | Baja |
| RF-ESP-10 | HU-31 | Baja |
| RF-HOR-01 | HU-32 | Alta |
| RF-HOR-02 | HU-32 | Alta |
| RF-HOR-03 | HU-33 | Alta |
| RF-HOR-04 | HU-33 | Alta |
| RF-HOR-05 | HU-34 | Media |
| RF-HOR-06 | HU-34 | Media |
| RF-HOR-07 | HU-34 | Media |
| RF-HOR-08 | HU-35 | Media |
| RF-HOR-09 | HU-35 | Media |
| RF-HOR-10 | HU-36 | Baja |
| RF-HOR-11 | HU-37 | Baja |
| RF-HOR-12 | HU-38 | Media |
| RF-HOR-13 | HU-39 | Baja |
| RF-HOR-14 | HU-40 | Media |
| RF-HOR-15 | HU-41 | Media |
| RF-HOR-16 | HU-41 | Media |
| RF-PAC-01 | HU-42 | Alta |
| RF-PAC-02 | HU-42 | Alta |
| RF-PAC-03 | HU-42 | Alta |
| RF-PAC-04 | HU-43 | Alta |
| RF-PAC-05 | HU-44 | Alta |
| RF-PAC-06 | HU-45 | Media |
| RF-PAC-07 | HU-45 | Media |
| RF-PAC-08 | HU-46 | Media |
| RF-PAC-09 | HU-47 | Media |
| RF-PAC-10 | HU-47 | Media |
| RF-PAC-11 | HU-48 | Baja |
| RF-PAC-12 | HU-48 | Baja |
| RF-PAC-13 | HU-49 | Media |
| RF-TRT-01 | HU-50 | Alta |
| RF-TRT-02 | HU-50 | Alta |
| RF-TRT-03 | HU-51 | Media |
| RF-TRT-04 | HU-52 | Alta |
| RF-TRT-05 | HU-53 | Baja |
| RF-TRT-06 | HU-54 | Alta |
| RF-TRT-07 | HU-55 | Media |
| RF-CIT-01 | HU-56 | Alta |
| RF-CIT-02 | HU-56 | Alta |
| RF-CIT-03 | HU-56 | Alta |
| RF-CIT-04 | HU-56 | Alta |
| RF-CIT-05 | HU-57 | Alta |
| RF-CIT-06 | HU-57 | Alta |
| RF-CIT-07 | HU-58 | Media |
| RF-CIT-08 | HU-59 | Media |
| RF-CIT-09 | HU-60 | Alta |
| RF-CIT-10 | HU-60 | Alta |
| RF-CIT-11 | HU-61 | Baja |
| RF-CIT-12 | HU-61 | Baja |
| RF-CIT-13 | HU-62 | Alta |
| RF-CIT-14 | HU-62 | Alta |
| RF-CIT-15 | HU-63 | Alta |
| RF-CIT-16 | HU-64 | Media |
| RF-CIT-17 | HU-65 | Media |
| RF-CIT-18 | HU-66 | Alta |
| RF-CIT-19 | HU-67 | Alta |
| RF-CIT-20 | HU-68 | Alta |
| RF-CIT-21 | HU-68 | Alta |
| RF-CIT-22 | HU-69 | Alta |
| RF-CIT-23 | HU-69 | Alta |
| RF-CIT-24 | HU-70 | Media |
| RF-CIT-25 | HU-70 | Media |
| RF-HCL-01 | HU-71 | Alta |
| RF-HCL-02 | HU-71 | Alta |
| RF-HCL-03 | HU-71 | Alta |
| RF-HCL-04 | HU-72 | Alta |
| RF-HCL-05 | HU-72 | Alta |
| RF-HCL-06 | HU-72 | Alta |
| RF-HCL-07 | HU-73 | Alta |
| RF-HCL-08 | HU-73 | Alta |
| RF-HCL-09 | HU-73 | Alta |
| RF-HCL-10 | HU-74 | Media |
| RF-HCL-11 | HU-74 | Media |
| RF-HCL-12 | HU-75 | Alta |
| RF-HCL-13 | HU-75 | Alta |
| RF-HCL-14 | HU-75 | Alta |
| RF-HCL-15 | HU-76 | Alta |
| RF-HCL-16 | HU-76 | Alta |
| RF-HCL-17 | HU-77 | Media |
| RF-HCL-18 | HU-77 | Media |
| RF-PAG-01 | HU-78 | Alta |
| RF-PAG-02 | HU-78 | Alta |
| RF-PAG-03 | HU-78 | Alta |
| RF-PAG-04 | HU-79 | Alta |
| RF-PAG-05 | HU-79 | Alta |
| RF-PAG-06 | HU-79 | Alta |
| RF-PAG-07 | HU-80 | Alta |
| RF-PAG-08 | HU-80 | Alta |
| RF-PAG-09 | HU-81 | Alta |
| RF-PAG-10 | HU-81 | Alta |
| RF-PAG-11 | HU-82 | Media |
| RF-PAG-12 | HU-83 | Media |
| RF-PAG-13 | HU-83 | Media |
| RF-PAG-14 | HU-84 | Media |
| RF-PAG-15 | HU-84 | Media |
| RF-PAG-16 | HU-85 | Media |
| RF-PAG-17 | HU-86 | Alta |
| RF-PAG-18 | HU-86 | Alta |
| RF-PAG-19 | HU-86 | Alta |
| RF-PAG-20 | HU-87 | Alta |
| RF-PAG-21 | HU-87 | Alta |
| RF-PAG-22 | HU-87 | Alta |
| RF-PAG-23 | HU-88 | Media |
| RF-PAG-24 | HU-88 | Media |
| RF-PAG-25 | HU-88 | Media |
| RF-INS-01 | HU-89 | Baja |
| RF-INS-02 | HU-89 | Baja |
| RF-INS-03 | HU-90 | Baja |
| RF-INS-04 | HU-90 | Baja |
| RF-DES-01 | HU-91 | Media |
| RF-DES-02 | HU-92 | Media |
| RF-DES-03 | HU-93 | Media |
| RF-DES-04 | HU-94 | Baja |
| RF-DES-05 | HU-95 | Baja |
| RF-DES-06 | HU-96 | Media |
| RF-DES-07 | HU-96 | Media |

## Anexo B. Trazabilidad con la matriz Excel

| Código en la matriz Excel | Historia v2.0 |
|---|---|
| HU0.1.1.0 | HU-04 |
| HU01.1.1 | HU-01 |
| HU01.1.2 | HU-02 |
| HU01.1.3 | HU-03 |
| HU01.1.4 | HU-07 |
| HU01.1.5 | HU-06 |
| HU01.1.6 | HU-08 |
| HU01.1.7 | HU-09 |
| HU01.1.8 | HU-10 |
| HU01.1.9 | HU-05 |
| HU02.1.0 | HU-14 |
| HU02.1.1 | HU-13 |
| HU02.1.2 | HU-11 |
| HU02.1.3 | HU-15 |
| HU02.1.4 | HU-12 |
| HU02.1.5 | HU-16 |
| HU02.1.6 | HU-17 |
| HU02.1.7 | HU-14 |
| HU02.1.8 | HU-12 |
| HU02.1.9 | HU-15 |
| HU02.1.10 | HU-13 |
| HU02.1.11 | HU-16 |
| HU02.1.12 | HU-18 |
| HU02.1.13 | HU-18 |
| HU02.2.1 | HU-20 |
| HU02.2.2 | HU-21 |
| HU02.2.3 | HU-22 |
| HU02.2.4 | HU-23 |
| HU_03.1.0 | HU-91 |
| HU_03.1.1 | HU-92 |
| HU_03.1.2 | HU-93 |
| HU_03.1.3 | HU-94 |
| HU_03.1.4 | HU-95 |
| HU_03.2.0 | HU-91 |
| HU_03.2.1 | HU-92 |
| HU_03.2.2 | HU-93 |
| HU_03.2.3 | HU-94 |
| HU_03.2.4 | HU-96 |
| HU_07.1.1 | HU-43 |
| HU_07.1.2 | HU-45 |
| HU_07.1.3 | HU-44 |
| HU_07.1.4 | HU-42 |
| HU_07.1.5 | HU-46 |
| HU_07.1.6 | HU-47 |
| HU_07.1.7 | HU-48 |
| HU_07.1.8 | HU-42 |
| HU_07.1.9 | HU-43 |
| HU_07.1.10 | HU-46 |
| HU_07.1.11 | HU-44 |
| HU_07.1.12 | HU-45 |
| HU_07.1.13 | HU-47 |
| HU_07.1.14 | HU-49 |
| HU_07.1.15 | HU-49 |
| HU_07.1.16 | HU-21 |
| HU_07.2.1 | HU-57 |
| HU_07.2.2 | HU-58 |
| HU_07.2.3 | HU-59 |
| HU_07.2.4 | HU-56 |
| HU_07.2.5 | HU-60 |
| HU_07.2.6 | HU-61 |
| HU_07.2.7 | HU-62 |
| HU_07.2.8 | HU-63 |
| HU_07.2.9 | HU-64 |
| HU_07.2.10 | HU-65 |
| HU_07.2.20 | HU-66 |
| HU_07.2.21 | HU-66 |
| HU_07.2.22 | HU-67 |
| HU_07.2.23 | HU-67 |
| HU_08.1.1 | HU-35 |
| HU_08.1.2 | HU-36 |
| HU_08.1.3 | HU-37 |
| HU_08.1.4 | HU-34 |
| HU_08.1.5 | HU-38 |
| HU_08.1.6 | HU-39 |
| HU_08.1.7 | HU-40 |
| HU_08.1.14 | HU-36 |
| HU_08.1.15 | HU-35 |
| HU_09.1.1 | HU-50 |
| HU_09.1.2 | HU-51 |
| HU_09.1.3 | HU-52 |
| HU_09.1.4 | HU-53 |
| HU_09.1.5 | HU-54 |
| HU_09.1.6 | HU-55 |
| HU_09.1.7 | HU-54 |
| HU_12.1.1 | HU-81 |
| HU_12.1.2 | HU-82 |
| HU_12.1.3 | HU-81 |
| HU_12.1.4 | HU-78 |
| HU_12.1.5 | HU-83 |
| HU_12.1.6 | HU-84 |
| HU_12.1.7 | HU-79 |
| HU_12.1.8 | HU-79 |
| HU_12.1.9 | HU-79 |
| HU_12.1.10 | HU-80 |
| HU_12.1.11 | HU-80 |
| HU_12.1.12 | HU-80 |
| HU_12.1.13 | HU-80 |
| HU_12.1.14 | HU-83 |
| HU_12.1.28 | HU-85 |
| HU_12.1.29 | HU-85 |
| HU_12.1.30 | HU-84 |
| HU_13.1.1 | HU-25 |
| HU_13.1.2 | HU-26 |
| HU_13.1.3 | HU-27 |
| HU_13.1.4 | HU-24 |
| HU_13.1.5 | HU-28 |
| HU_13.1.6 | HU-29 |
| HU_13.1.7 | HU-30 |
| HU_13.1.13 | HU-31 |

**Historias inferidas de la ficha (no estaban en la matriz):** HU-19 Generar el reporte de usuarios, HU-32 Configurar el horario de un especialista, HU-33 Consultar, editar e inactivar horarios, HU-41 Registrar la asistencia del personal, HU-68 Solicitar una cita como paciente, HU-69 Reprogramar o cancelar mi cita, HU-70 Recordar las citas a los pacientes, HU-71 Abrir la historia clínica con la anamnesis, HU-72 Registrar la evolución de una atención, HU-73 Registrar y consultar el odontograma, HU-74 Adjuntar radiografías e imágenes, HU-75 Consultar la historia clínica, HU-76 Registrar el plan de tratamiento, HU-77 Registrar el consentimiento informado, HU-86 Crear un plan de pago por cuotas, HU-87 Registrar un abono, HU-88 Consultar los pagos pendientes, HU-89 Registrar y consultar insumos, HU-90 Registrar entradas y consumos de insumos.

## Anexo C. Equivalencias v1.0 → v2.0

Las rúbricas de las evidencias 2 y 3 citan los IDs de la v1.0; esta tabla los ubica en la v2.0.

| HU v1.0 | Título v1.0 | HU v2.0 |
|---|---|---|
| HU-01 | Configurar roles con permisos claros | HU-01, HU-08 |
| HU-02 | Acceder al sistema según mi rol | HU-20 |
| HU-03 | Registrar un paciente nuevo en consulta | HU-42 |
| HU-04 | Mantener el odontograma actualizado | HU-73 |
| HU-05 | Agendar una cita sin duplicaciones | HU-56 |
| HU-06 | Solicitar cita como paciente | HU-68 |
| HU-07 | Modificar o cancelar una cita | HU-60, HU-69 |
| HU-08 | Definir el catálogo de tratamientos | HU-50 |
| HU-09 | Ofrecer un plan de pago por cuotas | HU-86 |
| HU-10 | Ver los pagos pendientes del día | HU-88 |
| HU-11 | Configurar la agenda de un especialista | HU-32, HU-33 |
| HU-12 | Ver el desempeño del consultorio de un vistazo | HU-91, HU-96 |
| HU-13 | Registrar novedades operativas | HU-34 |

