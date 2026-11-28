# SRS — Sistema de Gestión del Consultorio Odontológico

## 1. Introducción

### 1.1 Propósito

Esta Especificación de Requerimientos de Software define el comportamiento funcional y las restricciones no funcionales del **Sistema de Gestión del Consultorio Odontológico** para un consultorio ubicado en la Calle 55A No. 35-227, City Médica Torre II, Local 316, Rionegro (Antioquia) (nombre por definir, TBD-01). Cubre el sistema completo: roles y permisos, usuarios y acceso, especialistas, horarios, novedades y asistencia, pacientes, tratamientos, citas, historia clínica con odontograma, cobros y planes de pago, insumos y tablero de indicadores.

Esta es la **versión 2.0**. Sustituye a la v1.0 (2026-08-06), que solo recogía una parte de la matriz de historias de usuario. La v2.0 cubre el total del sistema: 12 características, 96 historias de usuario y 165 requerimientos funcionales, y sirve de insumo directo para el Desarrollo Guiado por Especificaciones (Spec-Driven Development) con GitHub spec-kit.

### 1.2 Convenciones del documento

- `RF-<CAR>-##` — requerimiento funcional; `<CAR>` es el código de la característica (tabla de la sección 4). La numeración es correlativa dentro de cada característica y no se reutiliza.
- `RNF-<CAT>-##` — requerimiento no funcional, con categorías fijas: `REN` rendimiento, `SEG` seguridad informática, `PRI` privacidad y datos personales, `SAF` seguridad física/safety, `USA` usabilidad, `CAL` otros atributos de calidad, `TEC` restricción tecnológica.
- `RN-##` — regla de negocio; `HU-##` — historia de usuario (`historias-usuario-Centro_Odontologico.md`); `TBD-##` — asunto pendiente (Apéndice C).
- `FR-###` — numeración de requerimientos dentro de cada spec de spec-kit; cada FR indica entre paréntesis el `RF-` del que proviene.
- Prioridad: **Alta** (sin esto el sistema no cumple su propósito), **Media** (el sistema es utilizable con trabajo manual adicional), **Baja** (mejora postergable). La prioridad del RF es la de su historia.
- «Debe» expresa una obligación vinculante. *Fuente* indica la historia v2.0 y el código de la matriz Excel del que proviene, o «inferida» si se dedujo de la ficha.
- La característica (sección 4) equivale a un **módulo**, a una **épica** del archivo de historias y a una **spec** (`specs/NNN-modulo/spec.md`).

### 1.3 Audiencia objetivo y sugerencias de lectura

- **Aprendices / equipo de desarrollo:** secciones 2.5, 3, 4 y 5 completas; luego la spec del módulo asignado y `constitution.md`.
- **QA / pruebas:** sección 4 (columna Verificación), sección 5 y los criterios Given-When-Then del archivo de historias.
- **Cliente (Centro Odontológico (Rionegro)):** secciones 1 y 2 para validar alcance y objetivos.
- **Instructores / Product Owner:** sección 4 (trazabilidad), Apéndice C (TBD) y Apéndice D (trazabilidad HU → RF → spec).

### 1.4 Alcance del producto

El sistema es una **aplicación web responsive** que reemplaza el agendamiento manual, las historias clínicas en papel y el cobro manual. La recepción agenda y cobra; los especialistas consultan su agenda y diligencian la historia clínica y el odontograma; los pacientes solicitan, reprograman y cancelan sus citas y consultan sus pagos; la administración configura el sistema y mide el desempeño.

Objetivos de negocio (ficha, problemas 1 a 4): eliminar errores y duplicaciones de citas, tener la historia clínica digital disponible y segura para el personal autorizado, agilizar el cobro con planes de pago y abonos y contar con indicadores clínicos y financieros.

**Fuera de alcance de esta versión:**

- Facturación electrónica ante la DIAN y Registro Individual de Prestación de Servicios (RIPS): el sistema genera comprobantes internos; la integración queda pendiente (TBD-03).
- Integración con EPS, aseguradoras o laboratorios dentales externos.
- Visualización DICOM avanzada de radiografías: se adjuntan como imagen o PDF.
- Nómina del personal y contabilidad.

### 1.5 Referencias

- Ficha del proyecto — `Ficha Proyecto/Proyecto Centro Odontológico.docx`.
- Matriz de historias de usuario — `Matriz Historias de Usuario/Matriz Historias de Usuario_Odontología MDV2.xlsx` (109 filas, con historias repetidas por rol y algunas incompletas).
- SRS v1.0 e historias v1.0 — `Requisitos (SRS)/v1.0/`.
- IEEE Std 830-1998, *Recommended Practice for Software Requirements Specifications*.
- Ley 1581 de 2012 (datos personales; los datos de salud son datos sensibles); Resolución 1995 de 1999 y Resolución 839 de 2017 del Ministerio de Salud (manejo, reserva y conservación de la historia clínica); Ley 35 de 1989 (ética odontológica).
- GitHub spec-kit — https://github.com/github/spec-kit.

## 2. Descripción general

### 2.1 Perspectiva del producto

Producto nuevo y autocontenido. Monolito web: un servidor Node.js/Express expone la API REST y sirve el frontend, sobre MySQL. Servicios externos: correo (y WhatsApp/SMS opcional) para recordatorios y recuperación de contraseña (TBD-02); facturación electrónica opcional (TBD-03).

### 2.2 Funciones del producto

- **Roles y permisos** — registro, edición, consulta, búsqueda, estado y eliminación de roles y asignación de permisos por módulo.
- **Gestión de usuarios** — registro, listado, búsqueda, detalle, edición, estado y eliminación de usuarios; perfil propio y reporte.
- **Gestión de acceso** — inicio y cierre de sesión, registro de pacientes y recuperación de contraseña.
- **Especialistas** — registro, consulta, edición, estado y eliminación de especialistas (odontólogos, higienistas, auxiliares).
- **Horarios, novedades y asistencia** — horario semanal de atención de cada especialista, novedades de entrada y salida y registro de asistencia.
- **Pacientes** — registro, consulta, búsqueda, edición, estado y eliminación de pacientes; información propia del paciente.
- **Tratamientos** — catálogo de tratamientos con precio, descripción y duración.
- **Citas** — agenda, registro, edición, estados y tratamientos de las citas; autoservicio del paciente y recordatorios.
- **Historia clínica** — historia clínica digital con anamnesis, evoluciones, odontograma, radiografías, plan de tratamiento y consentimientos.
- **Cobros y planes de pago** — cobros de tratamientos asociados a citas, comprobantes en PDF, anulaciones, planes de pago por cuotas, abonos y cartera.
- **Insumos** — catálogo básico de insumos, entradas y consumos, para el indicador de insumos.
- **Tablero de indicadores** — indicadores de tratamientos por especialista, tratamientos más vendidos, ingresos del día, catálogo activo e insumos.

### 2.3 Clases de usuario y características

| Clase | Descripción | Frecuencia de uso | Privilegios | Importancia |
|---|---|---|---|---|
| Administrador | Dueño o director del consultorio; configura el sistema y analiza el negocio | Diaria | Acceso total | Alta |
| Recepcionista | Personal de recepción; agenda citas, registra pacientes y cobra | Diaria | Pacientes, citas, cobros, planes de pago, novedades de consulta; sin historia clínica completa ni configuración | Alta |
| Especialista | Odontólogo, higienista o auxiliar | Diaria | Su agenda, sus novedades, historia clínica y odontograma de sus pacientes, plan de tratamiento | Alta |
| Paciente | Persona atendida en el consultorio | Ocasional | Solicitar, reprogramar y cancelar sus citas; ver sus pagos y su información | Media |

### 2.4 Ambiente de operación

Navegadores Chrome, Edge, Firefox y Safari en sus dos últimas versiones mayores: computador de recepción, computador o tableta en cada consultorio (especialista) y celular (pacientes). Servidor Node.js 20 LTS y MySQL 8.

### 2.5 Restricciones de diseño e implementación

El stack es una restricción del programa de formación (no una preferencia de diseño) y se detalla en `constitution.md`:

| ID | Requerimiento | Prioridad | Verificación |
|---|---|---|---|
| RNF-TEC-01 | El backend debe ser un monolito en Node.js 20 LTS con Express, organizado por capas (rutas, controladores, servicios, repositorios). | Alta | Inspección |
| RNF-TEC-02 | La base de datos debe ser MySQL 8, accedida con `mysql2/promise` mediante pool y consultas parametrizadas, sin ORM. | Alta | Inspección |
| RNF-TEC-03 | El frontend debe construirse con HTML5, CSS3 y JavaScript vanilla (ES2020, módulos ES), sin frameworks ni librerías. | Alta | Inspección |
| RNF-TEC-04 | La comunicación debe hacerse mediante una API REST JSON versionada en `/api/v1` con autenticación JWT. | Alta | Inspección |

### 2.6 Documentación de usuario

Manual de usuario por rol (Administrador, Recepcionista, Especialista, Paciente) y manual técnico (instalación, variables de entorno, scripts SQL, colección de pruebas), en PDF.

### 2.7 Supuestos y dependencias

- **Supuesto:** El consultorio atiende con varios especialistas (odontólogos, higienistas y auxiliares), cada uno con su horario semanal; las citas se agendan dentro de ese horario.
- **Supuesto:** La historia clínica es odontológica (anamnesis, evoluciones, odontograma, radiografías, plan de tratamiento y consentimientos); no reemplaza la historia médica general del paciente.
- **Supuesto:** Los insumos se controlan de forma básica (existencias y consumos) solo para alimentar el indicador de insumos de la matriz (TBD-05).
- **Dependencia:** Servicio de correo SMTP para recuperación de contraseña, confirmaciones y recordatorios de citas (TBD-02).

## 3. Requerimientos de interfaz externa

### 3.1 Interfaces de usuario

Interfaz web en español con menú según permisos: Inicio (tablero), Agenda, Citas, Pacientes, Historia clínica, Especialistas, Horarios y novedades, Tratamientos, Cobros y planes de pago, Insumos y Configuración. La agenda se muestra por día y por semana, con una columna por especialista y colores por estado de cita.

Estándares: tablas con buscador, paginación y distinción visual de registros inactivos (gris y etiqueta «Inactivo») con acciones limitadas; formularios con validación en línea; confirmación con `<dialog>` antes de cambiar estados, eliminar o anular; vista previa antes de generar PDF; formatos colombianos (dd/mm/aaaa, hora de 12 h, `$ 150.000`).

### 3.2 Interfaces de hardware

No aplica: el sistema no interactúa con equipos odontológicos ni con equipos de rayos X; las radiografías se adjuntan como archivos de imagen o PDF.

### 3.3 Interfaces de software

- **MySQL 8** — almacenamiento de todas las entidades (sección 6.1).
- **Servicio de correo (SMTP)** — recuperación de contraseña, confirmaciones y recordatorios de citas, comprobantes en PDF (TBD-02).
- **Almacenamiento de archivos** — carpeta del servidor o servicio de objetos para radiografías, consentimientos y soportes, fuera de la carpeta pública.

### 3.4 Interfaces de comunicaciones

HTTPS (TLS 1.2 o superior) con JSON sobre la API REST `/api/v1` y token JWT en `Authorization: Bearer`. Los archivos clínicos se descargan solo mediante endpoints autenticados (nunca por URL pública).

## 4. Características del sistema

Códigos de característica: `ROL` Roles y permisos, `USR` Gestión de usuarios, `ACC` Gestión de acceso, `ESP` Especialistas, `HOR` Horarios, novedades y asistencia, `PAC` Pacientes, `TRT` Tratamientos, `CIT` Citas, `HCL` Historia clínica, `PAG` Cobros y planes de pago, `INS` Insumos, `DES` Tablero de indicadores.

| § | Característica | Código | Prioridad | HU | RF | Spec |
|---|---|---|---|---|---|---|
| 4.1 | Roles y permisos | ROL | Alta | 10 | 18 | `001-roles-permisos` |
| 4.2 | Gestión de usuarios | USR | Alta | 9 | 12 | `002-gestion-usuarios` |
| 4.3 | Gestión de acceso | ACC | Alta | 4 | 10 | `003-gestion-acceso` |
| 4.4 | Especialistas | ESP | Alta | 8 | 10 | `004-especialistas` |
| 4.5 | Horarios, novedades y asistencia | HOR | Alta | 10 | 16 | `005-horarios-novedades` |
| 4.6 | Pacientes | PAC | Alta | 8 | 13 | `006-pacientes` |
| 4.7 | Tratamientos | TRT | Alta | 6 | 7 | `007-tratamientos` |
| 4.8 | Citas | CIT | Alta | 15 | 25 | `008-citas` |
| 4.9 | Historia clínica | HCL | Alta | 7 | 18 | `009-historia-clinica` |
| 4.10 | Cobros y planes de pago | PAG | Alta | 11 | 25 | `010-cobros-pagos` |
| 4.11 | Insumos | INS | Baja | 2 | 4 | `011-insumos` |
| 4.12 | Tablero de indicadores | DES | Media | 6 | 7 | `012-tablero-indicadores` |

### 4.1 Roles y permisos

**4.1.1 Descripción y prioridad**

Administra los roles y los permisos que cada rol tiene sobre los módulos; un módulo puede tener varios permisos (ver, crear, editar, cambiar estado, eliminar). **Prioridad: Alta.**

Actores: Administrador. Historias: HU-01, HU-02, HU-03, HU-04, HU-05, HU-06, HU-07, HU-08, HU-09, HU-10. Spec: `specs/001-roles-permisos/spec.md`.

**4.1.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-01 | Administrador solicita registrar un rol con nombre, descripción, estado y permisos | El sistema crea el rol y muestra «Rol registrado». |
| HU-02 | Administrador solicita editar el nombre, la descripción y los permisos de un rol | El formulario muestra sus datos y permisos actuales y puedo seleccionar o deseleccionar permisos. |
| HU-03 | Administrador solicita ver los roles en una tabla con su estado y acciones | Veo una tabla con nombre, estado y acciones (ver, editar, eliminar), con los inactivos diferenciados visualmente. |
| HU-04 | Administrador solicita ver la información de un rol | Veo nombre, descripción, usuarios asociados, y módulos con sus permisos, y un botón Editar. |
| HU-05 | Administrador solicita buscar roles por nombre y estado | La tabla muestra solo los que coinciden. |
| HU-06 | Administrador solicita activar o desactivar un rol | El sistema me pide confirmar indicando que se desactivarán 3 usuarios; al confirmar, rol y usuarios quedan inactivos. |
| HU-07 | Administrador solicita eliminar un rol que no se usa | Se elimina y la lista se actualiza. |
| HU-08 | Administrador solicita asignar permisos de los módulos a un rol | Veo todos los permisos del catálogo agrupados por módulo y puedo marcar más de uno por módulo. |
| HU-09 | Administrador solicita retirar un permiso asignado a un rol | Se desasocia del rol y los usuarios con ese rol pierden la función en su siguiente petición. |
| HU-10 | Administrador solicita ver los permisos asociados a un rol con su módulo | Veo una tabla con permiso y nombre del módulo, y casillas para seleccionar o deseleccionar cada permiso del módulo. |

**4.1.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-ROL-01 | El sistema debe registrar roles con nombre (máximo 40), descripción (máximo 120), estado y uno o más permisos. | Alta | HU-01 · HU01.1.1 | Prueba funcional (API) |
| RF-ROL-02 | El sistema debe rechazar nombres de rol duplicados y mostrar mensaje de éxito o de error. | Alta | HU-01 · HU01.1.1 | Prueba de interfaz + API |
| RF-ROL-03 | El sistema debe permitir editar nombre, descripción y permisos de un rol con el formulario precargado. | Alta | HU-02 · HU01.1.2 | Prueba funcional (API) |
| RF-ROL-04 | El sistema debe rechazar la edición cuando el rol haya cambiado desde que se abrió el formulario o el formulario supere 20 minutos abierto, pidiendo recargar. | Alta | HU-02 · HU01.1.2 | Prueba funcional (API) |
| RF-ROL-05 | El sistema debe validar campos vacíos, tipos y nombres duplicados al editar. | Alta | HU-02 · HU01.1.2 | Prueba funcional (API) |
| RF-ROL-06 | El sistema debe listar todos los roles con nombre, estado y acciones, diferenciando visualmente los inactivos y limitando sus acciones. | Media | HU-03 · HU01.1.3 | Prueba funcional (API) |
| RF-ROL-07 | El sistema debe mostrar el detalle de un rol con nombre, descripción, usuarios asociados, módulos y permisos, con acceso directo a su edición. | Media | HU-04 · HU0.1.1.0 | Prueba de interfaz + API |
| RF-ROL-08 | El sistema debe buscar roles por nombre y estado mostrando los resultados en la tabla e informando cuando no haya coincidencias. | Media | HU-05 · HU01.1.9 | Prueba funcional (API) |
| RF-ROL-09 | El sistema debe cambiar el estado de un rol con confirmación previa. | Alta | HU-06 · HU01.1.5 | Prueba funcional (API) |
| RF-ROL-10 | El sistema debe desactivar los usuarios asociados al desactivar un rol, informando cuántos se afectarán antes de confirmar. | Alta | HU-06 · HU01.1.5 | Prueba funcional (API) |
| RF-ROL-11 | El sistema debe impedir desactivar roles base. | Alta | HU-06 · HU01.1.5 | Prueba funcional (API) |
| RF-ROL-12 | El sistema debe eliminar roles sin usuarios activos, con confirmación, y retornar la lista actualizada. | Media | HU-07 · HU01.1.4 | Prueba funcional (API) |
| RF-ROL-13 | El sistema debe impedir eliminar roles con usuarios activos o roles base. | Media | HU-07 · HU01.1.4 | Prueba funcional (API) |
| RF-ROL-14 | El sistema debe mostrar todos los permisos existentes y asociar al rol los seleccionados, admitiendo varios permisos por módulo. | Alta | HU-08 · HU01.1.6 | Prueba de interfaz + API |
| RF-ROL-15 | El sistema debe exigir al menos un permiso asociado al rol. | Alta | HU-08 · HU01.1.6 | Prueba funcional (API) |
| RF-ROL-16 | El sistema debe desasociar permisos de un rol y limitar inmediatamente las funciones de sus usuarios. | Media | HU-09 · HU01.1.7 | Prueba funcional (API) |
| RF-ROL-17 | El sistema debe impedir retirar el último permiso de un rol. | Media | HU-09 · HU01.1.7 | Prueba funcional (API) |
| RF-ROL-18 | El sistema debe listar los permisos de un rol con su módulo y permitir seleccionarlos o deseleccionarlos desde la misma vista. | Media | HU-10 · HU01.1.8 | Prueba funcional (API) |

### 4.2 Gestión de usuarios

**4.2.1 Descripción y prioridad**

Administra las cuentas del personal y de los pacientes. Las historias de la matriz para «Administrador» y «Usuario» sobre la misma acción se unifican. **Prioridad: Alta.**

Actores: Administrador, Recepcionista, Especialista, Paciente. Historias: HU-11, HU-12, HU-13, HU-14, HU-15, HU-16, HU-17, HU-18, HU-19. Depende de: 001-roles-permisos. Spec: `specs/002-gestion-usuarios/spec.md`.

**4.2.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-11 | Administrador solicita registrar un usuario con sus datos, rol y contraseña | El sistema crea el usuario activo y muestra «Usuario registrado». |
| HU-12 | Administrador o Recepcionista solicita ver la tabla de usuarios | Veo nombre, apellido, identificación, correo, teléfono, rol, estado y acciones, con los inactivos diferenciados y con acciones limitadas. |
| HU-13 | Administrador o Recepcionista solicita buscar usuarios por nombre, apellido, identificación, correo, rol, teléfono o estado | La tabla muestra solo los usuarios cuyos campos contienen ese texto. |
| HU-14 | Administrador o Recepcionista solicita ver toda la información de un usuario | Veo todos sus datos excepto la contraseña. |
| HU-15 | Administrador o Recepcionista solicita editar los datos de un usuario | El sistema actualiza los datos y lo confirma. |
| HU-16 | Administrador o Recepcionista solicita activar o desactivar un usuario en cualquier momento | Queda inactivo y no puede iniciar sesión ni realizar acciones. |
| HU-17 | Administrador solicita eliminar un usuario que ya no se necesita | Se elimina y veo «Usuario eliminado». |
| HU-18 | Usuario autenticado solicita ver y actualizar mis datos personales | Veo mis datos completos. |
| HU-19 | Administrador solicita generar un reporte de usuarios por rol y estado | Veo la lista con totales por estado y puedo exportarla a PDF o CSV. |

**4.2.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-USR-01 | El sistema debe registrar usuarios con nombre, apellido, correo, tipo y número de documento, celular, dirección, ciudad, rol y contraseña. | Alta | HU-11 · HU02.1.2 | Prueba funcional (API) |
| RF-USR-02 | El sistema debe rechazar correo, celular o documento duplicados y usuarios sin rol, mostrando mensaje de éxito o error. | Alta | HU-11 · HU02.1.2 | Prueba funcional (API) |
| RF-USR-03 | El sistema debe listar los usuarios con nombre, apellido, identificación, correo, teléfono, rol, estado y acciones, distinguiendo y limitando los inactivos. | Alta | HU-12 · HU02.1.4, HU02.1.8 | Prueba funcional (API) |
| RF-USR-04 | El sistema debe buscar usuarios por nombre, apellido, identificación, correo, rol, teléfono y estado, mostrando solo los coincidentes o un mensaje si no hay. | Media | HU-13 · HU02.1.1, HU02.1.10 | Prueba funcional (API) |
| RF-USR-05 | El sistema debe mostrar el detalle completo de un usuario sin datos de autenticación y un mensaje claro si no se puede cargar. | Media | HU-14 · HU02.1.0, HU02.1.7 | Prueba de interfaz + API |
| RF-USR-06 | El sistema debe permitir editar los datos de usuarios activos con las validaciones del registro. | Media | HU-15 · HU02.1.3, HU02.1.9 | Prueba funcional (API) |
| RF-USR-07 | El sistema debe impedir editar usuarios inactivos y aplicar el límite de 20 minutos del formulario. | Media | HU-15 · HU02.1.3, HU02.1.9 | Prueba funcional (API) |
| RF-USR-08 | El sistema debe cambiar el estado de un usuario entre activo e inactivo, con confirmación, en cualquier momento. | Alta | HU-16 · HU02.1.5, HU02.1.11 | Prueba funcional (API) |
| RF-USR-09 | El sistema debe impedir el acceso y las acciones de los usuarios inactivos. | Alta | HU-16 · HU02.1.5, HU02.1.11 | Prueba funcional (API) |
| RF-USR-10 | El sistema debe eliminar solo usuarios inactivos sin acciones pendientes, con confirmación y mensaje de resultado. | Baja | HU-17 · HU02.1.6 | Prueba funcional (API) |
| RF-USR-11 | El sistema debe permitir a cada usuario ver y editar sus datos personales, excepto el rol, con las validaciones del registro. | Media | HU-18 · HU02.1.12, HU02.1.13 | Prueba funcional (API) |
| RF-USR-12 | El sistema debe generar el reporte de usuarios por rol y estado con totales, exportable a PDF y CSV. | Baja | HU-19 · Inferida (ficha) | Prueba funcional (API) |

### 4.3 Gestión de acceso

**4.3.1 Descripción y prioridad**

Controla el ingreso al sistema con correo y contraseña, el registro de pacientes y la recuperación de contraseña por correo. **Prioridad: Alta.**

Actores: Administrador, Recepcionista, Especialista, Paciente. Historias: HU-20, HU-21, HU-22, HU-23. Depende de: 002-gestion-usuarios. Spec: `specs/003-gestion-acceso/spec.md`.

**4.3.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-20 | Usuario registrado solicita iniciar sesión con mi correo y contraseña | El sistema crea la sesión y me lleva al inicio de mi rol. |
| HU-21 | Paciente solicita registrarme con mis datos y una contraseña | El sistema crea mi usuario con rol Paciente y mi ficha de paciente y muestra «Registro exitoso». |
| HU-22 | Usuario autenticado solicita cerrar mi sesión | El sistema la invalida y me redirige a Iniciar sesión. |
| HU-23 | Usuario registrado solicita recuperar mi contraseña con el correo de mi cuenta | Recibo un enlace válido por 1 hora y de un solo uso. |

**4.3.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-ACC-01 | El sistema debe autenticar con correo y contraseña a usuarios de cuentas activas y crear la sesión (token JWT). | Alta | HU-20 · HU02.2.1 | Prueba funcional (API) |
| RF-ACC-02 | El sistema debe informar cuando las credenciales no coinciden o la cuenta está desactivada. | Alta | HU-20 · HU02.2.1 | Prueba funcional (API) |
| RF-ACC-03 | El sistema debe bloquear temporalmente un correo tras 5 intentos fallidos en 15 minutos. | Alta | HU-20 · HU02.2.1 | Prueba funcional (API) |
| RF-ACC-04 | El sistema debe permitir a los pacientes crear su cuenta con sus datos personales, contraseña y autorización de datos sensibles. | Alta | HU-21 · HU02.2.2, HU_07.1.16 | Prueba funcional (API) |
| RF-ACC-05 | El sistema debe validar la política de contraseña y la unicidad de correo y documento. | Alta | HU-21 · HU02.2.2, HU_07.1.16 | Prueba funcional (API) |
| RF-ACC-06 | El sistema debe crear o vincular la ficha de paciente con la cuenta. | Alta | HU-21 · HU02.2.2, HU_07.1.16 | Prueba funcional (API) |
| RF-ACC-07 | El sistema debe cerrar la sesión invalidando el token, exigir una nueva sesión y redirigir al inicio de sesión. | Alta | HU-22 · HU02.2.3 | Prueba funcional (API) |
| RF-ACC-08 | El sistema debe enviar un enlace de recuperación de un solo uso válido por 1 hora al correo de una cuenta activa. | Alta | HU-23 · HU02.2.4 | Prueba funcional (entorno de pruebas de correo) |
| RF-ACC-09 | El sistema debe verificar que la nueva contraseña coincida con su confirmación y cumpla la política. | Alta | HU-23 · HU02.2.4 | Prueba funcional (API) |
| RF-ACC-10 | El sistema debe enviar un correo de confirmación al cambiar la contraseña. | Alta | HU-23 · HU02.2.4 | Prueba funcional (entorno de pruebas de correo) |

### 4.4 Especialistas

**4.4.1 Descripción y prioridad**

Gestiona la información del personal especializado: datos personales y de contacto, especialidad, registro profesional y fecha de contrato, con su cuenta de acceso. **Prioridad: Alta.**

Actores: Administrador, Especialista. Historias: HU-24, HU-25, HU-26, HU-27, HU-28, HU-29, HU-30, HU-31. Depende de: 002-gestion-usuarios. Spec: `specs/004-especialistas/spec.md`.

**4.4.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-24 | Administrador solicita registrar un especialista con sus datos personales, contrato y cuenta de acceso | El sistema crea el especialista activo y su usuario con rol Especialista. |
| HU-25 | Administrador solicita ver la lista de especialistas | Veo nombre, identificación, teléfono, correo, tipo, estado y acciones, diferenciando los inactivos. |
| HU-26 | Administrador solicita buscar especialistas por nombre, identificación y estado | Veo los coincidentes o «No se encontraron especialistas». |
| HU-27 | Administrador solicita ver toda la información de un especialista | Veo sus datos organizados por secciones (personales, profesionales, contacto), su horario semanal y sus próximas citas. |
| HU-28 | Administrador solicita editar la información de un especialista | El sistema guarda los cambios. |
| HU-29 | Administrador solicita activar o desactivar un especialista | Queda inactivo, su usuario se inactiva y no aparece para agendar. |
| HU-30 | Administrador solicita eliminar el registro de un especialista desactivado | Se elimina y veo «Especialista eliminado». |
| HU-31 | Especialista solicita ver la información que el consultorio tiene sobre mí | Veo mis datos organizados y mi horario. |

**4.4.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-ESP-01 | El sistema debe registrar especialistas con datos personales, fecha de contrato, documento, contacto, tipo, especialidad, registro profesional y contraseña, creando su usuario con rol Especialista. | Alta | HU-24 · HU_13.1.4 | Prueba funcional (API) |
| RF-ESP-02 | El sistema debe validar campos obligatorios, mayoría de edad y unicidad de documento y correo. | Alta | HU-24 · HU_13.1.4 | Prueba funcional (API) |
| RF-ESP-03 | El sistema debe listar los especialistas con nombre, identificación, teléfono, correo, tipo, estado y acciones, diferenciando y limitando los inactivos. | Alta | HU-25 · HU_13.1.1 | Prueba funcional (API) |
| RF-ESP-04 | El sistema debe buscar especialistas por nombre, identificación y estado e informar cuando no haya coincidencias. | Media | HU-26 · HU_13.1.2 | Prueba funcional (API) |
| RF-ESP-05 | El sistema debe mostrar el detalle del especialista con datos personales, profesionales y de contacto, su horario y sus próximas citas. | Media | HU-27 · HU_13.1.3 | Prueba de interfaz + API |
| RF-ESP-06 | El sistema debe permitir editar los datos del especialista con las validaciones del registro, incluida la unicidad de documento y correo. | Alta | HU-28 · HU_13.1.5 | Prueba funcional (API) |
| RF-ESP-07 | El sistema debe cambiar el estado del especialista con confirmación, inactivando su usuario y excluyéndolo de la agenda. | Alta | HU-29 · HU_13.1.6 | Prueba funcional (API) |
| RF-ESP-08 | El sistema debe impedir desactivar especialistas con citas pendientes. | Alta | HU-29 · HU_13.1.6 | Prueba funcional (API) |
| RF-ESP-09 | El sistema debe eliminar especialistas inactivos sin citas ni anotaciones clínicas, con confirmación y mensaje de resultado. | Baja | HU-30 · HU_13.1.7 | Prueba funcional (API) |
| RF-ESP-10 | El sistema debe mostrar al Especialista autenticado su información y su horario. | Baja | HU-31 · HU_13.1.13 | Prueba de interfaz + API |

### 4.5 Horarios, novedades y asistencia

**4.5.1 Descripción y prioridad**

Define el horario semanal de atención de cada especialista (base de la agenda), registra las novedades puntuales de horario y controla la asistencia del personal. **Prioridad: Alta.**

Actores: Administrador, Recepcionista, Especialista. Historias: HU-32, HU-33, HU-34, HU-35, HU-36, HU-37, HU-38, HU-39, HU-40, HU-41. Depende de: 004-especialistas. Spec: `specs/005-horarios-novedades/spec.md`.

**4.5.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-32 | Administrador solicita registrar las franjas semanales de atención de un especialista | Las dos franjas quedan activas y la agenda las muestra disponibles. |
| HU-33 | Administrador o Recepcionista solicita consultar los horarios de los especialistas y ajustarlos | Veo las franjas con hora de inicio, fin, consultorio y estado. |
| HU-34 | Administrador solicita registrar una novedad de entrada y salida de un especialista en una fecha con su motivo | La novedad queda pendiente y la agenda de ese día usa ese horario. |
| HU-35 | Administrador o Especialista solicita ver las novedades registradas | Veo especialista, fecha, hora de entrada, hora de salida, motivo, estado y acciones, diferenciando las canceladas o terminadas. |
| HU-36 | Administrador o Especialista solicita ver la información completa de una novedad | Veo todos sus datos y las citas del día. |
| HU-37 | Administrador solicita buscar novedades por especialista, fecha y estado | Veo solo las coincidentes o un mensaje si no hay. |
| HU-38 | Administrador solicita modificar los datos de una novedad | Se actualiza y veo «Novedad modificada exitosamente». |
| HU-39 | Administrador solicita eliminar una novedad registrada por error | Se elimina y la agenda vuelve al horario semanal. |
| HU-40 | Administrador solicita marcar una novedad como vigente, cancelada o terminada | Queda vigente. |
| HU-41 | Recepcionista o Especialista solicita registrar la hora de llegada y de salida de cada especialista | Queda la hora del servidor; si llega 15 minutos o más tarde que su horario, se marca como retraso. |

**4.5.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-HOR-01 | El sistema debe registrar franjas de horario por especialista con día de la semana, hora de inicio, hora de fin y consultorio. | Alta | HU-32 · Inferida (ficha) | Prueba funcional (API) |
| RF-HOR-02 | El sistema debe impedir franjas superpuestas del mismo especialista y día y validar que la hora de fin sea posterior a la de inicio. | Alta | HU-32 · Inferida (ficha) | Prueba funcional (API) |
| RF-HOR-03 | El sistema debe listar los horarios filtrando por especialista, día y estado. | Alta | HU-33 · Inferida (ficha) | Prueba funcional (API) |
| RF-HOR-04 | El sistema debe permitir editar e inactivar franjas sin citas futuras afectadas. | Alta | HU-33 · Inferida (ficha) | Prueba funcional (API) |
| RF-HOR-05 | El sistema debe registrar novedades con especialista, fecha, hora de entrada, hora de salida y motivo, con un id único. | Media | HU-34 · HU_08.1.4 | Prueba funcional (API) |
| RF-HOR-06 | El sistema debe exigir una jornada mínima de 3 horas y todos los campos diligenciados. | Media | HU-34 · HU_08.1.4 | Prueba funcional (API) |
| RF-HOR-07 | El sistema debe aplicar la novedad a la agenda de esa fecha y listar las citas que queden fuera. | Media | HU-34 · HU_08.1.4 | Prueba funcional (API) |
| RF-HOR-08 | El sistema debe listar las novedades con especialista, fecha, horas, motivo, estado y acciones, diferenciando y limitando las no vigentes. | Media | HU-35 · HU_08.1.1, HU_08.1.15 | Prueba funcional (API) |
| RF-HOR-09 | El sistema debe mostrar al Especialista solo sus propias novedades. | Media | HU-35 · HU_08.1.1, HU_08.1.15 | Prueba de interfaz + API |
| RF-HOR-10 | El sistema debe mostrar el detalle de una novedad con las citas del especialista en esa fecha. | Baja | HU-36 · HU_08.1.2, HU_08.1.14 | Prueba de interfaz + API |
| RF-HOR-11 | El sistema debe buscar novedades por especialista, fecha y estado e informar cuando no haya coincidencias. | Baja | HU-37 · HU_08.1.3 | Prueba funcional (API) |
| RF-HOR-12 | El sistema debe permitir editar especialista, fecha, horas y motivo de novedades pendientes o vigentes, con las validaciones del registro. | Media | HU-38 · HU_08.1.5 | Prueba funcional (API) |
| RF-HOR-13 | El sistema debe eliminar novedades pendientes con confirmación y mensaje de resultado. | Baja | HU-39 · HU_08.1.6 | Prueba funcional (API) |
| RF-HOR-14 | El sistema debe cambiar el estado de novedades pendientes con confirmación y limitar las acciones de las canceladas o terminadas. | Media | HU-40 · HU_08.1.7 | Prueba funcional (API) |
| RF-HOR-15 | El sistema debe registrar la llegada y la salida de los especialistas con la hora del servidor, marcando retrasos de 15 minutos o más respecto a su horario. | Media | HU-41 · Inferida (ficha) | Prueba funcional (API) |
| RF-HOR-16 | El sistema debe mostrar el resumen de asistencia por periodo y especialista. | Media | HU-41 · Inferida (ficha) | Prueba de interfaz + API |

### 4.6 Pacientes

**4.6.1 Descripción y prioridad**

Captura y mantiene la información personal de los pacientes y su contacto de emergencia. Unifica las historias de la matriz para Administrador, Recepcionista y Paciente sobre la misma acción. **Prioridad: Alta.**

Actores: Administrador, Recepcionista, Paciente. Historias: HU-42, HU-43, HU-44, HU-45, HU-46, HU-47, HU-48, HU-49. Depende de: 002-gestion-usuarios. Spec: `specs/006-pacientes/spec.md`.

**4.6.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-42 | Administrador o Recepcionista solicita registrar un nuevo paciente con sus datos personales y de contacto | El sistema crea el paciente activo y muestra «Paciente registrado». |
| HU-43 | Administrador o Recepcionista solicita ver la lista de pacientes | Veo nombre, apellido, documento, celular, estado y acciones, con los inactivos diferenciados y acciones limitadas. |
| HU-44 | Administrador o Recepcionista solicita buscar pacientes por nombre, documento, celular o estado | Solo se listan los pacientes coincidentes. |
| HU-45 | Administrador o Recepcionista solicita ver la información completa de un paciente | Veo sus datos personales, contacto de emergencia, alertas médicas (alergias), próximas citas y saldo pendiente. |
| HU-46 | Administrador o Recepcionista solicita editar la información de un paciente | Veo sus datos actuales; al cambiar el celular y guardar, se actualiza y veo el mensaje de éxito. |
| HU-47 | Administrador o Recepcionista solicita activar o desactivar un paciente | Queda inactivo y no se le pueden crear citas ni cobros. |
| HU-48 | Administrador solicita eliminar un paciente registrado por error | Se elimina. |
| HU-49 | Paciente solicita ver y actualizar mis datos | Veo mi información personal y de contacto. |

**4.6.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-PAC-01 | El sistema debe registrar pacientes con datos personales, de contacto, EPS, contacto de emergencia y autorización de datos sensibles, asignando un id único. | Alta | HU-42 · HU_07.1.4, HU_07.1.8 | Prueba funcional (API) |
| RF-PAC-02 | El sistema debe rechazar documentos o correos ya registrados y exigir acudiente para menores de edad. | Alta | HU-42 · HU_07.1.4, HU_07.1.8 | Prueba funcional (API) |
| RF-PAC-03 | El sistema debe mostrar un mensaje de éxito o de error al registrar. | Alta | HU-42 · HU_07.1.4, HU_07.1.8 | Prueba de interfaz + API |
| RF-PAC-04 | El sistema debe listar los pacientes con nombre, apellido, documento, celular, estado y acciones, diferenciando y limitando los inactivos. | Alta | HU-43 · HU_07.1.1, HU_07.1.9 | Prueba funcional (API) |
| RF-PAC-05 | El sistema debe buscar pacientes por nombre, apellido, documento (normalizado a dígitos), celular y estado, listando solo los coincidentes o un mensaje si no hay. | Alta | HU-44 · HU_07.1.3, HU_07.1.11 | Prueba funcional (API) |
| RF-PAC-06 | El sistema debe mostrar el detalle del paciente con datos personales, contacto de emergencia, alertas médicas, próximas citas y saldo pendiente. | Media | HU-45 · HU_07.1.2, HU_07.1.12 | Prueba de interfaz + API |
| RF-PAC-07 | El sistema debe ocultar a la Recepcionista la información clínica del paciente. | Media | HU-45 · HU_07.1.2, HU_07.1.12 | Prueba funcional (API) |
| RF-PAC-08 | El sistema debe permitir editar los datos del paciente con el formulario precargado y las validaciones del registro, mostrando el resultado. | Media | HU-46 · HU_07.1.5, HU_07.1.10 | Prueba funcional (API) |
| RF-PAC-09 | El sistema debe cambiar el estado del paciente con confirmación y limitar las acciones de los inactivos. | Media | HU-47 · HU_07.1.6, HU_07.1.13 | Prueba funcional (API) |
| RF-PAC-10 | El sistema debe impedir crear citas o cobros a pacientes inactivos. | Media | HU-47 · HU_07.1.6, HU_07.1.13 | Prueba funcional (API) |
| RF-PAC-11 | El sistema debe eliminar solo pacientes sin citas, cobros ni historia clínica, con confirmación. | Baja | HU-48 · HU_07.1.7 | Prueba funcional (API) |
| RF-PAC-12 | El sistema debe impedir eliminar pacientes con historia clínica u operaciones y ofrecer su desactivación. | Baja | HU-48 · HU_07.1.7 | Prueba funcional (API) |
| RF-PAC-13 | El sistema debe permitir al Paciente ver y editar sus datos de contacto, sin modificar su documento. | Media | HU-49 · HU_07.1.14, HU_07.1.15 | Prueba funcional (API) |

### 4.7 Tratamientos

**4.7.1 Descripción y prioridad**

Mantiene el catálogo de tratamientos que ofrece el consultorio con su precio, descripción y duración estimada, base de las citas, los planes de tratamiento y los cobros. **Prioridad: Alta.**

Actores: Administrador, Recepcionista. Historias: HU-50, HU-51, HU-52, HU-53, HU-54, HU-55. Depende de: 001-roles-permisos. Spec: `specs/007-tratamientos/spec.md`.

**4.7.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-50 | Administrador solicita registrar un nuevo tratamiento con nombre, precio y descripción | El tratamiento queda activo y veo «Tratamiento creado». |
| HU-51 | Administrador solicita editar la información de un tratamiento | Veo sus datos actuales y al guardar cambios válidos se actualiza con mensaje de éxito. |
| HU-52 | Administrador solicita activar o desactivar un tratamiento | Deja de ofrecerse en citas y cobros nuevos. |
| HU-53 | Administrador solicita eliminar un tratamiento que no se ofrece | Se elimina del catálogo. |
| HU-54 | Administrador o Recepcionista solicita ver todos los tratamientos con nombre, precio y descripción | Veo nombre, precio, descripción, duración y estado, diferenciando los inactivos. |
| HU-55 | Administrador o Recepcionista solicita buscar tratamientos por nombre y rango de precio | Veo los tratamientos coincidentes. |

**4.7.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-TRT-01 | El sistema debe registrar tratamientos con nombre (≤40, único), precio (mínimo $ 1.000), descripción (≤120) y duración en minutos. | Alta | HU-50 · HU_09.1.1 | Prueba funcional (API) |
| RF-TRT-02 | El sistema debe mostrar un mensaje de éxito o de error al crear el tratamiento. | Alta | HU-50 · HU_09.1.1 | Prueba de interfaz + API |
| RF-TRT-03 | El sistema debe permitir editar un tratamiento con el formulario precargado y las validaciones de la creación. | Media | HU-51 · HU_09.1.2 | Prueba funcional (API) |
| RF-TRT-04 | El sistema debe cambiar el estado de un tratamiento con confirmación y excluir los inactivos de citas y cobros nuevos. | Alta | HU-52 · HU_09.1.3 | Prueba funcional (API) |
| RF-TRT-05 | El sistema debe eliminar solo tratamientos sin uso, con confirmación, y ofrecer desactivar los usados. | Baja | HU-53 · HU_09.1.4 | Prueba funcional (API) |
| RF-TRT-06 | El sistema debe listar los tratamientos con nombre, precio, descripción, duración y estado, diferenciando los inactivos e informando si no hay registros. | Alta | HU-54 · HU_09.1.5, HU_09.1.7 | Prueba funcional (API) |
| RF-TRT-07 | El sistema debe buscar tratamientos por nombre y rango de precio listando los coincidentes. | Media | HU-55 · HU_09.1.6 | Prueba funcional (API) |

### 4.8 Citas

**4.8.1 Descripción y prioridad**

Gestiona el agendamiento de citas sin duplicaciones dentro del horario de cada especialista, sus tratamientos y estados, la agenda de los especialistas y la solicitud, reprogramación y cancelación por parte de los pacientes. **Prioridad: Alta.**

Actores: Administrador, Recepcionista, Especialista, Paciente. Historias: HU-56, HU-57, HU-58, HU-59, HU-60, HU-61, HU-62, HU-63, HU-64, HU-65, HU-66, HU-67, HU-68, HU-69, HU-70. Depende de: 005-horarios-novedades, 006-pacientes, 007-tratamientos. Spec: `specs/008-citas/spec.md`.

**4.8.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-56 | Administrador o Recepcionista solicita agendar una cita a un paciente con especialista, fecha, horas, tratamientos y descripción | El sistema crea la cita pendiente y muestra «Cita registrada». |
| HU-57 | Administrador o Recepcionista solicita ver todas las citas organizadas en la agenda | Veo por especialista cada cita con paciente, hora de inicio y fin, tratamientos y descripción, con color y etiqueta según estado (pendiente, realizada, cancelada). |
| HU-58 | Administrador o Recepcionista solicita ver la información completa de una cita | Veo paciente (con alertas médicas), especialista, fecha, horas, tratamientos con precio, descripción, estado y si ya fue cobrada. |
| HU-59 | Administrador o Recepcionista solicita buscar citas por fecha, estado, paciente o especialista | Solo veo sus citas pendientes. |
| HU-60 | Administrador o Recepcionista solicita modificar la fecha, las horas, los tratamientos o la descripción de una cita | El sistema la actualiza. |
| HU-61 | Administrador solicita eliminar una cita registrada por error | Se elimina y veo el mensaje de éxito. |
| HU-62 | Administrador, Recepcionista o Especialista solicita marcar una cita como realizada o cancelada | Queda realizada y disponible para cobrar. |
| HU-63 | Administrador o Recepcionista solicita agregar uno o más tratamientos a una cita | Quedan en la cita con su precio vigente. |
| HU-64 | Administrador o Recepcionista solicita quitar un tratamiento de una cita | Se retira de la lista y veo el mensaje de éxito. |
| HU-65 | Administrador o Recepcionista solicita ver los tratamientos agregados a una cita | Veo cada uno con su precio y el total, verificando que exista al menos uno. |
| HU-66 | Especialista solicita ver mis citas agendadas y su detalle | Veo solo mis citas del día o la semana con paciente, horas, tratamientos y estado. |
| HU-67 | Paciente solicita ver mis citas agendadas y su detalle | Veo solo mis citas con especialista, fecha, horas, tratamientos y estado. |
| HU-68 | Paciente solicita agendar una cita en línea eligiendo tratamiento, especialista y horario disponible | Veo solo los espacios libres dentro de su horario. |
| HU-69 | Paciente solicita reprogramar o cancelar mis citas | Se actualiza y recibo la confirmación. |
| HU-70 | Paciente solicita recibir un recordatorio de mi cita | Recibo un correo con fecha, hora, especialista, dirección y la opción de cancelar. |

**4.8.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-CIT-01 | El sistema debe registrar citas con paciente activo, especialista activo, fecha, hora de inicio, hora de fin, uno o más tratamientos y descripción. | Alta | HU-56 · HU_07.2.4 | Prueba funcional (API) |
| RF-CIT-02 | El sistema debe impedir citas que se crucen con otra del mismo especialista o del mismo paciente. | Alta | HU-56 · HU_07.2.4 | Prueba funcional (API) |
| RF-CIT-03 | El sistema debe validar que la cita quede dentro del horario vigente del especialista considerando sus novedades. | Alta | HU-56 · HU_07.2.4 | Prueba funcional (API) |
| RF-CIT-04 | El sistema debe proponer la hora de fin según la duración de los tratamientos seleccionados. | Alta | HU-56 · HU_07.2.4 | Prueba funcional (API) |
| RF-CIT-05 | El sistema debe mostrar las citas en una agenda diaria, semanal y de lista con paciente, especialista, fecha, horas, tratamientos y descripción. | Alta | HU-57 · HU_07.2.1 | Prueba de interfaz + API |
| RF-CIT-06 | El sistema debe diferenciar visualmente las citas por estado y limitar las acciones de las realizadas y canceladas. | Alta | HU-57 · HU_07.2.1 | Prueba funcional (API) |
| RF-CIT-07 | El sistema debe mostrar el detalle de la cita con paciente y alertas médicas, especialista, horario, tratamientos con precio, estado y estado de cobro. | Media | HU-58 · HU_07.2.2 | Prueba de interfaz + API |
| RF-CIT-08 | El sistema debe buscar citas por fecha, estado, paciente y especialista listando solo las coincidentes o un mensaje si no hay. | Media | HU-59 · HU_07.2.3 | Prueba funcional (API) |
| RF-CIT-09 | El sistema debe permitir editar fecha, horas, tratamientos y descripción de citas pendientes con el formulario precargado. | Alta | HU-60 · HU_07.2.5 | Prueba funcional (API) |
| RF-CIT-10 | El sistema debe impedir editar citas a menos de 2 días de su realización y mover citas a horarios ocupados o fuera del horario del especialista. | Alta | HU-60 · HU_07.2.5 | Prueba funcional (API) |
| RF-CIT-11 | El sistema debe eliminar solo citas canceladas sin cobro, con confirmación y mensaje de resultado. | Baja | HU-61 · HU_07.2.6 | Prueba funcional (API) |
| RF-CIT-12 | El sistema debe impedir eliminar citas pendientes, realizadas o cobradas. | Baja | HU-61 · HU_07.2.6 | Prueba funcional (API) |
| RF-CIT-13 | El sistema debe permitir cambiar el estado solo de citas pendientes, a realizada o cancelada (con motivo), previa confirmación. | Alta | HU-62 · HU_07.2.7 | Prueba funcional (API) |
| RF-CIT-14 | El sistema debe limitar las acciones de las citas realizadas o canceladas. | Alta | HU-62 · HU_07.2.7 | Prueba funcional (API) |
| RF-CIT-15 | El sistema debe permitir agregar a una cita varios tratamientos activos, sin repetir el mismo tratamiento, guardando su precio vigente. | Alta | HU-63 · HU_07.2.8 | Prueba funcional (API) |
| RF-CIT-16 | El sistema debe quitar tratamientos de una cita con confirmación, manteniendo al menos uno. | Media | HU-64 · HU_07.2.9 | Prueba funcional (API) |
| RF-CIT-17 | El sistema debe listar los tratamientos de una cita con su precio y el total. | Media | HU-65 · HU_07.2.10 | Prueba funcional (API) |
| RF-CIT-18 | El sistema debe mostrar al Especialista solo sus citas, por día o semana, con su detalle, las alertas médicas del paciente y acceso a la historia clínica. | Alta | HU-66 · HU_07.2.20, HU_07.2.21 | Prueba de interfaz + API |
| RF-CIT-19 | El sistema debe mostrar al Paciente únicamente sus citas con su detalle. | Alta | HU-67 · HU_07.2.22, HU_07.2.23 | Prueba de interfaz + API |
| RF-CIT-20 | El sistema debe mostrar al Paciente los espacios disponibles por tratamiento, especialista y fecha según horarios, novedades y citas existentes. | Alta | HU-68 · Inferida (ficha) | Prueba de interfaz + API |
| RF-CIT-21 | El sistema debe crear la cita solicitada por el Paciente con las mismas validaciones del registro y enviar la confirmación por correo. | Alta | HU-68 · Inferida (ficha) | Prueba funcional (entorno de pruebas de correo) |
| RF-CIT-22 | El sistema debe permitir al Paciente reprogramar o cancelar sus citas pendientes hasta 24 horas antes, con las validaciones de disponibilidad. | Alta | HU-69 · Inferida (ficha) | Prueba funcional (API) |
| RF-CIT-23 | El sistema debe notificar por correo la reprogramación o cancelación. | Alta | HU-69 · Inferida (ficha) | Prueba funcional (entorno de pruebas de correo) |
| RF-CIT-24 | El sistema debe enviar un recordatorio por correo 24 horas antes de cada cita pendiente. | Media | HU-70 · Inferida (ficha) | Prueba funcional (entorno de pruebas de correo) |
| RF-CIT-25 | El sistema debe marcar las citas cuyo recordatorio no se pudo enviar para seguimiento de recepción. | Media | HU-70 · Inferida (ficha) | Prueba funcional (entorno de pruebas de correo) |

### 4.9 Historia clínica

**4.9.1 Descripción y prioridad**

Mantiene el expediente clínico digital del paciente —anamnesis, evoluciones de cada atención, odontograma, radiografías, plan de tratamiento y consentimientos informados— con acceso restringido y trazabilidad de cada consulta. La matriz no traía historias para este proceso; todas se infieren de la ficha. **Prioridad: Alta.**

Actores: Especialista, Administrador, Paciente. Historias: HU-71, HU-72, HU-73, HU-74, HU-75, HU-76, HU-77. Depende de: 006-pacientes, 008-citas. Spec: `specs/009-historia-clinica/spec.md`.

**4.9.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-71 | Especialista solicita abrir la historia clínica de un paciente registrando antecedentes, alergias, medicamentos y hábitos | El sistema abre la historia con fecha y especialista. |
| HU-72 | Especialista solicita registrar en la historia lo realizado en cada cita (motivo, diagnóstico, procedimiento, observaciones) | Queda guardada con fecha y hora del servidor y mi nombre, y la cita pasa a realizada. |
| HU-73 | Especialista solicita marcar en el odontograma el estado de cada pieza y superficie y ver su evolución en el tiempo | Veo las piezas 11 a 48 con numeración FDI y su estado vigente, diferenciado por color y por símbolo o texto. |
| HU-74 | Especialista solicita adjuntar radiografías y fotos a la historia clínica | Queda listada con tipo, fecha y miniatura. |
| HU-75 | Especialista o Administrador solicita consultar la historia clínica completa de un paciente | Veo anamnesis, alertas, evoluciones en orden cronológico, odontograma, radiografías, plan de tratamiento y consentimientos. |
| HU-76 | Especialista solicita registrar el plan de tratamiento propuesto al paciente con sus tratamientos y costo | El plan queda propuesto con el total calculado. |
| HU-77 | Especialista solicita registrar la aceptación del consentimiento informado antes de un procedimiento | Registro quién aceptó, la fecha y hora y adjunto el documento firmado escaneado. |

**4.9.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-HCL-01 | El sistema debe abrir una única historia clínica por paciente con antecedentes médicos y odontológicos, alergias, medicamentos y hábitos. | Alta | HU-71 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-02 | El sistema debe mostrar las alergias y alertas médicas en la cabecera de la historia y de las citas del paciente. | Alta | HU-71 · Inferida (ficha) | Prueba de interfaz + API |
| RF-HCL-03 | El sistema debe permitir actualizar la anamnesis agregando la fecha y el especialista de cada actualización. | Alta | HU-71 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-04 | El sistema debe registrar evoluciones con motivo de consulta, diagnóstico, procedimiento y observaciones, asociadas a la cita, con fecha, hora y especialista. | Alta | HU-72 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-05 | El sistema debe impedir modificar o eliminar evoluciones y permitir agregar aclaraciones vinculadas. | Alta | HU-72 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-06 | El sistema debe marcar la cita como realizada al registrar su evolución. | Alta | HU-72 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-07 | El sistema debe mostrar el odontograma con numeración FDI (permanentes 11–48 y temporales 51–85) y el estado vigente de cada pieza y superficie, sin depender solo del color. | Alta | HU-73 · Inferida (ficha) | Prueba de interfaz + API |
| RF-HCL-08 | El sistema debe registrar hallazgos por pieza y superficie con fecha y especialista, conservando el historial de cada pieza. | Alta | HU-73 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-09 | El sistema debe validar que la pieza y la superficie existan en la numeración FDI. | Alta | HU-73 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-10 | El sistema debe adjuntar a la historia radiografías e imágenes JPG, PNG o PDF de hasta 10 MB con tipo, descripción y fecha. | Media | HU-74 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-11 | El sistema debe almacenar los archivos clínicos fuera de la carpeta pública y servirlos solo a usuarios autorizados. | Media | HU-74 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-12 | El sistema debe mostrar la historia clínica completa con anamnesis, alertas, evoluciones cronológicas, odontograma, radiografías, plan de tratamiento y consentimientos. | Alta | HU-75 · Inferida (ficha) | Prueba de interfaz + API |
| RF-HCL-13 | El sistema debe restringir el acceso a la historia al especialista tratante y al Administrador y registrar cada acceso en la bitácora. | Alta | HU-75 · Inferida (ficha) | Inspección + prueba funcional |
| RF-HCL-14 | El sistema debe generar el PDF de la historia clínica marcado como documento reservado. | Alta | HU-75 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-15 | El sistema debe registrar planes de tratamiento con tratamientos, pieza opcional y precio, calculando el total. | Alta | HU-76 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-16 | El sistema debe gestionar los estados del plan (propuesto, aceptado, en curso, terminado) y el avance de sus tratamientos. | Alta | HU-76 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-17 | El sistema debe registrar consentimientos informados por tratamiento con versión del texto, persona que acepta, fecha y hora y documento opcional. | Media | HU-77 · Inferida (ficha) | Prueba funcional (API) |
| RF-HCL-18 | El sistema debe impedir registrar la evolución de tratamientos que requieren consentimiento sin uno aceptado. | Media | HU-77 · Inferida (ficha) | Prueba funcional (API) |

### 4.10 Cobros y planes de pago

**4.10.1 Descripción y prioridad**

Registra el cobro de los tratamientos realizados (con o sin cita), las formas de pago, los comprobantes en PDF, los planes de pago por cuotas con sus abonos y el seguimiento de los pagos pendientes. Varias historias de la matriz llegaron incompletas («con los campos…»); se completaron. **Prioridad: Alta.**

Actores: Administrador, Recepcionista, Paciente. Historias: HU-78, HU-79, HU-80, HU-81, HU-82, HU-83, HU-84, HU-85, HU-86, HU-87, HU-88. Depende de: 007-tratamientos, 008-citas. Spec: `specs/010-cobros-pagos/spec.md`.

**4.10.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-78 | Administrador o Recepcionista solicita registrar el cobro de los tratamientos de un paciente con su forma de pago | El sistema crea el cobro pagado con número consecutivo y muestra «Cobro registrado». |
| HU-79 | Administrador o Recepcionista solicita listar las citas realizadas del paciente, agregar una al cobro o quitarla | Veo sus citas realizadas sin cobrar; las canceladas no se pueden seleccionar. |
| HU-80 | Administrador o Recepcionista solicita buscar, listar, agregar y quitar tratamientos en el cobro | Veo los tratamientos activos coincidentes con nombre y precio, o un mensaje si no hay. |
| HU-81 | Administrador o Recepcionista solicita ver los cobros registrados y el detalle de cada uno | Veo número, fecha, paciente, total, forma de pago, saldo y estado, con los anulados diferenciados. |
| HU-82 | Administrador o Recepcionista solicita buscar cobros por número, paciente, fecha, estado o forma de pago | Solo veo los cobros coincidentes con su total. |
| HU-83 | Administrador solicita anular un cobro con motivo | Queda anulado con aspecto visual distinto, la cita vuelve a estar disponible para cobrar y veo el mensaje de resultado. |
| HU-84 | Administrador, Recepcionista o Paciente solicita generar el PDF del comprobante de un cobro con vista previa | Veo una vista previa con datos del consultorio, número, fecha, paciente, tratamientos, pagos y saldo, y puedo descargarlo o cancelar. |
| HU-85 | Paciente solicita ver mis cobros, pagos y saldos | Veo en una tabla solo mis cobros con fecha, tratamientos, total, pagado, saldo y próximas cuotas. |
| HU-86 | Administrador o Recepcionista solicita crear un plan de pago con cuota inicial, número de cuotas y periodicidad para un cobro | El sistema crea el plan vigente con 4 cuotas de $ 500.000 y sus fechas de vencimiento. |
| HU-87 | Administrador o Recepcionista solicita registrar abonos de un paciente a su plan de pago | La cuota 1 queda pagada, el saldo baja a $ 1.500.000 y se genera el comprobante del abono. |
| HU-88 | Administrador o Recepcionista solicita ver las cuotas que vencen hoy y las vencidas | Veo las que vencen hoy y las vencidas con paciente, celular, cuota, valor, días de mora y saldo total. |

**4.10.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-PAG-01 | El sistema debe registrar cobros con paciente activo, tratamientos con cantidad y precio, descuento opcional, forma de pago (contado o plan de pago) y número consecutivo. | Alta | HU-78 · HU_12.1.4 | Prueba funcional (API) |
| RF-PAG-02 | El sistema debe calcular subtotal y total en el servidor y validar que el descuento no supere el subtotal. | Alta | HU-78 · HU_12.1.4 | Prueba funcional (API) |
| RF-PAG-03 | El sistema debe registrar uno o más pagos para cobros de contado hasta completar el total. | Alta | HU-78 · HU_12.1.4 | Prueba funcional (API) |
| RF-PAG-04 | El sistema debe listar en el cobro las citas realizadas no cobradas del paciente, excluyendo las canceladas. | Alta | HU-79 · HU_12.1.7, HU_12.1.8, HU_12.1.9 | Prueba funcional (API) |
| RF-PAG-05 | El sistema debe permitir agregar una sola cita por cobro, cargando sus tratamientos, y quitarla con confirmación. | Alta | HU-79 · HU_12.1.7, HU_12.1.8, HU_12.1.9 | Prueba funcional (API) |
| RF-PAG-06 | El sistema debe impedir agregar citas ya cobradas. | Alta | HU-79 · HU_12.1.7, HU_12.1.8, HU_12.1.9 | Prueba funcional (API) |
| RF-PAG-07 | El sistema debe buscar y listar los tratamientos activos con nombre y precio dentro del formulario de cobro. | Alta | HU-80 · HU_12.1.10, HU_12.1.11, HU_12.1.12, HU_12.1.13 | Prueba funcional (API) |
| RF-PAG-08 | El sistema debe agregar uno o más tratamientos al cobro y quitarlos con confirmación, recalculando el total. | Alta | HU-80 · HU_12.1.10, HU_12.1.11, HU_12.1.12, HU_12.1.13 | Prueba funcional (API) |
| RF-PAG-09 | El sistema debe listar los cobros con número, fecha, paciente, total, forma de pago, saldo y estado, diferenciando los anulados. | Alta | HU-81 · HU_12.1.1, HU_12.1.3 | Prueba funcional (API) |
| RF-PAG-10 | El sistema debe mostrar el detalle del cobro con tratamientos, pagos y plan de pago. | Alta | HU-81 · HU_12.1.1, HU_12.1.3 | Prueba de interfaz + API |
| RF-PAG-11 | El sistema debe buscar cobros por número, paciente, rango de fechas, estado y forma de pago, mostrando solo los coincidentes. | Media | HU-82 · HU_12.1.2 | Prueba funcional (API) |
| RF-PAG-12 | El sistema debe anular cobros con confirmación y motivo, diferenciándolos visualmente y excluyéndolos de los totales. | Media | HU-83 · HU_12.1.5, HU_12.1.14 | Prueba funcional (API) |
| RF-PAG-13 | El sistema debe liberar la cita asociada y exigir el registro de la devolución cuando el cobro anulado tenga abonos. | Media | HU-83 · HU_12.1.5, HU_12.1.14 | Prueba funcional (API) |
| RF-PAG-14 | El sistema debe generar el comprobante del cobro en PDF con vista previa y opción de cancelar. | Media | HU-84 · HU_12.1.6, HU_12.1.30 | Prueba funcional (API) |
| RF-PAG-15 | El sistema debe permitir al Paciente generar solo los comprobantes de sus cobros. | Media | HU-84 · HU_12.1.6, HU_12.1.30 | Prueba funcional (API) |
| RF-PAG-16 | El sistema debe mostrar al Paciente solo sus cobros con total, pagado, saldo y próximas cuotas, sin acciones de anulación ni eliminación. | Media | HU-85 · HU_12.1.28, HU_12.1.29 | Prueba de interfaz + API |
| RF-PAG-17 | El sistema debe crear planes de pago para cobros a plazo con cuota inicial, número de cuotas (1 al máximo configurado) y periodicidad, generando el cronograma de cuotas. | Alta | HU-86 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-18 | El sistema debe registrar la cuota inicial como primer pago y calcular el saldo. | Alta | HU-86 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-19 | El sistema debe distribuir el saldo en cuotas iguales ajustando la diferencia de redondeo en la última. | Alta | HU-86 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-20 | El sistema debe registrar abonos con método, valor y referencia, aplicándolos a las cuotas pendientes más antiguas. | Alta | HU-87 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-21 | El sistema debe actualizar saldo, estado de cuotas y estado del plan, marcando pagados el plan y el cobro cuando el saldo sea cero. | Alta | HU-87 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-22 | El sistema debe impedir abonos mayores que el saldo y generar el comprobante de cada abono. | Alta | HU-87 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-23 | El sistema debe listar las cuotas que vencen hoy y las vencidas con paciente, contacto, valor, días de mora y saldo. | Media | HU-88 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-24 | El sistema debe marcar diariamente las cuotas vencidas y los planes en mora. | Media | HU-88 · Inferida (ficha) | Prueba funcional (API) |
| RF-PAG-25 | El sistema debe enviar recordatorios de pago por correo desde la lista. | Media | HU-88 · Inferida (ficha) | Prueba funcional (entorno de pruebas de correo) |

### 4.11 Insumos

**4.11.1 Descripción y prioridad**

Control básico de existencias de los insumos odontológicos más utilizados, necesario para el indicador de insumos de la matriz (HU_03.1.4). La ficha no lo incluye en el alcance; su inclusión queda sujeta a TBD-05. **Prioridad: Baja.**

Actores: Administrador, Especialista. Historias: HU-89, HU-90. Depende de: 007-tratamientos. Spec: `specs/011-insumos/spec.md`.

**4.11.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-89 | Administrador solicita registrar los insumos con su unidad y existencia mínima y consultar sus existencias | Queda activo con existencia 0. |
| HU-90 | Administrador o Especialista solicita registrar las entradas de insumos y los consumos en las citas | La existencia aumenta en 50. |

**4.11.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-INS-01 | El sistema debe registrar, editar y desactivar insumos con nombre único, unidad y existencia mínima. | Baja | HU-89 · Inferida (ficha) | Prueba funcional (API) |
| RF-INS-02 | El sistema debe listar los insumos con existencia actual y resaltar los que estén por debajo del mínimo. | Baja | HU-89 · Inferida (ficha) | Prueba de interfaz + API |
| RF-INS-03 | El sistema debe registrar entradas, consumos (asociados opcionalmente a una cita) y ajustes de insumos, actualizando la existencia. | Baja | HU-90 · Inferida (ficha) | Prueba funcional (API) |
| RF-INS-04 | El sistema debe impedir que la existencia quede negativa. | Baja | HU-90 · Inferida (ficha) | Prueba funcional (API) |

### 4.12 Tablero de indicadores

**4.12.1 Descripción y prioridad**

Muestra los indicadores de negocio del consultorio: tratamientos por especialista, tratamientos más vendidos, ingresos del día, tratamientos activos, insumos críticos y un tablero mensual con gráficos. Las historias de la matriz para Administrador y «usuario» se unifican; el acceso se controla por permiso. **Prioridad: Media.**

Actores: Administrador, Recepcionista. Historias: HU-91, HU-92, HU-93, HU-94, HU-95, HU-96. Depende de: 008-citas, 010-cobros-pagos. Spec: `specs/012-tablero-indicadores/spec.md`.

**4.12.2 Secuencias de estímulo/respuesta**

| HU | Estímulo del actor | Respuesta del sistema |
|---|---|---|
| HU-91 | Administrador o Recepcionista solicita ver cuántos tratamientos realizó hoy cada especialista | Veo por especialista el número de tratamientos realizados y destacado el que más tiene. |
| HU-92 | Administrador o Recepcionista solicita ver los tratamientos más vendidos del mes | Veo el top 5 de tratamientos por cantidad vendida con su ingreso. |
| HU-93 | Administrador o Recepcionista solicita ver el total cobrado en el día | Veo el total recaudado por método de pago. |
| HU-94 | Administrador o Recepcionista solicita ver los tratamientos activos registrados | Veo el número de tratamientos activos y un acceso a su lista, sin incluir los inactivos. |
| HU-95 | Administrador solicita ver los insumos más utilizados en la semana y los que tienen baja existencia | Veo los insumos más consumidos y los que tienen menos de 5 unidades, con un mensaje de alerta. |
| HU-96 | Administrador solicita ver los indicadores del mes en gráficos de barras y circulares | Veo en gráficos los tratamientos más vendidos, las ganancias, los pagos totales, los pagos por especialista y los insumos. |

**4.12.3 Requerimientos funcionales**

| ID | Requerimiento | Prioridad | Fuente | Verificación |
|---|---|---|---|---|
| RF-DES-01 | El sistema debe mostrar el número de tratamientos realizados en el día por especialista, destacando el de mayor cantidad. | Media | HU-91 · HU_03.1.0, HU_03.2.0 | Prueba de interfaz + API |
| RF-DES-02 | El sistema debe mostrar los 5 tratamientos más vendidos del mes por cantidad, con su ingreso. | Media | HU-92 · HU_03.1.1, HU_03.2.1 | Prueba de interfaz + API |
| RF-DES-03 | El sistema debe mostrar el total recaudado del día por método de pago, actualizado después de cada cobro, abono o anulación. | Media | HU-93 · HU_03.1.2, HU_03.2.2 | Prueba de interfaz + API |
| RF-DES-04 | El sistema debe mostrar en el tablero los tratamientos activos, excluyendo los inactivos. | Baja | HU-94 · HU_03.1.3, HU_03.2.3 | Prueba de interfaz + API |
| RF-DES-05 | El sistema debe mostrar los insumos más consumidos de la semana y alertar los que tengan menos de 5 unidades o su mínimo configurado. | Baja | HU-95 · HU_03.1.4 | Prueba de interfaz + API |
| RF-DES-06 | El sistema debe mostrar el tablero del mes seleccionado con tratamientos más vendidos, ganancias, pagos totales, pagos por especialista e insumos en gráficos de barras y circulares. | Media | HU-96 · HU_03.2.4 | Prueba de interfaz + API |
| RF-DES-07 | El sistema debe informar cuando el mes no tenga datos. | Media | HU-96 · HU_03.2.4 | Prueba funcional (API) |

## 5. Otros requerimientos no funcionales

### 5.1 Requerimientos de rendimiento

| ID | Requerimiento | Prioridad | Verificación |
|---|---|---|---|
| RNF-REN-01 | La agenda del día con todos los especialistas debe cargar en 2 s o menos (p95) con 20 usuarios concurrentes y 50 000 citas almacenadas (valor de referencia, TBD-06). | Alta | Prueba de carga |
| RNF-REN-02 | Los listados paginados y búsquedas deben responder en 1 s o menos (p95) con 20 000 pacientes. | Media | Prueba de carga |
| RNF-REN-03 | La carga de una radiografía de hasta 10 MB debe completarse en 10 s o menos en una conexión de 10 Mbps. | Media | Prueba funcional |

### 5.2 Requerimientos de seguridad física / safety

| ID | Requerimiento | Prioridad | Verificación |
|---|---|---|---|
| RNF-SAF-01 | El sistema debe mostrar en la cabecera de la historia clínica y al agendar las alergias y alertas médicas registradas del paciente, porque un procedimiento con un anestésico o material al que el paciente es alérgico puede causarle daño. | Alta | Prueba de interfaz |
| RNF-SAF-02 | Las anotaciones de historia clínica no deben poder modificarse ni eliminarse después de guardadas; solo se agregan notas aclaratorias. | Alta | Prueba funcional |

### 5.3 Requerimientos de seguridad informática y privacidad

| ID | Requerimiento | Prioridad | Verificación |
|---|---|---|---|
| RNF-SEG-01 | Toda comunicación en producción debe usar HTTPS con TLS 1.2 o superior. | Alta | Inspección |
| RNF-SEG-02 | Las contraseñas deben almacenarse con bcrypt (costo 10 o mayor) y nunca devolverse ni registrarse. | Alta | Inspección + prueba |
| RNF-SEG-03 | Todo endpoint, salvo inicio de sesión, registro y recuperación de contraseña, debe exigir un token JWT válido; el token expira a las 8 horas. | Alta | Prueba funcional |
| RNF-SEG-04 | Cada operación debe verificar en el servidor el permiso del rol y responder 403 cuando no lo tenga. | Alta | Prueba funcional |
| RNF-SEG-05 | Tras 5 intentos fallidos de inicio de sesión en 15 minutos para un mismo correo, el sistema debe bloquear nuevos intentos durante 15 minutos. | Alta | Prueba funcional |
| RNF-SEG-06 | Toda entrada debe validarse en el servidor y toda consulta SQL debe ser parametrizada. | Alta | Inspección de código |
| RNF-SEG-07 | El sistema debe registrar en bitácora inalterable cada consulta, creación o anotación de historia clínica (usuario, fecha, paciente, acción) y los cambios de estado, eliminaciones y anulaciones de citas, pacientes y cobros. | Alta | Inspección + prueba |
| RNF-PRI-01 | El registro de pacientes debe solicitar la autorización expresa para el tratamiento de datos sensibles de salud (Ley 1581 de 2012). | Alta | Prueba de interfaz |
| RNF-PRI-02 | Solo el especialista tratante, el Administrador y el propio paciente (en lo que le corresponda) pueden acceder a la historia clínica; la Recepcionista no ve diagnósticos, evoluciones ni radiografías. | Alta | Prueba funcional |
| RNF-PRI-03 | Un Paciente solo ve sus datos, citas y pagos; un Especialista solo su agenda, sus novedades y las historias de sus pacientes. | Alta | Prueba funcional |
| RNF-PRI-04 | Los archivos clínicos (radiografías, consentimientos) deben almacenarse fuera de la carpeta pública y servirse solo a usuarios autorizados. | Media | Inspección + prueba |

### 5.4 Atributos de calidad de software

| ID | Requerimiento | Prioridad | Verificación |
|---|---|---|---|
| RNF-USA-01 | La interfaz debe ser usable entre 360 px y 1920 px de ancho sin desplazamiento horizontal. | Alta | Prueba de interfaz |
| RNF-USA-02 | Los registros inactivos deben distinguirse visualmente (color y etiqueta de texto) y sus acciones no permitidas deben aparecer deshabilitadas. | Alta | Prueba de interfaz |
| RNF-USA-03 | Los mensajes de error deben aparecer junto al campo afectado e indicar la causa y la acción correctiva; toda acción de guardado muestra un mensaje de éxito o de error. | Media | Prueba de interfaz |
| RNF-USA-04 | La interfaz debe cumplir criterios básicos de WCAG 2.1 AA: etiquetas asociadas, navegación con teclado, foco visible y contraste mínimo de 4.5:1; el odontograma no debe depender solo del color. | Media | Inspección |
| RNF-CAL-01 | El sistema debe estar disponible el 99 % del tiempo mensual en el horario de atención (valor de referencia, TBD-06). | Media | Monitoreo |
| RNF-CAL-02 | Debe existir una copia de seguridad diaria de la base de datos y de los archivos clínicos con retención de 30 días y una copia mensual conservada 15 años. | Alta | Inspección |
| RNF-CAL-03 | Cada endpoint debe tener en la colección de pruebas al menos un caso de éxito y uno de error. | Alta | Inspección |

### 5.5 Reglas de negocio

| ID | Regla | Característica | RF que la hacen cumplir |
|---|---|---|---|
| RN-01 | El sistema arranca con los roles base Administrador, Recepcionista, Especialista y Paciente; los roles base no se eliminan. | ROL | RF-ROL-01, RF-ROL-02, RF-ROL-12, RF-ROL-13 |
| RN-02 | Todo rol tiene al menos un permiso; el nombre del rol es único. | ROL | RF-ROL-01, RF-ROL-02, RF-ROL-14, RF-ROL-15, RF-ROL-16, RF-ROL-17 |
| RN-03 | Al inactivar un rol se inactivan sus usuarios (previa confirmación); no se elimina un rol con usuarios activos ni un rol base. | ROL | RF-ROL-09, RF-ROL-10, RF-ROL-11, RF-ROL-12, RF-ROL-13 |
| RN-04 | Correo, número de documento y celular son únicos; todo usuario tiene un rol. | USR | RF-USR-01, RF-USR-02, RF-USR-06, RF-USR-07 |
| RN-05 | Solo se elimina un usuario inactivo sin acciones pendientes (citas o cobros pendientes); un usuario inactivo no puede editarse ni iniciar sesión. | USR | RF-USR-06, RF-USR-07, RF-USR-08, RF-USR-09, RF-USR-10 |
| RN-06 | La contraseña tiene mínimo 8 caracteres con al menos una mayúscula; el enlace de recuperación vale 1 hora y un solo uso. | ACC | RF-ACC-04, RF-ACC-05, RF-ACC-06, RF-ACC-08, RF-ACC-09, RF-ACC-10 |
| RN-07 | Documento y correo únicos; un especialista inactivo no recibe citas; solo se elimina un especialista inactivo sin citas pendientes. | ESP | RF-ESP-01, RF-ESP-02, RF-ESP-07, RF-ESP-08, RF-ESP-09 |
| RN-08 | Las franjas de horario de un mismo especialista y día no se superponen; una franja con citas futuras no se reduce sin reasignar esas citas. | HOR | RF-HOR-01, RF-HOR-02, RF-HOR-03, RF-HOR-04 |
| RN-09 | La jornada de una novedad (entre hora de entrada y de salida) debe ser de al menos 3 horas; solo se cambia el estado de novedades pendientes. | HOR | RF-HOR-05, RF-HOR-06, RF-HOR-07, RF-HOR-14 |
| RN-10 | Documento y correo del paciente son únicos; un paciente inactivo no puede recibir citas ni cobros. | PAC | RF-PAC-01, RF-PAC-02, RF-PAC-03, RF-PAC-09, RF-PAC-10 |
| RN-11 | Un paciente con citas o historia clínica no se elimina (conservación de 15 años): solo se inactiva. | PAC | RF-PAC-11, RF-PAC-12 |
| RN-12 | El precio mínimo de un tratamiento es $ 1.000 y su nombre es único; solo los tratamientos activos se agendan o cobran. | TRT | RF-TRT-01, RF-TRT-02, RF-TRT-04 |
| RN-13 | Un tratamiento usado en citas o cobros no se elimina: se inactiva. | TRT | RF-TRT-05 |
| RN-14 | Una cita debe tener al menos un tratamiento activo, sin repetir el mismo tratamiento, y caer dentro del horario vigente del especialista sin cruzarse con otra cita suya. | CIT | RF-CIT-01, RF-CIT-02, RF-CIT-03, RF-CIT-04, RF-CIT-15, RF-CIT-17 |
| RN-15 | Una cita no se edita si faltan menos de 2 días para su realización, ni si está realizada o cancelada; solo las pendientes cambian de estado. | CIT | RF-CIT-09, RF-CIT-10, RF-CIT-13, RF-CIT-14 |
| RN-16 | El paciente puede reprogramar o cancelar su cita hasta 24 horas antes (TBD-07). | CIT | RF-CIT-22, RF-CIT-23 |
| RN-17 | Solo el especialista tratante y el Administrador acceden a la historia clínica completa; cada acceso queda en la bitácora. | HCL | RF-HCL-12, RF-HCL-13, RF-HCL-14 |
| RN-18 | Las evoluciones y registros del odontograma no se editan ni eliminan; las correcciones se agregan como aclaraciones o nuevos registros que reemplazan el vigente. | HCL | RF-HCL-04, RF-HCL-05, RF-HCL-06, RF-HCL-07, RF-HCL-08, RF-HCL-09 |
| RN-19 | No se realiza un procedimiento que requiera consentimiento sin un consentimiento aceptado registrado. | HCL | RF-HCL-17, RF-HCL-18 |
| RN-20 | Un cobro tiene al menos un tratamiento; una cita se cobra una sola vez y solo si no está cancelada. | PAG | RF-PAG-01, RF-PAG-02, RF-PAG-03, RF-PAG-04, RF-PAG-05, RF-PAG-06, RF-PAG-07, RF-PAG-08 |
| RN-21 | Un abono no puede superar el saldo; los abonos se aplican a la cuota más antigua pendiente; el plan queda pagado cuando el saldo llega a cero. | PAG | RF-PAG-20, RF-PAG-21, RF-PAG-22 |
| RN-22 | Un cobro anulado no suma en ingresos ni en el tablero y no se elimina; un cobro con abonos de plan de pago solo se anula registrando la devolución. | PAG | RF-PAG-12, RF-PAG-13 |
| RN-23 | La existencia de un insumo nunca queda negativa; un consumo mayor que la existencia se rechaza. | INS | RF-INS-03, RF-INS-04 |
| RN-24 | Los indicadores excluyen cobros anulados y citas canceladas y se recalculan después de cada cobro o anulación. | DES | RF-DES-03 |

## 6. Otros requerimientos

### 6.1 Modelo lógico de datos

Entidades y atributos que se desprenden de las historias. Es un modelo **lógico** de referencia para `/speckit.plan` (data-model.md): nombres en snake_case, claves `id_<entidad>` y columnas de auditoría `created_at` / `updated_at` en todas las tablas. El equipo puede ajustarlo en su script SQL siempre que respete las reglas de negocio.

**4.1 Roles y permisos**

*Rol* — Perfil de acceso.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_rol | INT | PK |
| nombre | VARCHAR(40) | obligatorio, único |
| descripcion | VARCHAR(120) |  |
| es_base | BOOLEAN |  |
| estado | ENUM('activo','inactivo') |  |
| updated_at | DATETIME | para control de concurrencia |

*Permiso* — Permiso del catálogo.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_permiso | INT | PK |
| modulo | VARCHAR(40) |  |
| accion | ENUM('ver','crear','editar','cambiar_estado','eliminar','anular') |  |
| nombre | VARCHAR(80) | único |

*RolPermiso* — Permisos del rol (tabla intermedia).

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_rol | INT | FK |
| id_permiso | INT | FK |
| PK compuesta |  |  |

**4.2 Gestión de usuarios**

*Usuario* — Cuenta de acceso.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_usuario | INT | PK |
| nombre | VARCHAR(20) | obligatorio |
| apellido | VARCHAR(40) | obligatorio |
| correo | VARCHAR(40) | único |
| tipo_documento | ENUM('CC','CE','TI','PAS') |  |
| numero_documento | VARCHAR(13) | único |
| celular | VARCHAR(12) | único |
| direccion | VARCHAR(50) |  |
| ciudad | VARCHAR(40) |  |
| id_rol | INT | FK, obligatorio |
| contrasena_hash | VARCHAR(255) |  |
| estado | ENUM('activo','inactivo') |  |
| updated_at | DATETIME |  |

**4.3 Gestión de acceso**

*TokenRecuperacion* — Enlace de recuperación.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_token | INT | PK |
| id_usuario | INT | FK |
| token_hash | VARCHAR(255) |  |
| expira_en | DATETIME | creación + 1 hora |
| usado | BOOLEAN |  |

**4.4 Especialistas**

*Especialista* — Profesional del consultorio.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_especialista | INT | PK |
| id_usuario | INT | FK, único |
| nombre | VARCHAR(50) |  |
| apellido | VARCHAR(50) |  |
| fecha_nacimiento | DATE | ≥ 18 años |
| fecha_contrato | DATE |  |
| tipo_documento | VARCHAR(2) |  |
| numero_documento | VARCHAR(14) | único |
| celular | VARCHAR(14) |  |
| correo | VARCHAR(40) | único |
| tipo | ENUM('odontologo','especialista','higienista','auxiliar') |  |
| especialidad | VARCHAR(60) | p. ej. ortodoncia |
| registro_profesional | VARCHAR(20) | obligatorio para odontólogos |
| color_agenda | CHAR(7) | hex |
| estado | ENUM('activo','inactivo') |  |

**4.5 Horarios, novedades y asistencia**

*Horario* — Franja semanal de atención.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_horario | INT | PK |
| id_especialista | INT | FK |
| dia_semana | TINYINT | 1 (lunes) a 7 |
| hora_inicio | TIME |  |
| hora_fin | TIME | > hora_inicio |
| consultorio | VARCHAR(20) | opcional |
| estado | ENUM('activo','inactivo') |  |
| UNIQUE sin superposición por especialista y día |  |  |

*Novedad* — Cambio puntual de horario.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_novedad | INT | PK |
| id_especialista | INT | FK |
| fecha | DATE |  |
| hora_entrada | TIME |  |
| hora_salida | TIME | ≥ entrada + 3 horas |
| motivo | TEXT | obligatorio |
| estado | ENUM('pendiente','vigente','cancelada','terminada') |  |

*Asistencia* — Registro de llegada y salida.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_asistencia | INT | PK |
| id_especialista | INT | FK |
| fecha | DATE |  |
| hora_llegada | TIME |  |
| hora_salida | TIME |  |
| observacion | VARCHAR(200) |  |
| id_registrado_por | INT | FK |

**4.6 Pacientes**

*Paciente* — Persona atendida.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_paciente | INT | PK |
| id_usuario | INT | FK, opcional |
| nombre | VARCHAR(30) |  |
| apellido | VARCHAR(30) |  |
| tipo_documento | ENUM('CC','TI','RC','CE','PAS') |  |
| numero_documento | VARCHAR(13) | único |
| fecha_nacimiento | DATE |  |
| sexo | ENUM('F','M','otro') |  |
| correo | VARCHAR(40) | único si existe |
| direccion | VARCHAR(50) |  |
| ciudad | VARCHAR(30) |  |
| celular | VARCHAR(13) |  |
| eps | VARCHAR(60) |  |
| contacto_emergencia | VARCHAR(80) |  |
| telefono_emergencia | VARCHAR(13) |  |
| acudiente | VARCHAR(80) | obligatorio si es menor de edad |
| autoriza_datos_sensibles | BOOLEAN | obligatorio |
| estado | ENUM('activo','inactivo') |  |

**4.7 Tratamientos**

*Tratamiento* — Servicio odontológico.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_tratamiento | INT | PK |
| nombre | VARCHAR(40) | obligatorio, único |
| descripcion | VARCHAR(120) |  |
| precio | DECIMAL(12,2) | ≥ 1000 |
| duracion_min | SMALLINT | 15–240, por defecto 30 |
| estado | ENUM('activo','inactivo') |  |

**4.8 Citas**

*Cita* — Atención programada.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cita | INT | PK |
| id_paciente | INT | FK |
| id_especialista | INT | FK |
| fecha | DATE |  |
| hora_inicio | TIME |  |
| hora_fin | TIME | > hora_inicio |
| descripcion | VARCHAR(120) |  |
| estado | ENUM('pendiente','realizada','cancelada') |  |
| motivo_cancelacion | VARCHAR(200) |  |
| origen | ENUM('recepcion','paciente') |  |
| recordatorio_enviado | BOOLEAN |  |
| updated_at | DATETIME |  |

*CitaTratamiento* — Tratamientos de la cita.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cita | INT | FK |
| id_tratamiento | INT | FK |
| precio | DECIMAL(12,2) | precio vigente al agregarlo |
| PK compuesta |  |  |

**4.9 Historia clínica**

*HistoriaClinica* — Expediente del paciente.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_historia | INT | PK |
| id_paciente | INT | FK, único |
| fecha_apertura | DATE |  |
| antecedentes_medicos | TEXT |  |
| antecedentes_odontologicos | TEXT |  |
| alergias | VARCHAR(300) |  |
| medicamentos | VARCHAR(300) |  |
| habitos | VARCHAR(300) |  |
| id_especialista_apertura | INT | FK |

*Evolucion* — Anotación de una atención.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_evolucion | INT | PK |
| id_historia | INT | FK |
| id_cita | INT | FK, opcional |
| id_especialista | INT | FK |
| fecha_hora | DATETIME | del servidor |
| motivo_consulta | VARCHAR(300) |  |
| diagnostico | TEXT |  |
| procedimiento | TEXT |  |
| observaciones | TEXT |  |
| es_aclaracion_de | INT | FK → Evolucion, opcional |

*OdontogramaRegistro* — Estado de una pieza o superficie.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_registro | INT | PK |
| id_historia | INT | FK |
| pieza | TINYINT | numeración FDI 11–48 o 51–85 |
| superficie | ENUM('vestibular','lingual','mesial','distal','oclusal','completa') |  |
| hallazgo | ENUM('sano','caries','obturado','ausente','extraccion_indicada','endodoncia','corona','sellante','fractura') |  |
| fecha | DATETIME |  |
| id_especialista | INT | FK |
| vigente | BOOLEAN |  |

*ArchivoClinico* — Radiografía o imagen.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_archivo | INT | PK |
| id_historia | INT | FK |
| tipo | ENUM('periapical','panoramica','bite_wing','foto','otro') |  |
| descripcion | VARCHAR(200) |  |
| ruta_privada | VARCHAR(255) |  |
| fecha | DATE |  |
| id_subido_por | INT | FK |

*PlanTratamiento* — Tratamientos propuestos.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_plan | INT | PK |
| id_historia | INT | FK |
| fecha | DATE |  |
| estado | ENUM('propuesto','aceptado','en_curso','terminado') |  |
| total | DECIMAL(12,2) |  |

*PlanTratamientoDetalle* — Ítem del plan.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_detalle | INT | PK |
| id_plan | INT | FK |
| id_tratamiento | INT | FK |
| pieza | TINYINT | opcional |
| precio | DECIMAL(12,2) |  |
| realizado | BOOLEAN |  |

*Consentimiento* — Consentimiento informado.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_consentimiento | INT | PK |
| id_historia | INT | FK |
| id_tratamiento | INT | FK |
| texto_version | VARCHAR(20) |  |
| aceptado_por | VARCHAR(100) | paciente o acudiente |
| fecha_hora | DATETIME |  |
| archivo_url | VARCHAR(255) | opcional |

**4.10 Cobros y planes de pago**

*Cobro* — Venta de tratamientos.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cobro | INT | PK |
| numero | VARCHAR(15) | consecutivo único |
| id_paciente | INT | FK |
| id_cita | INT | FK, opcional, único entre cobros no anulados |
| fecha | DATETIME |  |
| subtotal | DECIMAL(12,2) |  |
| descuento | DECIMAL(12,2) | ≥ 0 |
| total | DECIMAL(12,2) |  |
| forma_pago | ENUM('contado','plan_pago') |  |
| estado | ENUM('pagado','pendiente','anulado') |  |
| motivo_anulacion | VARCHAR(200) |  |
| id_registrado_por | INT | FK |

*CobroDetalle* — Tratamiento cobrado.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_detalle | INT | PK |
| id_cobro | INT | FK |
| id_tratamiento | INT | FK |
| cantidad | TINYINT | ≥ 1 |
| precio_unitario | DECIMAL(12,2) |  |
| subtotal | DECIMAL(12,2) |  |

*Pago* — Pago o abono.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_pago | INT | PK |
| id_cobro | INT | FK |
| id_cuota | INT | FK, opcional |
| metodo | ENUM('efectivo','tarjeta','transferencia') |  |
| valor | DECIMAL(12,2) | > 0 |
| referencia | VARCHAR(40) |  |
| fecha | DATETIME |  |

*PlanPago* — Financiación de un cobro.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_plan_pago | INT | PK |
| id_cobro | INT | FK, único |
| cuota_inicial | DECIMAL(12,2) |  |
| numero_cuotas | TINYINT | 1–12 (TBD-04) |
| periodicidad | ENUM('quincenal','mensual') |  |
| saldo | DECIMAL(12,2) |  |
| estado | ENUM('vigente','pagado','en_mora','anulado') |  |

*Cuota* — Cuota del plan.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_cuota | INT | PK |
| id_plan_pago | INT | FK |
| numero | TINYINT |  |
| fecha_vencimiento | DATE |  |
| valor | DECIMAL(12,2) |  |
| valor_pagado | DECIMAL(12,2) |  |
| estado | ENUM('pendiente','pagada','vencida') |  |

**4.11 Insumos**

*Insumo* — Material consumible.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_insumo | INT | PK |
| nombre | VARCHAR(60) | único |
| unidad | VARCHAR(20) | p. ej. unidad, caja, ml |
| existencia | DECIMAL(10,2) | ≥ 0 |
| stock_minimo | DECIMAL(10,2) | por defecto 5 |
| estado | ENUM('activo','inactivo') |  |

*MovimientoInsumo* — Entrada o consumo.

| Atributo | Tipo | Restricciones |
|---|---|---|
| id_movimiento | INT | PK |
| id_insumo | INT | FK |
| tipo | ENUM('entrada','consumo','ajuste') |  |
| cantidad | DECIMAL(10,2) | > 0 |
| id_cita | INT | FK, opcional |
| fecha | DATETIME |  |
| id_usuario | INT | FK |

### 6.2 Requerimientos legales

La historia clínica es reservada: solo la consultan el paciente, el equipo de salud que lo atiende y las autoridades con orden legal (Resolución 1995 de 1999). Debe conservarse al menos 15 años desde la última atención (Resolución 839 de 2017); por eso no se eliminan pacientes con historia clínica. Los datos de salud son datos sensibles (Ley 1581 de 2012) y requieren autorización expresa.

### 6.3 Internacionalización

Español (Colombia), COP, zona horaria America/Bogota.

## Apéndice A: Glosario

| Término | Definición |
|---|---|
| Especialista | Profesional del consultorio: odontólogo, odontólogo especialista (p. ej. ortodoncista), higienista o auxiliar. |
| Horario | Franja semanal de atención de un especialista (día, hora de inicio y hora de fin). |
| Novedad | Cambio puntual del horario de un especialista en una fecha (entrada o salida diferente) con su motivo. |
| Cita | Atención programada de un paciente con un especialista en una fecha y hora, con uno o más tratamientos. |
| Tratamiento | Servicio odontológico del catálogo con precio (p. ej. profilaxis, resina, endodoncia). |
| Historia clínica | Registro reservado de la información de salud del paciente: anamnesis, evoluciones, odontograma, radiografías, plan de tratamiento y consentimientos. |
| Anamnesis | Antecedentes médicos y odontológicos, alergias y medicamentos del paciente. |
| Evolución | Anotación de lo realizado y observado en una atención. |
| Odontograma | Representación gráfica de las piezas dentales (numeración FDI 11–48 y 51–85) con su estado y procedimientos. |
| Plan de tratamiento | Tratamientos propuestos a un paciente con su costo estimado. |
| Consentimiento informado | Aceptación del paciente de un procedimiento tras recibir la explicación de riesgos y alternativas. |
| Cobro (venta) | Registro de los tratamientos cobrados a un paciente, asociado o no a una cita. |
| Plan de pago | Acuerdo para pagar un valor en cuotas con fechas; recibe abonos. |
| Spec | Especificación de una funcionalidad en formato GitHub spec-kit (`specs/NNN-modulo/spec.md`). |

## Apéndice B: Modelos de análisis

**B.1 Contrato API REST sugerido.** Base `/api/v1`, JSON, sobre de respuesta `{ ok, data, meta, error }`, autenticación Bearer JWT salvo en los endpoints públicos de acceso. Listados con `?page=1&limit=10&q=texto` y filtros propios; `meta` devuelve `{ page, limit, total }`.

*4.1 Roles y permisos*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/roles` | Registrar un rol | HU-01 |
| GET | `/api/v1/roles/:id` | Editar un rol | HU-02, HU-04 |
| PUT | `/api/v1/roles/:id` | Actualizar (roles) | HU-02 |
| GET | `/api/v1/roles?page&limit&estado` | Listar roles | HU-03 |
| GET | `/api/v1/roles?q&estado` | Buscar roles | HU-05 |
| PATCH | `/api/v1/roles/:id/estado` | Cambiar el estado de un rol | HU-06 |
| DELETE | `/api/v1/roles/:id` | Eliminar un rol | HU-07 |
| GET | `/api/v1/permisos` | Asignar permisos a un rol | HU-08 |
| PUT | `/api/v1/roles/:id/permisos` | Actualizar (permisos) | HU-08 |
| DELETE | `/api/v1/roles/:id/permisos/:idPermiso` | Retirar un permiso de un rol | HU-09 |
| GET | `/api/v1/roles/:id/permisos` | Listar los permisos de un rol | HU-10 |

*4.2 Gestión de usuarios*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/usuarios` | Registrar un usuario | HU-11 |
| GET | `/api/v1/usuarios?page&limit` | Listar usuarios | HU-12 |
| GET | `/api/v1/usuarios?q&rol&estado` | Buscar usuarios | HU-13 |
| GET | `/api/v1/usuarios/:id` | Ver el detalle de un usuario | HU-14 |
| PUT | `/api/v1/usuarios/:id` | Editar un usuario | HU-15 |
| PATCH | `/api/v1/usuarios/:id/estado` | Cambiar el estado de un usuario | HU-16 |
| DELETE | `/api/v1/usuarios/:id` | Eliminar un usuario | HU-17 |
| GET | `/api/v1/usuarios/me` | Ver y editar mi información | HU-18 |
| PUT | `/api/v1/usuarios/me` | Actualizar (me) | HU-18 |
| GET | `/api/v1/reportes/usuarios?rol&estado&formato` | Generar el reporte de usuarios | HU-19 |

*4.3 Gestión de acceso*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/auth/login` | Iniciar sesión | HU-20 |
| POST | `/api/v1/auth/registro` | Crear mi cuenta como paciente | HU-21 |
| POST | `/api/v1/auth/logout` | Cerrar sesión | HU-22 |
| POST | `/api/v1/auth/recuperar` | Recuperar mi contraseña | HU-23 |
| POST | `/api/v1/auth/restablecer` | Registrar (restablecer) | HU-23 |

*4.4 Especialistas*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/especialistas` | Registrar un especialista | HU-24 |
| GET | `/api/v1/especialistas?page&limit&estado` | Listar especialistas | HU-25 |
| GET | `/api/v1/especialistas?q&estado&tipo` | Buscar especialistas | HU-26 |
| GET | `/api/v1/especialistas/:id` | Ver el detalle de un especialista | HU-27 |
| PUT | `/api/v1/especialistas/:id` | Editar un especialista | HU-28 |
| PATCH | `/api/v1/especialistas/:id/estado` | Cambiar el estado de un especialista | HU-29 |
| DELETE | `/api/v1/especialistas/:id` | Eliminar un especialista | HU-30 |
| GET | `/api/v1/especialistas/me` | Ver mi información como especialista | HU-31 |

*4.5 Horarios, novedades y asistencia*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/horarios` | Configurar el horario de un especialista | HU-32 |
| GET | `/api/v1/horarios?especialista&dia&estado` | Consultar, editar e inactivar horarios | HU-33 |
| GET | `/api/v1/horarios/:id` | Consultar detalle (horarios) | HU-33 |
| PUT | `/api/v1/horarios/:id` | Actualizar (horarios) | HU-33 |
| DELETE | `/api/v1/horarios/:id` | (inactivación lógica) | HU-33 |
| POST | `/api/v1/novedades` | Registrar una novedad de horario | HU-34 |
| GET | `/api/v1/novedades?page&limit` | Listar novedades | HU-35 |
| GET | `/api/v1/especialistas/me/novedades` | Listar o consultar novedades | HU-35 |
| GET | `/api/v1/novedades/:id` | Ver el detalle de una novedad | HU-36 |
| GET | `/api/v1/novedades?especialista&desde&hasta&estado` | Buscar novedades | HU-37 |
| PUT | `/api/v1/novedades/:id` | Editar una novedad | HU-38 |
| DELETE | `/api/v1/novedades/:id` | Eliminar una novedad | HU-39 |
| PATCH | `/api/v1/novedades/:id/estado` | Cambiar el estado de una novedad | HU-40 |
| POST | `/api/v1/asistencias/llegada` | Registrar la asistencia del personal | HU-41 |
| POST | `/api/v1/asistencias/salida` | Registrar (salida) | HU-41 |
| GET | `/api/v1/asistencias?especialista&desde&hasta` | Listar o consultar asistencias | HU-41 |

*4.6 Pacientes*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/pacientes` | Registrar un paciente | HU-42 |
| GET | `/api/v1/pacientes?page&limit&estado` | Listar pacientes | HU-43 |
| GET | `/api/v1/pacientes?q&estado` | Buscar pacientes | HU-44 |
| GET | `/api/v1/pacientes/:id` | Ver el detalle de un paciente | HU-45 |
| PUT | `/api/v1/pacientes/:id` | Editar un paciente | HU-46 |
| PATCH | `/api/v1/pacientes/:id/estado` | Cambiar el estado de un paciente | HU-47 |
| DELETE | `/api/v1/pacientes/:id` | Eliminar un paciente | HU-48 |
| GET | `/api/v1/pacientes/me` | Ver y editar mi información como paciente | HU-49 |
| PUT | `/api/v1/pacientes/me` | Actualizar (me) | HU-49 |

*4.7 Tratamientos*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/tratamientos` | Crear un tratamiento | HU-50 |
| PUT | `/api/v1/tratamientos/:id` | Editar un tratamiento | HU-51 |
| PATCH | `/api/v1/tratamientos/:id/estado` | Cambiar el estado de un tratamiento | HU-52 |
| DELETE | `/api/v1/tratamientos/:id` | Eliminar un tratamiento | HU-53 |
| GET | `/api/v1/tratamientos?page&limit&estado` | Listar los tratamientos | HU-54 |
| GET | `/api/v1/tratamientos?q&precioMin&precioMax` | Buscar tratamientos | HU-55 |

*4.8 Citas*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/citas` | Registrar una cita | HU-56 |
| GET | `/api/v1/especialistas/:id/disponibilidad?fecha` | Listar o consultar disponibilidad | HU-56 |
| GET | `/api/v1/citas?desde&hasta&especialista&estado` | Ver la agenda de citas | HU-57 |
| GET | `/api/v1/citas/:id` | Ver el detalle de una cita | HU-58 |
| GET | `/api/v1/citas?q&fecha&estado&paciente&especialista` | Buscar citas | HU-59 |
| PUT | `/api/v1/citas/:id` | Editar una cita | HU-60 |
| DELETE | `/api/v1/citas/:id` | Eliminar una cita | HU-61 |
| PATCH | `/api/v1/citas/:id/estado` | Cambiar el estado de una cita | HU-62 |
| POST | `/api/v1/citas/:id/tratamientos` | Añadir tratamientos a una cita | HU-63 |
| DELETE | `/api/v1/citas/:id/tratamientos/:idTratamiento` | Quitar un tratamiento de una cita | HU-64 |
| GET | `/api/v1/citas/:id/tratamientos` | Listar los tratamientos de una cita | HU-65 |
| GET | `/api/v1/especialistas/me/citas?desde&hasta` | Ver mi agenda como especialista | HU-66 |
| GET | `/api/v1/pacientes/me/citas` | Ver mis citas como paciente | HU-67 |
| GET | `/api/v1/disponibilidad?tratamiento&especialista&desde&hasta` | Solicitar una cita como paciente | HU-68 |
| POST | `/api/v1/pacientes/me/citas` | Registrar (citas) | HU-68 |
| PUT | `/api/v1/pacientes/me/citas/:id` | Reprogramar o cancelar mi cita | HU-69 |
| PATCH | `/api/v1/pacientes/me/citas/:id/cancelacion` | Actualizar cancelacion | HU-69 |
| (tarea | `programada` | cada hora) | HU-70 |

*4.9 Historia clínica*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/pacientes/:id/historia-clinica` | Abrir la historia clínica con la anamnesis | HU-71 |
| GET | `/api/v1/pacientes/:id/historia-clinica` | Listar o consultar historia clinica | HU-71, HU-75 |
| PATCH | `/api/v1/historias-clinicas/:id/anamnesis` | Actualizar anamnesis | HU-71 |
| POST | `/api/v1/historias-clinicas/:id/evoluciones` | Registrar la evolución de una atención | HU-72 |
| POST | `/api/v1/evoluciones/:id/aclaraciones` | Registrar (aclaraciones) | HU-72 |
| GET | `/api/v1/historias-clinicas/:id/odontograma` | Registrar y consultar el odontograma | HU-73 |
| POST | `/api/v1/historias-clinicas/:id/odontograma` | Registrar (odontograma) | HU-73 |
| GET | `/api/v1/historias-clinicas/:id/odontograma/piezas/:pieza` | Consultar detalle (piezas) | HU-73 |
| POST | `/api/v1/historias-clinicas/:id/archivos` | Adjuntar radiografías e imágenes | HU-74 |
| GET | `/api/v1/archivos-clinicos/:id` | Consultar detalle (archivos-clinicos) | HU-74 |
| GET | `/api/v1/historias-clinicas/:id/pdf` | Listar o consultar pdf | HU-75 |
| POST | `/api/v1/historias-clinicas/:id/planes-tratamiento` | Registrar el plan de tratamiento | HU-76 |
| PATCH | `/api/v1/planes-tratamiento/:id/estado` | Actualizar estado | HU-76 |
| PATCH | `/api/v1/planes-tratamiento/:id/detalles/:idDetalle` | Actualizar parcialmente | HU-76 |
| POST | `/api/v1/historias-clinicas/:id/consentimientos` | Registrar el consentimiento informado | HU-77 |

*4.10 Cobros y planes de pago*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/cobros` | Registrar un cobro | HU-78 |
| GET | `/api/v1/pacientes/:id/citas?estado=realizada&cobrada=false` | Seleccionar la cita del cobro | HU-79 |
| GET | `/api/v1/tratamientos?q&estado=activo` | Agregar o quitar tratamientos del cobro | HU-80 |
| GET | `/api/v1/cobros?page&limit` | Listar y ver los cobros | HU-81 |
| GET | `/api/v1/cobros/:id` | Consultar detalle (cobros) | HU-81 |
| GET | `/api/v1/cobros?q&paciente&desde&hasta&estado&formaPago` | Buscar cobros | HU-82 |
| PATCH | `/api/v1/cobros/:id/anulacion` | Anular un cobro | HU-83 |
| GET | `/api/v1/cobros/:id/pdf` | Generar el comprobante en PDF | HU-84 |
| GET | `/api/v1/pacientes/me/cobros` | Ver mis pagos como paciente | HU-85 |
| POST | `/api/v1/cobros/:id/plan-pago` | Crear un plan de pago por cuotas | HU-86 |
| GET | `/api/v1/planes-pago/:id` | Consultar detalle (planes-pago) | HU-86 |
| POST | `/api/v1/planes-pago/:id/abonos` | Registrar un abono | HU-87 |
| GET | `/api/v1/cuotas?estado=pendiente,vencida&venceHasta` | Consultar los pagos pendientes | HU-88 |
| POST | `/api/v1/cuotas/:id/recordatorio` | Registrar (recordatorio) | HU-88 |

*4.11 Insumos*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| POST | `/api/v1/insumos` | Registrar y consultar insumos | HU-89 |
| GET | `/api/v1/insumos` | Listar o consultar insumos | HU-89 |
| PUT | `/api/v1/insumos/:id` | Actualizar (insumos) | HU-89 |
| POST | `/api/v1/insumos/:id/movimientos` | Registrar entradas y consumos de insumos | HU-90 |
| GET | `/api/v1/insumos/:id/movimientos` | Listar o consultar movimientos | HU-90 |

*4.12 Tablero de indicadores*

| Método | Ruta | Propósito | HU |
|---|---|---|---|
| GET | `/api/v1/indicadores/tratamientos-por-especialista?fecha` | Ver los tratamientos del día por especialista | HU-91 |
| GET | `/api/v1/indicadores/tratamientos-top?mes` | Ver los tratamientos más vendidos del mes | HU-92 |
| GET | `/api/v1/indicadores/ingresos-dia?fecha` | Ver los ingresos del día | HU-93 |
| GET | `/api/v1/tratamientos?estado=activo` | Ver los tratamientos activos | HU-94 |
| GET | `/api/v1/indicadores/insumos` | Ver los insumos con baja existencia | HU-95 |
| GET | `/api/v1/indicadores/mensual?mes` | Ver el tablero mensual con gráficos | HU-96 |

**B.2 Mapa de pantallas.**

| Característica | Pantalla / componente | HU |
|---|---|---|
| ROL | Configuración › Roles › Nuevo rol | HU-01 |
| ROL | Configuración › Roles › Editar | HU-02 |
| ROL | Configuración › Roles (listado) | HU-03 |
| ROL | Configuración › Roles › Detalle | HU-04 |
| ROL | Configuración › Roles (buscador) | HU-05 |
| ROL | Configuración › Roles (acción Cambiar estado) | HU-06 |
| ROL | Configuración › Roles (acción Eliminar) | HU-07 |
| ROL | Configuración › Roles › Permisos | HU-08, HU-10 |
| ROL | Configuración › Roles › Permisos (Retirar) | HU-09 |
| USR | Configuración › Usuarios › Nuevo usuario | HU-11 |
| USR | Configuración › Usuarios (listado) | HU-12 |
| USR | Configuración › Usuarios (buscador) | HU-13 |
| USR | Configuración › Usuarios › Detalle | HU-14 |
| USR | Configuración › Usuarios › Editar | HU-15 |
| USR | Configuración › Usuarios (acción Cambiar estado) | HU-16 |
| USR | Configuración › Usuarios (acción Eliminar) | HU-17 |
| USR | Mi perfil | HU-18 |
| USR | Configuración › Usuarios › Reporte | HU-19 |
| ACC | Inicio de sesión | HU-20 |
| ACC | Registro de paciente | HU-21 |
| ACC | Menú de usuario › Cerrar sesión | HU-22 |
| ACC | Recuperar contraseña; Restablecer contraseña | HU-23 |
| ESP | Especialistas › Nuevo especialista | HU-24 |
| ESP | Especialistas (listado) | HU-25 |
| ESP | Especialistas (buscador) | HU-26 |
| ESP | Especialistas › Detalle | HU-27 |
| ESP | Especialistas › Editar | HU-28 |
| ESP | Especialistas (acción Cambiar estado) | HU-29 |
| ESP | Especialistas (acción Eliminar) | HU-30 |
| ESP | Portal del especialista › Mi información | HU-31 |
| HOR | Especialistas › Detalle › Horario semanal | HU-32 |
| HOR | Horarios (listado por especialista) | HU-33 |
| HOR | Horarios › Novedades › Nueva novedad | HU-34 |
| HOR | Horarios › Novedades; Portal del especialista › Mis novedades | HU-35 |
| HOR | Horarios › Novedades › Detalle | HU-36 |
| HOR | Horarios › Novedades (buscador) | HU-37 |
| HOR | Horarios › Novedades › Editar | HU-38 |
| HOR | Horarios › Novedades (acción Eliminar) | HU-39 |
| HOR | Horarios › Novedades (acción Cambiar estado) | HU-40 |
| HOR | Horarios › Asistencia | HU-41 |
| PAC | Pacientes › Nuevo paciente | HU-42 |
| PAC | Pacientes (listado) | HU-43 |
| PAC | Pacientes (buscador) | HU-44 |
| PAC | Pacientes › Detalle | HU-45 |
| PAC | Pacientes › Editar | HU-46 |
| PAC | Pacientes (acción Cambiar estado) | HU-47 |
| PAC | Pacientes (acción Eliminar) | HU-48 |
| PAC | Portal del paciente › Mis datos | HU-49 |
| TRT | Tratamientos › Nuevo tratamiento | HU-50 |
| TRT | Tratamientos › Editar | HU-51 |
| TRT | Tratamientos (acción Cambiar estado) | HU-52 |
| TRT | Tratamientos (acción Eliminar) | HU-53 |
| TRT | Tratamientos (listado) | HU-54 |
| TRT | Tratamientos (buscador) | HU-55 |
| CIT | Agenda › Nueva cita | HU-56 |
| CIT | Agenda (día, semana, lista) | HU-57 |
| CIT | Agenda › Detalle de cita | HU-58 |
| CIT | Agenda (buscador) | HU-59 |
| CIT | Agenda › Editar cita | HU-60 |
| CIT | Agenda › Detalle (Eliminar) | HU-61 |
| CIT | Agenda › Detalle (Cambiar estado) | HU-62 |
| CIT | Agenda › Editar cita › Tratamientos | HU-63 |
| CIT | Agenda › Editar cita › Tratamientos (Quitar) | HU-64 |
| CIT | Agenda › Detalle de cita (tratamientos) | HU-65 |
| CIT | Portal del especialista › Mi agenda | HU-66 |
| CIT | Portal del paciente › Mis citas | HU-67 |
| CIT | Portal del paciente › Solicitar cita | HU-68 |
| CIT | Portal del paciente › Mis citas › Reprogramar / Cancelar | HU-69 |
| CIT | Agenda (indicador de recordatorio) | HU-70 |
| HCL | Historia clínica › Anamnesis | HU-71 |
| HCL | Historia clínica › Evoluciones | HU-72 |
| HCL | Historia clínica › Odontograma | HU-73 |
| HCL | Historia clínica › Radiografías | HU-74 |
| HCL | Historia clínica (vista completa) | HU-75 |
| HCL | Historia clínica › Plan de tratamiento | HU-76 |
| HCL | Historia clínica › Consentimientos | HU-77 |
| PAG | Cobros › Nuevo cobro | HU-78 |
| PAG | Cobros › Nuevo cobro (sección Cita) | HU-79 |
| PAG | Cobros › Nuevo cobro (sección Tratamientos) | HU-80 |
| PAG | Cobros (listado); Cobros › Detalle | HU-81 |
| PAG | Cobros (buscador) | HU-82 |
| PAG | Cobros › Detalle (Anular) | HU-83 |
| PAG | Cobros › Detalle (Vista previa PDF) | HU-84 |
| PAG | Portal del paciente › Mis pagos | HU-85 |
| PAG | Cobros › Plan de pago | HU-86 |
| PAG | Cobros › Plan de pago › Registrar abono | HU-87 |
| PAG | Cobros › Pagos pendientes | HU-88 |
| INS | Insumos (listado y formulario) | HU-89 |
| INS | Insumos › Movimientos | HU-90 |
| DES | Inicio › Tablero | HU-91, HU-92, HU-93, HU-94, HU-95 |
| DES | Inicio › Tablero mensual | HU-96 |

## Apéndice C: Lista TBD

| ID | Sección | Qué falta | Quién debe decidir | Fecha límite |
|---|---|---|---|---|
| TBD-01 | 1.1 | Nombre comercial del consultorio y del aplicativo («XXXXXX» en la ficha) | Cliente | Antes de la entrega final |
| TBD-02 | 3.3 | Servicio de correo y, si se desea, de WhatsApp/SMS para recordatorios | Instructor | Sprint del módulo CIT |
| TBD-03 | 1.4 | Facturación electrónica y RIPS: proveedor y alcance | Administrador del consultorio | Antes de producción |
| TBD-04 | 4.10 | Política de planes de pago: número máximo de cuotas, cuota inicial mínima, recargo por mora | Administrador del consultorio | Sprint del módulo PAG |
| TBD-05 | 4.11 | Confirmar si el control de insumos entra en el alcance (la ficha no lo incluye; la matriz lo usa en el tablero) | Product Owner | Sprint del módulo INS |
| TBD-06 | 5.1, 5.4 | Confirmar metas de rendimiento y disponibilidad (valores de referencia) | Cliente y Product Owner | Antes de las pruebas de aceptación |
| TBD-07 | 4.8 | Duración por defecto de las citas por tratamiento y anticipación mínima para que el paciente cancele | Administrador del consultorio | Sprint del módulo CIT |

## Apéndice D: Matriz de trazabilidad HU → RF → spec

| HU | Historia | Prioridad | RF | Spec | Excel |
|---|---|---|---|---|---|
| HU-01 | Registrar un rol | Alta | RF-ROL-01, RF-ROL-02 | `001-roles-permisos` | HU01.1.1 |
| HU-02 | Editar un rol | Alta | RF-ROL-03, RF-ROL-04, RF-ROL-05 | `001-roles-permisos` | HU01.1.2 |
| HU-03 | Listar roles | Media | RF-ROL-06 | `001-roles-permisos` | HU01.1.3 |
| HU-04 | Ver el detalle de un rol | Media | RF-ROL-07 | `001-roles-permisos` | HU0.1.1.0 |
| HU-05 | Buscar roles | Media | RF-ROL-08 | `001-roles-permisos` | HU01.1.9 |
| HU-06 | Cambiar el estado de un rol | Alta | RF-ROL-09, RF-ROL-10, RF-ROL-11 | `001-roles-permisos` | HU01.1.5 |
| HU-07 | Eliminar un rol | Media | RF-ROL-12, RF-ROL-13 | `001-roles-permisos` | HU01.1.4 |
| HU-08 | Asignar permisos a un rol | Alta | RF-ROL-14, RF-ROL-15 | `001-roles-permisos` | HU01.1.6 |
| HU-09 | Retirar un permiso de un rol | Media | RF-ROL-16, RF-ROL-17 | `001-roles-permisos` | HU01.1.7 |
| HU-10 | Listar los permisos de un rol | Media | RF-ROL-18 | `001-roles-permisos` | HU01.1.8 |
| HU-11 | Registrar un usuario | Alta | RF-USR-01, RF-USR-02 | `002-gestion-usuarios` | HU02.1.2 |
| HU-12 | Listar usuarios | Alta | RF-USR-03 | `002-gestion-usuarios` | HU02.1.4, HU02.1.8 |
| HU-13 | Buscar usuarios | Media | RF-USR-04 | `002-gestion-usuarios` | HU02.1.1, HU02.1.10 |
| HU-14 | Ver el detalle de un usuario | Media | RF-USR-05 | `002-gestion-usuarios` | HU02.1.0, HU02.1.7 |
| HU-15 | Editar un usuario | Media | RF-USR-06, RF-USR-07 | `002-gestion-usuarios` | HU02.1.3, HU02.1.9 |
| HU-16 | Cambiar el estado de un usuario | Alta | RF-USR-08, RF-USR-09 | `002-gestion-usuarios` | HU02.1.5, HU02.1.11 |
| HU-17 | Eliminar un usuario | Baja | RF-USR-10 | `002-gestion-usuarios` | HU02.1.6 |
| HU-18 | Ver y editar mi información | Media | RF-USR-11 | `002-gestion-usuarios` | HU02.1.12, HU02.1.13 |
| HU-19 | Generar el reporte de usuarios | Baja | RF-USR-12 | `002-gestion-usuarios` | Inferida (ficha) |
| HU-20 | Iniciar sesión | Alta | RF-ACC-01, RF-ACC-02, RF-ACC-03 | `003-gestion-acceso` | HU02.2.1 |
| HU-21 | Crear mi cuenta como paciente | Alta | RF-ACC-04, RF-ACC-05, RF-ACC-06 | `003-gestion-acceso` | HU02.2.2, HU_07.1.16 |
| HU-22 | Cerrar sesión | Alta | RF-ACC-07 | `003-gestion-acceso` | HU02.2.3 |
| HU-23 | Recuperar mi contraseña | Alta | RF-ACC-08, RF-ACC-09, RF-ACC-10 | `003-gestion-acceso` | HU02.2.4 |
| HU-24 | Registrar un especialista | Alta | RF-ESP-01, RF-ESP-02 | `004-especialistas` | HU_13.1.4 |
| HU-25 | Listar especialistas | Alta | RF-ESP-03 | `004-especialistas` | HU_13.1.1 |
| HU-26 | Buscar especialistas | Media | RF-ESP-04 | `004-especialistas` | HU_13.1.2 |
| HU-27 | Ver el detalle de un especialista | Media | RF-ESP-05 | `004-especialistas` | HU_13.1.3 |
| HU-28 | Editar un especialista | Alta | RF-ESP-06 | `004-especialistas` | HU_13.1.5 |
| HU-29 | Cambiar el estado de un especialista | Alta | RF-ESP-07, RF-ESP-08 | `004-especialistas` | HU_13.1.6 |
| HU-30 | Eliminar un especialista | Baja | RF-ESP-09 | `004-especialistas` | HU_13.1.7 |
| HU-31 | Ver mi información como especialista | Baja | RF-ESP-10 | `004-especialistas` | HU_13.1.13 |
| HU-32 | Configurar el horario de un especialista | Alta | RF-HOR-01, RF-HOR-02 | `005-horarios-novedades` | Inferida (ficha) |
| HU-33 | Consultar, editar e inactivar horarios | Alta | RF-HOR-03, RF-HOR-04 | `005-horarios-novedades` | Inferida (ficha) |
| HU-34 | Registrar una novedad de horario | Media | RF-HOR-05, RF-HOR-06, RF-HOR-07 | `005-horarios-novedades` | HU_08.1.4 |
| HU-35 | Listar novedades | Media | RF-HOR-08, RF-HOR-09 | `005-horarios-novedades` | HU_08.1.1, HU_08.1.15 |
| HU-36 | Ver el detalle de una novedad | Baja | RF-HOR-10 | `005-horarios-novedades` | HU_08.1.2, HU_08.1.14 |
| HU-37 | Buscar novedades | Baja | RF-HOR-11 | `005-horarios-novedades` | HU_08.1.3 |
| HU-38 | Editar una novedad | Media | RF-HOR-12 | `005-horarios-novedades` | HU_08.1.5 |
| HU-39 | Eliminar una novedad | Baja | RF-HOR-13 | `005-horarios-novedades` | HU_08.1.6 |
| HU-40 | Cambiar el estado de una novedad | Media | RF-HOR-14 | `005-horarios-novedades` | HU_08.1.7 |
| HU-41 | Registrar la asistencia del personal | Media | RF-HOR-15, RF-HOR-16 | `005-horarios-novedades` | Inferida (ficha) |
| HU-42 | Registrar un paciente | Alta | RF-PAC-01, RF-PAC-02, RF-PAC-03 | `006-pacientes` | HU_07.1.4, HU_07.1.8 |
| HU-43 | Listar pacientes | Alta | RF-PAC-04 | `006-pacientes` | HU_07.1.1, HU_07.1.9 |
| HU-44 | Buscar pacientes | Alta | RF-PAC-05 | `006-pacientes` | HU_07.1.3, HU_07.1.11 |
| HU-45 | Ver el detalle de un paciente | Media | RF-PAC-06, RF-PAC-07 | `006-pacientes` | HU_07.1.2, HU_07.1.12 |
| HU-46 | Editar un paciente | Media | RF-PAC-08 | `006-pacientes` | HU_07.1.5, HU_07.1.10 |
| HU-47 | Cambiar el estado de un paciente | Media | RF-PAC-09, RF-PAC-10 | `006-pacientes` | HU_07.1.6, HU_07.1.13 |
| HU-48 | Eliminar un paciente | Baja | RF-PAC-11, RF-PAC-12 | `006-pacientes` | HU_07.1.7 |
| HU-49 | Ver y editar mi información como paciente | Media | RF-PAC-13 | `006-pacientes` | HU_07.1.14, HU_07.1.15 |
| HU-50 | Crear un tratamiento | Alta | RF-TRT-01, RF-TRT-02 | `007-tratamientos` | HU_09.1.1 |
| HU-51 | Editar un tratamiento | Media | RF-TRT-03 | `007-tratamientos` | HU_09.1.2 |
| HU-52 | Cambiar el estado de un tratamiento | Alta | RF-TRT-04 | `007-tratamientos` | HU_09.1.3 |
| HU-53 | Eliminar un tratamiento | Baja | RF-TRT-05 | `007-tratamientos` | HU_09.1.4 |
| HU-54 | Listar los tratamientos | Alta | RF-TRT-06 | `007-tratamientos` | HU_09.1.5, HU_09.1.7 |
| HU-55 | Buscar tratamientos | Media | RF-TRT-07 | `007-tratamientos` | HU_09.1.6 |
| HU-56 | Registrar una cita | Alta | RF-CIT-01, RF-CIT-02, RF-CIT-03, RF-CIT-04 | `008-citas` | HU_07.2.4 |
| HU-57 | Ver la agenda de citas | Alta | RF-CIT-05, RF-CIT-06 | `008-citas` | HU_07.2.1 |
| HU-58 | Ver el detalle de una cita | Media | RF-CIT-07 | `008-citas` | HU_07.2.2 |
| HU-59 | Buscar citas | Media | RF-CIT-08 | `008-citas` | HU_07.2.3 |
| HU-60 | Editar una cita | Alta | RF-CIT-09, RF-CIT-10 | `008-citas` | HU_07.2.5 |
| HU-61 | Eliminar una cita | Baja | RF-CIT-11, RF-CIT-12 | `008-citas` | HU_07.2.6 |
| HU-62 | Cambiar el estado de una cita | Alta | RF-CIT-13, RF-CIT-14 | `008-citas` | HU_07.2.7 |
| HU-63 | Añadir tratamientos a una cita | Alta | RF-CIT-15 | `008-citas` | HU_07.2.8 |
| HU-64 | Quitar un tratamiento de una cita | Media | RF-CIT-16 | `008-citas` | HU_07.2.9 |
| HU-65 | Listar los tratamientos de una cita | Media | RF-CIT-17 | `008-citas` | HU_07.2.10 |
| HU-66 | Ver mi agenda como especialista | Alta | RF-CIT-18 | `008-citas` | HU_07.2.20, HU_07.2.21 |
| HU-67 | Ver mis citas como paciente | Alta | RF-CIT-19 | `008-citas` | HU_07.2.22, HU_07.2.23 |
| HU-68 | Solicitar una cita como paciente | Alta | RF-CIT-20, RF-CIT-21 | `008-citas` | Inferida (ficha) |
| HU-69 | Reprogramar o cancelar mi cita | Alta | RF-CIT-22, RF-CIT-23 | `008-citas` | Inferida (ficha) |
| HU-70 | Recordar las citas a los pacientes | Media | RF-CIT-24, RF-CIT-25 | `008-citas` | Inferida (ficha) |
| HU-71 | Abrir la historia clínica con la anamnesis | Alta | RF-HCL-01, RF-HCL-02, RF-HCL-03 | `009-historia-clinica` | Inferida (ficha) |
| HU-72 | Registrar la evolución de una atención | Alta | RF-HCL-04, RF-HCL-05, RF-HCL-06 | `009-historia-clinica` | Inferida (ficha) |
| HU-73 | Registrar y consultar el odontograma | Alta | RF-HCL-07, RF-HCL-08, RF-HCL-09 | `009-historia-clinica` | Inferida (ficha) |
| HU-74 | Adjuntar radiografías e imágenes | Media | RF-HCL-10, RF-HCL-11 | `009-historia-clinica` | Inferida (ficha) |
| HU-75 | Consultar la historia clínica | Alta | RF-HCL-12, RF-HCL-13, RF-HCL-14 | `009-historia-clinica` | Inferida (ficha) |
| HU-76 | Registrar el plan de tratamiento | Alta | RF-HCL-15, RF-HCL-16 | `009-historia-clinica` | Inferida (ficha) |
| HU-77 | Registrar el consentimiento informado | Media | RF-HCL-17, RF-HCL-18 | `009-historia-clinica` | Inferida (ficha) |
| HU-78 | Registrar un cobro | Alta | RF-PAG-01, RF-PAG-02, RF-PAG-03 | `010-cobros-pagos` | HU_12.1.4 |
| HU-79 | Seleccionar la cita del cobro | Alta | RF-PAG-04, RF-PAG-05, RF-PAG-06 | `010-cobros-pagos` | HU_12.1.7, HU_12.1.8, HU_12.1.9 |
| HU-80 | Agregar o quitar tratamientos del cobro | Alta | RF-PAG-07, RF-PAG-08 | `010-cobros-pagos` | HU_12.1.10, HU_12.1.11, HU_12.1.12, HU_12.1.13 |
| HU-81 | Listar y ver los cobros | Alta | RF-PAG-09, RF-PAG-10 | `010-cobros-pagos` | HU_12.1.1, HU_12.1.3 |
| HU-82 | Buscar cobros | Media | RF-PAG-11 | `010-cobros-pagos` | HU_12.1.2 |
| HU-83 | Anular un cobro | Media | RF-PAG-12, RF-PAG-13 | `010-cobros-pagos` | HU_12.1.5, HU_12.1.14 |
| HU-84 | Generar el comprobante en PDF | Media | RF-PAG-14, RF-PAG-15 | `010-cobros-pagos` | HU_12.1.6, HU_12.1.30 |
| HU-85 | Ver mis pagos como paciente | Media | RF-PAG-16 | `010-cobros-pagos` | HU_12.1.28, HU_12.1.29 |
| HU-86 | Crear un plan de pago por cuotas | Alta | RF-PAG-17, RF-PAG-18, RF-PAG-19 | `010-cobros-pagos` | Inferida (ficha) |
| HU-87 | Registrar un abono | Alta | RF-PAG-20, RF-PAG-21, RF-PAG-22 | `010-cobros-pagos` | Inferida (ficha) |
| HU-88 | Consultar los pagos pendientes | Media | RF-PAG-23, RF-PAG-24, RF-PAG-25 | `010-cobros-pagos` | Inferida (ficha) |
| HU-89 | Registrar y consultar insumos | Baja | RF-INS-01, RF-INS-02 | `011-insumos` | Inferida (ficha) |
| HU-90 | Registrar entradas y consumos de insumos | Baja | RF-INS-03, RF-INS-04 | `011-insumos` | Inferida (ficha) |
| HU-91 | Ver los tratamientos del día por especialista | Media | RF-DES-01 | `012-tablero-indicadores` | HU_03.1.0, HU_03.2.0 |
| HU-92 | Ver los tratamientos más vendidos del mes | Media | RF-DES-02 | `012-tablero-indicadores` | HU_03.1.1, HU_03.2.1 |
| HU-93 | Ver los ingresos del día | Media | RF-DES-03 | `012-tablero-indicadores` | HU_03.1.2, HU_03.2.2 |
| HU-94 | Ver los tratamientos activos | Baja | RF-DES-04 | `012-tablero-indicadores` | HU_03.1.3, HU_03.2.3 |
| HU-95 | Ver los insumos con baja existencia | Baja | RF-DES-05 | `012-tablero-indicadores` | HU_03.1.4 |
| HU-96 | Ver el tablero mensual con gráficos | Media | RF-DES-06, RF-DES-07 | `012-tablero-indicadores` | HU_03.2.4 |

## Apéndice E: Equivalencias v1.0 → v2.0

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

