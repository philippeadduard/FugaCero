# FugaCero

Aplicación web de monitoreo y alerta temprana de agua potable. Conecta los reportes de los vecinos con el operador del servicio, las cuadrillas de reparación y el municipio, para que las fugas, los cortes y el agua turbia se informen, prioricen y resuelvan rápido.

Proyecto de la asignatura Desarrollo ágil (UTEM, sección 302). Cubre las 12 historias de usuario del backlog (60 puntos, dos sprints).

| Rol | Qué hace en la app |
| --- | --- |
| Vecino | Reporta con foto y GPS, recibe avisos de corte o riesgo, sigue sus reportes, confirma reportes de otros y valida reparaciones. |
| Operador | Prioriza y asigna incidencias en un panel con mapa, despacha por zona crítica, registra turbidez y cloro, publica avisos y el resumen semanal. |
| Cuadrilla | Ve sus trabajos ordenados por prioridad, inicia la reparación y confirma el agua restablecida con nota y foto. |
| Municipio | Sigue el tablero de agua limpia (entrega, resultado e impacto), el historial por sector y los tiempos de reparación. |

## Cómo correrla

Requisito: [Node.js](https://nodejs.org) 22 LTS o más nuevo (también funciona con 20.19 o superior). No necesita instalar una base de datos: usa SQLite y se crea sola.

```bash
npm install        # instala dependencias (una vez)
npm run build      # compila la página
npm start          # abre http://localhost:3001
```

La primera vez se carga una comunidad de demostración con 8 semanas de historia.

Para desarrollar (recarga automática al guardar cambios):

```bash
npm run dev        # página en http://localhost:5173 y API en http://localhost:3001
```

Otros comandos:

| Comando | Para qué |
| --- | --- |
| `npm test` | Corre las 41 pruebas de aceptación de la API, agrupadas por historia de usuario. |
| `npm run seed` | Borra la base y vuelve a cargar la demostración (detén el servidor antes). |
| `npm run seed:vacio` | Deja solo sectores, cuentas del equipo, dos vecinos de prueba y puntos de agua, sin historia. Útil para el piloto real. |
| `npm run format` | Ordena el formato del código con Prettier. |

## Cuentas de demostración

Contraseña de todas: `fugacero123`. En la página de inicio hay botones para entrar con un clic.

| Rol | Correo | Qué mostrar |
| --- | --- | --- |
| Vecina (Los Aromos) | vecina@fugacero.cl | Reportar, seguimiento, validar la reparación de ayer, confirmar la fuga de su sector |
| Vecino (La Estación) | vecino@fugacero.cl | Recibe la alerta de calidad activa de su sector |
| Operadora | operador@fugacero.cl | Panel con una fuga fuera de plazo, zona crítica, alerta de calidad |
| Cuadrilla Norte | cuadrilla.norte@fugacero.cl | Un corte en reparación y una fuga asignada |
| Cuadrilla Oriente / Sur | cuadrilla.oriente@fugacero.cl, cuadrilla.sur@fugacero.cl | Otros trabajos |
| Municipio | municipio@fugacero.cl | Tablero de agua limpia, historial y métricas |

Los datos son ficticios: la comunidad «Valle Claro» no existe y las fotos son imágenes de demostración.

### Guion corto para la Sprint Review

1. Entrar como **Vecina**, tocar «Reportar un problema», elegir Fuga, subir una foto, marcar el lugar en el mapa y enviar (HU1).
2. Entrar como **Operadora**: el reporte aparece en el panel; fijar prioridad y asignarlo a la cuadrilla sugerida (HU3, HU7).
3. Entrar como **Cuadrilla** asignada: «Iniciar reparación» y luego «Agua restablecida» (HU4).
4. Volver como **Vecina**: la campana avisa que el agua volvió; confirmar que se solucionó (HU8).
5. Como **Operadora**, en Calidad del agua registrar turbidez 3 UNT y cloro 0,1 mg/L: se publica sola una alerta al sector (HU5, HU2). El mapa público la muestra sin iniciar sesión (HU6).
6. Entrar como **Municipio** y mostrar el tablero, el historial y los tiempos frente a la meta de 4 h (HU9, HU11, HU12). En Resumen semanal se publica el resumen a la comunidad (HU10).

La página `/historias` lista las 12 historias con un botón para abrir cada una.

## Historias de usuario y criterios de aceptación

Las historias HU1 a HU5 y HU12 usan el texto del informe. Para HU6 a HU11 el informe solo trae el título, así que se propuso una redacción en el mismo formato (márcalo así si la presentan). Cada criterio tiene una prueba automática en `server/tests/api.test.js`.

| HU | Historia | Pantalla | Criterios de aceptación |
| --- | --- | --- | --- |
| HU1 (5) | Como vecina, quiero reportar una fuga con foto y ubicación para que la reparen pronto. | Vecino › Reportar | Se elige tipo, foto y ubicación (GPS o tocando el mapa). Una fuga sin foto se rechaza. Un punto fuera de la comunidad se rechaza. El reporte queda «Reportada», con código FC-0000 y sector asignado. El operador recibe una notificación. Antes de enviar se muestran reportes iguales a menos de 150 m para confirmarlos en vez de duplicar. |
| HU2 (5) | Como vecino, quiero recibir un aviso de corte o riesgo para tomar precauciones a tiempo. | Vecino › Inicio y campana; Operador › Avisos | El operador publica cortes programados o imprevistos para un sector o toda la comunidad. Solo los vecinos del sector lo reciben. La campana consulta cada 30 s y puede mostrar una notificación del navegador. Al cerrar el aviso deja de verse. |
| HU3 (8) | Como operador, quiero ver las incidencias en un panel para decidir qué atender primero. | Operador › Panel de incidencias | Lista y mapa con filtros. Cada incidencia trae una prioridad sugerida explicada (tipo, magnitud, confirmaciones de vecinos, más de 4 h abierta). El operador fija la prioridad y queda en la línea de tiempo. Indicadores de sin asignar, fuera de plazo, en reparación y resueltas hoy. |
| HU4 (2) | Como cuadrilla, quiero confirmar el agua restablecida para cerrar la incidencia. | Cuadrilla › Mis trabajos | Solo la cuadrilla asignada puede iniciar y cerrar. Al confirmar, queda «Agua restablecida» con hora, nota y foto opcional, y se avisa a quien reportó y a quienes confirmaron. Si era un corte, se avisa al sector. |
| HU5 (5) | Como operador, quiero registrar turbidez y cloro para detectar riesgos de calidad. | Operador › Calidad del agua | Una medición fuera de los umbrales publica una alerta automática al sector y avisa al municipio. Cuando vuelve a la norma, la alerta se cierra y se informa la normalización. Gráficos del historial con las líneas de umbral. |
| HU6 (5) | Como vecino, quiero ver en un mapa público los puntos de agua seguros para saber dónde abastecerme sin riesgo. | `/mapa` (sin sesión) y Vecino › Mapa | Se ve sin iniciar sesión. Cada punto muestra su estado según la última medición (segura, precaución, no segura, sin datos). Incluye avisos vigentes y orden por cercanía con GPS. El operador agrega o retira puntos, como un camión aljibe. |
| HU7 (5) | Como operador, quiero asignar cuadrillas según la zona crítica para atender primero donde el riesgo es mayor. | Operador › Zonas críticas y Panel | Ranking de sectores con puntaje explicado (incidencias por prioridad, fuera de plazo, calidad en riesgo, cortes). Sugerencia de cuadrilla por cercanía y carga. Asignación de todos los pendientes de una zona con un botón. |
| HU8 (5) | Como vecino, quiero confirmar los reportes y validar las reparaciones de mi sector para que la información sea confiable. | Vecino › Mi sector y Mis reportes | Un vecino confirma un reporte una sola vez y no puede confirmar el propio; las confirmaciones suben la prioridad. Tras la reparación, los vecinos dicen si se solucionó; si persiste, el operador es avisado y puede reabrir (las validaciones anteriores dejan de contar). |
| HU9 (5) | Como municipio, quiero consultar el historial de incidencias por sector para identificar las zonas con problemas recurrentes. | Municipio u Operador › Historial | Filtros por fechas, sector, tipo y estado. Resumen por sector con mediana de atención, reportes por 1.000 habitantes y puntos reincidentes. Descarga en CSV. |
| HU10 (2) | Como vecino, quiero recibir un resumen semanal del estado del agua para estar informado de lo que pasa en mi comunidad. | `/resumen`, Vecino › Inicio, Operador › Resumen | Resumen por comunidad o sector con reportes, reparaciones, cumplimiento de la meta, calidad y próximos cortes, con texto para compartir por WhatsApp. Se publica a la comunidad una vez por semana (a mano o solo el lunes a las 08:00). |
| HU11 (5) | Como operador, quiero ver métricas de tiempo de reparación para saber si cumplimos la meta de atender las fugas en menos de 4 horas. | Operador o Municipio › Tiempos de reparación | Porcentaje de fugas atendidas en menos de 4 h, mediana, percentil 90, tiempo hasta asignar y en terreno; tendencia semanal con la meta; distribución por tramos; abiertas fuera de plazo; comparación por cuadrilla, sector y tipo. |
| HU12 (8) | Como municipio, quiero ver indicadores de la problemática de agua limpia para seguir su territorio. | Municipio › Tablero | Ordenado según la cadena de valor del informe: entrega, resultado (fugas en 4 h y agua perdida frente a la meta de 40 %) e impacto (calidad, población afectada, puntos seguros). Mapa y tabla por sector. El municipio ajusta metas y línea base. |

## Reglas y supuestos

- **Prioridad sugerida (HU3).** Corte y agua turbia: alta. Fuga grande: alta; mediana: media; pequeña: baja. Baja presión: media. Sube un nivel con 2 o más confirmaciones de vecinos y otro si lleva más de 4 h abierta.
- **Zona crítica (HU7).** Puntaje del sector = suma de sus incidencias abiertas (alta 3, media 2, baja 1) + 2 por cada una fuera de plazo + 5 si la calidad está en riesgo (2 si en precaución) + 3 por cada corte en curso. Crítico desde 8, alto desde 5.
- **Calidad del agua (HU5).** Umbrales por defecto según la NCh409/1: turbiedad hasta 2 UNT (riesgo sobre 4 UNT) y cloro libre residual entre 0,2 y 2,0 mg/L. Se ajustan en la app. Verifiquen la normativa vigente antes del piloto.
- **Agua perdida (HU12).** Estimación referencial: caudal según la magnitud de la fuga (2, 15 o 60 L/min) por el tiempo entre el reporte y el agua restablecida. La línea base supone que antes de FugaCero una fuga duraba 8 h. Ambos valores se editan en el tablero y deben reemplazarse con datos reales del piloto.
- **Tiempo de atención.** Desde el reporte del vecino hasta que la cuadrilla confirma el agua restablecida.

## Usar otra comunidad

1. Copia `.env.example` como `.env`.
2. Cambia `COMUNIDAD_NOMBRE`, `MAPA_CENTRO_LAT` y `MAPA_CENTRO_LNG` (cópialos desde Google Maps).
3. Corre `npm run seed` (con demostración) o `npm run seed:vacio` (sin historia).

Los seis sectores se dibujan como una grilla alrededor del centro. Para usar sectores reales, edita la lista `SECTORES` y la función `construirSectores` en `server/seed.js`.

Para mostrar el GPS en vivo durante la presentación, centra el mapa donde van a presentar: si la ubicación del celular queda fuera de la comunidad, la app pide marcar el punto en el mapa.

## Publicar en internet

Cualquier servicio que corra Node.js sirve (Render, Railway, Fly.io). En Render:

1. Sube el proyecto a GitHub.
2. Crea un «Web Service» con Build Command `npm install && npm run build` y Start Command `npm start`.
3. Agrega la variable `JWT_SECRET` con una clave larga.

Notas:

- El GPS del celular solo funciona en páginas con HTTPS (o en `localhost`). Al publicar en Render se obtiene HTTPS automáticamente. Si abres la app desde el celular con la IP del computador (`http://192.168…`), el GPS no funcionará; marca el lugar en el mapa.
- En los planes gratuitos el disco se borra al reiniciar: la base vuelve a la demostración. Para guardar datos de un piloto real, agrega un disco persistente y apunta `DB_FILE` y `UPLOADS_DIR` a él.

## Estructura

```
fugacero/
├── index.html, vite.config.js      Página (React + Vite)
├── src/
│   ├── App.jsx                     Rutas por rol
│   ├── estilos.css                 Sistema visual
│   ├── components/                 Mapa, gráficos, avisos, detalle de incidencia…
│   ├── lib/                        API, sesión, formatos, etiquetas
│   └── pages/
│       ├── vecino/                 Inicio, Reportar, Mis reportes, Mi sector
│       ├── operador/               Panel, Zonas, Calidad, Avisos, Puntos, Cuadrillas
│       ├── cuadrilla/              Mis trabajos
│       ├── municipio/              Tablero
│       └── comun/                  Historial, Métricas, Resumen
├── server/
│   ├── index.js, app.js            Servidor Express
│   ├── db.js                       Esquema SQLite (sql.js)
│   ├── seed.js                     Datos de demostración
│   ├── routes/                     API por tema
│   ├── lib/                        Reglas, métricas, avisos, autenticación
│   └── tests/api.test.js           Pruebas por historia de usuario
└── datos/                          Base de datos y fotos (se crea sola, no va a Git)
```

## API

Todas las rutas empiezan con `/api`. Las protegidas usan `Authorization: Bearer <token>`.

| Método y ruta | Rol | HU |
| --- | --- | --- |
| `POST /auth/login`, `POST /auth/registro`, `GET/PATCH /auth/yo` | todos | |
| `POST /incidencias` (multipart con `foto`) | vecino | HU1 |
| `GET /incidencias/cercanas`, `/mias`, `/mi-sector` | vecino | HU1, HU8 |
| `GET /incidencias`, `GET /incidencias/:id`, `GET /incidencias/exportar` | equipo | HU3, HU9 |
| `PATCH /incidencias/:id/prioridad`, `POST /:id/asignar`, `POST /incidencias/asignar-zona` | operador | HU3, HU7 |
| `POST /incidencias/:id/iniciar`, `POST /:id/resolver` | cuadrilla | HU4 |
| `POST /incidencias/:id/validar`, `POST /:id/reabrir`, `POST /:id/descartar` | vecino / operador | HU8 |
| `GET/POST /avisos`, `GET /avisos/vigentes`, `POST /avisos/:id/cerrar`, `GET /notificaciones` | varios | HU2 |
| `GET/POST /mediciones`, `GET /mediciones/estado` | operador | HU5 |
| `GET /publico/mapa`, `GET/POST/PATCH /puntos` | público / operador | HU6 |
| `GET /sectores/criticidad`, `GET /sectores/historial` | equipo | HU7, HU9 |
| `GET /resumen-semanal`, `POST /resumen-semanal/publicar` | público / operador | HU10 |
| `GET /metricas/reparacion`, `GET /metricas/tablero`, `PATCH /config/metas` | equipo / municipio | HU11, HU12 |

## Limitaciones conocidas

- Las notificaciones del navegador llegan mientras la app está abierta (en una pestaña). No hay notificaciones push con la app cerrada.
- El mapa necesita internet para cargar las calles (OpenStreetMap).
- No hay recuperación de contraseña ni administración de usuarios desde la app (salvo crear cuadrillas).
- Las fotos se guardan en el disco del servidor con nombres aleatorios.
- Fuera del alcance comprometido, como indica el informe: sensores automáticos, pagos, red social vecinal y app móvil nativa.

## Tecnologías

React 19, React Router, Leaflet con OpenStreetMap, Recharts, Node.js con Express 5, SQLite (sql.js, sin compilar módulos nativos), JWT y bcrypt. Tipografía Atkinson Hyperlegible Next, pensada para la legibilidad.
