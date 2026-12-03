# Validación no funcional y operación

## Estado

Al 2 de diciembre de 2026 no se han realizado mediciones con cinco dispositivos físicos ni una auditoría completa WCAG 2.1 AA. El frontend se desplegará en Vercel. No se deben presentar estos requisitos como aprobados hasta ejecutar y registrar las verificaciones de este documento.

Cambios recientes: se corrigieron las transiciones de rondas, el filtro de votos por ronda y la exportación CSV. La aplicación todavía requiere aplicar las migraciones de Supabase y probar un concurso completo antes de pasar a producción.

## 17. Latencia en LAN/Wi-Fi

**Criterio:** actualizaciones visibles en menos de 1 segundo con cinco dispositivos conectados a la misma red.

La aplicación configura Supabase Realtime en `src/hooks/useRealtime.ts`, pero también usa consultas periódicas en algunas vistas. Por ejemplo, la proyección consulta el estado y los votos cada segundo; el dashboard usa intervalos de 1 a 3 segundos. Por tanto, el objetivo de menos de un segundo no está garantizado por la configuración actual y debe medirse con el backend y la red de despliegue.

Además, el cliente actual apunta a Supabase mediante `VITE_SUPABASE_URL`. Una LAN de clientes no implica que el backend opere localmente: si se exige funcionamiento sin Internet, se necesita una instancia Supabase/PostgreSQL accesible dentro de la red.

### Procedimiento

#### Prueba local sin despliegue

1. Mantener el servidor de Vite ejecutándose en este equipo con `npm run dev -- --host 0.0.0.0`.
2. Abrir desde los tres dispositivos físicos:
   - Equipo: `http://192.168.100.14:5173`
   - Cada teléfono: `http://192.168.100.14:5173`
3. Conectar todos los dispositivos a la misma Wi-Fi.
4. Configurar la sesión de este equipo como organizador y las demás como observadores, jueces o proyección según corresponda.
5. Abrir dos ventanas privadas o dos navegadores adicionales en este equipo para completar temporalmente cinco clientes. Estas dos ventanas no sustituyen dispositivos físicos en la aceptación final.
6. En el origen, registrar el reloj y el instante exacto antes de cada acción. En cada cliente, registrar el instante en que la nueva palabra, estado o voto aparece visualmente.
7. Ejecutar al menos 30 cambios representativos y completar una fila por evento/dispositivo. No usar datos personales reales.

Ejemplo de registro:

| Evento | Cliente | Acción registrada | Hora origen | Hora visual | Latencia ms | Error |
|---|---|---|---|---|---:|---|
| 1 | Organizador | Iniciar turno | HH:MM:SS.mmm | — | — | — |
| 1 | Juez 1 | Iniciar turno visible | — | HH:MM:SS.mmm | — | — |

1. Sincronizar los relojes de los cinco dispositivos y conectar todos a la misma red Wi-Fi/LAN.
2. Usar un torneo de prueba y cuentas/dispositivos autorizados: un organizador y cuatro clientes observadores.
3. Ejecutar al menos 30 cambios de estado representativos (inicio/cambio de turno, votos y avance) y registrar para cada cambio cuándo se confirmó en el origen y cuándo se reflejó en cada cliente.
4. Registrar promedio, máximo, cambios observados, errores/desconexiones y dispositivo/red utilizados. Considerar aprobado solo si todas las actualizaciones requeridas son menores a 1000 ms y no hay errores.
5. No registrar nombres, correos, códigos de juez ni otros datos personales en el reporte.

### Resultados

| Fecha | Dispositivos | Eventos | Promedio | Máximo | Errores | Resultado |
|---|---:|---:|---:|---:|---:|---|
| Pendiente | 5 | — | — | — | — | No ejecutado |

## 18. Responsividad y accesibilidad

Revisar las pantallas de organizador, juez y proyección en estos tamaños:

| Perfil | Viewport de referencia | Estado |
|---|---:|---|
| Celular | 360 × 800 | Sin overflow horizontal en `/login`, `/acceso-juez` y `/proyeccion` (emulación local) |
| Tablet | 768 × 1024 | Sin overflow horizontal en `/login`, `/acceso-juez` y `/proyeccion` (emulación local) |
| Laptop | 1366 × 768 | Sin overflow horizontal en `/login`, `/acceso-juez` y `/proyeccion` (emulación local) |
| Proyector | 1920 × 1080 | Sin overflow horizontal en `/login`, `/acceso-juez` y `/proyeccion` (emulación local) |

La comprobación se hizo en el navegador integrado el 2 de diciembre de 2026. Solo cubre esas tres rutas públicas; las vistas autenticadas y la verificación en dispositivos físicos siguen pendientes.

Registrar desbordamiento horizontal, controles cortados, legibilidad a distancia, estados vacíos/error y funcionamiento de menús/modales.

### Lista de revisión WCAG 2.1 AA

- Operación completa con teclado; orden de tabulación lógico y sin trampas.
- Foco visible y persistente para enlaces, botones, campos, pestañas y modales.
- Nombre accesible para controles; etiquetas asociadas a campos; errores anunciados a tecnologías de asistencia.
- Contraste mínimo de 4.5:1 para texto normal y 3:1 para texto grande y componentes gráficos relevantes.
- No depender solo del color para indicar estado, voto, empate, error o selección.
- Zoom al 200 %, texto ampliado y reflow sin pérdida de contenido o funcionalidad.
- Revisar `aria-live`, nombres de botones con icono y encabezados en las vistas de juez y proyección.

### Resultados de accesibilidad

No se ha completado una auditoría WCAG integral ni pruebas con lector de pantalla. Marcar cada punto como aprobado/fallido, registrar la pantalla, evidencia y corrección pendiente. Una revisión visual aislada no demuestra conformidad AA.

En la revisión inicial del login se detectó que los campos no tenían etiquetas HTML asociadas y que el foco de teclado no tenía contorno visible. Se añadieron etiquetas accesibles, asociación de errores y estilo `:focus-visible` para campos y controles. La comprobación posterior confirmó una etiqueta asociada y un contorno sólido de 3 px en el primer campo al navegar con Tab en `/login`; el árbol de accesibilidad muestra también el nombre del campo de código en `/acceso-juez`. El resto de los criterios, las vistas autenticadas, el contraste y las pruebas con lector de pantalla siguen pendientes; esto no certifica WCAG AA.

## 19. Respaldo y despliegue

### Respaldo

1. Antes de borrar datos o desplegar cambios de esquema, generar un respaldo desde el panel de Supabase o con `pg_dump` usando credenciales de base de datos almacenadas fuera del repositorio.
2. Guardar el respaldo en un destino privado con acceso restringido; no subirlo a Git ni incluir datos personales en evidencias.
3. Registrar fecha, proyecto, método y ubicación protegida del respaldo (sin incluir credenciales).
4. Verificar periódicamente la restauración en un proyecto de staging; no probar restauraciones sobre producción.

**Estado:** no se creó un respaldo: falta definir el destino seguro y acceder al proyecto Supabase autorizado.

### Variables y ejecución

1. Copiar `.env.example` a `.env.local` para desarrollo y completar las variables desde el panel del proyecto Supabase.
2. En Vercel, importar el repositorio y configurar el framework Vite, el comando de build `npm run build` y el directorio de salida `dist`.
3. Confirmar políticas RLS para las tablas expuestas por la clave pública; la clave anon/publishable no sustituye autorización.
4. En Vercel Project Settings → Environment Variables, configurar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` para los entornos requeridos. Usar solo la clave pública/anon; nunca exponer `service_role` en el cliente.
5. Configurar los dominios permitidos y URLs de redirección de Supabase Auth para el dominio desplegado.
6. Confirmar que `.env.local`, respaldos y archivos de credenciales permanezcan fuera de Git.
7. Antes de publicar, desplegar a Preview, ejecutar los criterios de aceptación y guardar evidencia sin credenciales ni datos personales.
8. Desplegar a Production y comprobar login, actualizaciones Realtime, votación, proyección y restauración del servicio. Mantener una ruta de rollback a la versión anterior.

La ventana de operación indicada por el ERS es del 9 al 15 de diciembre; confirmar el año y el proveedor de despliegue antes de programar la publicación.
