# Matriz de trazabilidad ERS 2.0-1

Estado al 2 de diciembre de 2026.

Leyenda:

- Implementado: existe en código y tiene una prueba o verificación dirigida.
- Parcial: existe una interfaz o API, pero falta una validación externa, migración o prueba integral.
- Pendiente: no se completó la verificación o implementación.

| HUS | Requisitos | Evidencia principal | Pruebas | Estado |
|---|---|---|---|---|
| HUS-01 | RF-01, RF-05, RIU-01 | Login, acceso de jueces y cabecera institucional | PT-01 a PT-04 | Parcial |
| HUS-02 | RF-03, RNF-03, RNF-04, RIU-02/RIU-04 | Barra lateral, proyección y layouts responsivos | Revisión emulada pendiente de vistas autenticadas | Parcial |
| HUS-03 | RF-06/07, RIU-02 | Registro, edición, métricas, búsqueda y filtros | PT-05 | Parcial |
| HUS-04 | RF-08/09/10, RNF-04 | Alta e importación de vocabulario, audio y niveles | PT-06 a PT-13 | Parcial |
| HUS-05 | RF-11/12/13 | Rúbrica, bloqueo de voto y bloqueo de avance | PT-24 a PT-28 | Parcial |
| HUS-06 | RF-02/03/14/15 | Modos, rondas, historial y cambio en vivo | PT-20 a PT-26 | Parcial |
| HUS-07 | RF-04/16/17 | Clasificación, exportación y proyección secuencial | PT-18/19 y PT-29 a PT-31 | Parcial |
| HUS-08 | RF-04, RF-18 | Historial y ayuda técnica | PT-32 de historial y prueba de Ayuda | Parcial |
| HUS-09 | RNF-04, RIU-01/RIU-03/RIU-06 | Identidad visual, contraste y diseño de proyección | Auditoría WCAG pendiente | Pendiente |
| HUS-10 | RF-02, HUS-10 del backlog | Creación independiente, reutilización y respaldo previo | PT-32 de eliminación segura | Parcial |

## Requisitos funcionales

| RF | Estado | Observación |
|---|---|---|
| RF-01 | Parcial | Se mantienen ambos dominios solicitados; validar autorización y RLS en Supabase. |
| RF-02 | Implementado | Nombre, año, vocabulario reutilizable y tres modos. |
| RF-03 | Parcial | Dashboard y cambios en vivo existen; falta demostrar sincronización de rondas con datos reales. |
| RF-04 | Parcial | Jueces, clasificación e historial existen; exportación corregida. |
| RF-05 | Parcial | Máximo UI/API de cinco jueces; falta bloqueo concurrente en base de datos. |
| RF-06/07 | Parcial | Métricas, institución y nivel académico existen; faltan pruebas integrales de filtros. |
| RF-08/09/10 | Parcial | Importación CSV/Excel/Word/JSON implementada; exigir migración única por torneo en Supabase. |
| RF-11 | Implementado | Tres criterios de 0 a 3 y total 0/9. |
| RF-12 | Implementado | Bloqueo durante el deletreo y corrección posterior al voto enviado. |
| RF-13 | Implementado | Avance bloqueado sin votos de todos los jueces activos. |
| RF-14/15 | Parcial | Tres rondas implementadas; faltan prueba integral y migración aplicada de votos por ronda. |
| RF-16/17 | Parcial | Empate y secuencias existen; falta validar corte y Muerte Súbita con datos reales. |
| RF-18 | Implementado | Página de ayuda y soporte disponible. |

## Requisitos no funcionales

| RNF | Estado |
|---|---|
| RNF-01 latencia < 1 s | Pendiente; requiere cinco dispositivos físicos y medición real |
| RNF-02 LAN/Wi-Fi | Pendiente; Supabase/Vercel pueden necesitar Internet |
| RNF-03 responsividad | Parcial; emulación realizada solo en rutas públicas |
| RNF-04 ergonomía/contraste | Parcial; falta auditoría WCAG 2.1 AA completa |

## Plan de pruebas

Los casos PT-01 a PT-32 deben conservar identificadores únicos. PT-32 aparece actualmente en varios archivos y debe desdoblarse por comportamiento antes de declarar trazabilidad completa:

- PT-32A eliminación segura de juez.
- PT-32B historial cronológico.
- PT-32C eliminación segura de torneo.

Se deben conservar resultados de ejecución sin datos personales y adjuntar capturas o registros en la verificación operacional.
