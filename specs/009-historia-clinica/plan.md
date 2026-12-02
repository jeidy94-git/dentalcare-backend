# Plan de implementación: Historia clínica

**Rama**: `feature/009-historia-clinica` (sale de `feature/005-horarios-novedades`; research R-01) | **Fecha**: 2026-11-29 | **Spec**: [spec.md](spec.md)

## Resumen

Expediente clínico digital (HU-71 a HU-77):
- Historia única con anamnesis versionada y alertas de alergia.
- Evoluciones inmutables con aclaraciones, que dejan REALIZADA la cita.
- Odontograma FDI con historial por pieza.
- Radiografías privadas con descarga autenticada.
- Vista completa y PDF «Documento reservado».
- Planes de tratamiento con avance.
- Consentimientos informados que condicionan la evolución (RN-19).

Acceso restringido al especialista tratante y al Administrador, con bitácora de cada acceso (RN-17, RNF-SEG-07).

## Contexto técnico

| Aspecto | Decisión |
|---|---|
| **Lenguaje** | JavaScript, Node.js 20 LTS, CommonJS |
| **Dependencias** | **Ninguna nueva**: `express.raw` para la carga, `fs`/`crypto` nativos y `utils/pdf` de la 010 |
| **Almacenamiento** | MySQL 8 (7 tablas nuevas y 1 columna aditiva en TRATAMIENTO) + disco privado `ARCHIVOS_CLINICOS_DIR` |
| **Pruebas** | Jest unitarias (modelos, puertos y servicios simulados; archivos en un directorio temporal real) + integración contra `dentalcare_test` + carpeta «009 - Historia clínica» en Postman |
| **Rendimiento** | SC-001 (≤ 3 s): la vista completa hace 6 consultas en paralelo y los detalles de los planes en una sola |
| **Alcance** | 21 endpoints, 7 tablas, 1 puerto (`alertas`), 7 servicios |

## Constitution Check

| Principio | Verificación | Estado |
|---|---|---|
| **I. La spec manda** | HU-71..HU-77 completas. Extensiones justificadas: CIE-10 opcional (R-07), ANAMNESIS_REGISTRO para FR-003, columna `requiere_consentimiento` (R-09). | ✅ |
| **II. Capas + REST** | `routes → controllers → services → models`; recursos en plural; POST → 201; sobre C3 (binarios justificados como en la 010). | ✅ |
| **III. Seguridad** | Permiso por endpoint, tratante o Administrador (RN-17), bitácora de accesos y denegaciones, archivos fuera de la carpeta pública con firma verificada, `no-store`, `nosniff`, sin la ruta interna en la API. | ✅ |
| **IV. Integridad** | Transacciones: apertura + anamnesis, evolución + cita REALIZADA, odontograma con `FOR UPDATE`, plan + detalles; FK sin CASCADE hacia datos maestros; total calculado en el servidor. | ✅ |
| **V. Frontend** | Fuera del alcance; el odontograma trae color, símbolo y etiqueta (WCAG). | N/A |
| **VI. Pruebas** | Cada escenario en Jest y Postman. Semilla sin planes ni consentimientos (R-10). | ⚠️ justificado |
| **VII. Simplicidad** | Sin `multer` ni librerías de PDF o de imágenes. | ✅ |

## Estructura

```
specs/009-historia-clinica/  plan.md · research.md · data-model.md · quickstart.md · tasks.md · contracts/historia-clinica.api.md
schema.sql · seed.sql · CAMBIOS.md · .env.example (ARCHIVOS_CLINICOS_DIR) · .gitignore (BACKEND/almacenamiento/)
BACKEND/src/
├── models/       historia-clinica · evolucion · odontograma · archivo-clinico · plan-tratamiento · consentimiento
├── services/     historia-clinica (acceso, bitácora, puerto `alertas`) · evolucion · odontograma · archivo-clinico
│                 plan-tratamiento · consentimiento · historia-clinica-pdf
├── controllers/  historia-clinica.controller.js
└── routes/       historia-clinica.routes.js (/pacientes/:id/historia-clinica, /historias-clinicas, /evoluciones,
                  /archivos-clinicos, /planes-tratamiento)
BACKEND/tests/unit/        historia-clinica.service · historia-clinica-anexos
BACKEND/tests/integration/ historia-clinica.api
```

## Complexity Tracking

| Elemento | Por qué se necesita | Alternativa más simple descartada porque… |
|---|---|---|
| Respuestas binarias (PDF y archivos) fuera del sobre C3 | Un PDF o una radiografía no caben en JSON (mismo criterio que la 010). | Base64 en JSON: +33 % de tamaño y rompe la vista directa en el navegador. |
| Semilla sin planes ni consentimientos | La prueba protegida de la 007 borra todos los tratamientos con SQL directo. | ON DELETE CASCADE borraría datos clínicos; cambiar la prueba no está permitido. |

## Fases

- **Phase 0**: [research.md](research.md), R-01 a R-11.
- **Phase 1**: [data-model.md](data-model.md), [contracts/historia-clinica.api.md](contracts/historia-clinica.api.md), [quickstart.md](quickstart.md).
- **Phase 2**: [tasks.md](tasks.md).
