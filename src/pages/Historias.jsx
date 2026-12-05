// Las 12 historias de usuario del backlog y dónde se ven en la app (útil para la Sprint Review).
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTitulo } from '../lib/config.jsx';
import { Marca } from '../components/Shells.jsx';

export const HISTORIAS = [
  {
    hu: 1,
    sprint: 1,
    puntos: 5,
    titulo: 'Reportar fuga con foto y GPS',
    texto: 'Como vecina, quiero reportar una fuga con foto y ubicación para que la reparen pronto.',
    donde: 'Vecino › Reportar',
    ruta: '/vecino/reportar',
  },
  {
    hu: 2,
    sprint: 1,
    puntos: 5,
    titulo: 'Aviso web de corte o riesgo',
    texto: 'Como vecino, quiero recibir un aviso de corte o riesgo para tomar precauciones a tiempo.',
    donde: 'Vecino › Inicio y campana; Operador › Avisos a vecinos',
    ruta: '/vecino',
  },
  {
    hu: 3,
    sprint: 1,
    puntos: 8,
    titulo: 'Panel técnico de incidencias',
    texto: 'Como operador, quiero ver las incidencias en un panel para decidir qué atender primero.',
    donde: 'Operador › Panel de incidencias',
    ruta: '/operador',
  },
  {
    hu: 4,
    sprint: 1,
    puntos: 2,
    titulo: 'Confirmar agua restablecida',
    texto: 'Como cuadrilla, quiero confirmar el agua restablecida para cerrar la incidencia.',
    donde: 'Cuadrilla › Mis trabajos',
    ruta: '/cuadrilla',
  },
  {
    hu: 5,
    sprint: 1,
    puntos: 5,
    titulo: 'Registro de turbidez y cloro',
    texto: 'Como operador, quiero registrar turbidez y cloro para detectar riesgos de calidad.',
    donde: 'Operador › Calidad del agua',
    ruta: '/operador/calidad',
  },
  {
    hu: 6,
    sprint: 1,
    puntos: 5,
    titulo: 'Mapa público de puntos seguros',
    texto: 'Como vecino, quiero ver en un mapa público los puntos de agua seguros para saber dónde abastecerme sin riesgo.',
    donde: 'Mapa público (sin sesión) y Vecino › Mapa',
    ruta: '/mapa',
    propuesta: true,
  },
  {
    hu: 7,
    sprint: 2,
    puntos: 5,
    titulo: 'Asignación por zona crítica',
    texto: 'Como operador, quiero asignar cuadrillas según la zona crítica para atender primero donde el riesgo es mayor.',
    donde: 'Operador › Zonas críticas y Panel',
    ruta: '/operador/zonas',
    propuesta: true,
  },
  {
    hu: 8,
    sprint: 2,
    puntos: 5,
    titulo: 'Validación comunitaria',
    texto:
      'Como vecino, quiero confirmar los reportes y validar las reparaciones de mi sector para que la información sea confiable.',
    donde: 'Vecino › Mi sector y Mis reportes',
    ruta: '/vecino/sector',
    propuesta: true,
  },
  {
    hu: 9,
    sprint: 2,
    puntos: 5,
    titulo: 'Historial de incidencias por sector',
    texto:
      'Como municipio, quiero consultar el historial de incidencias por sector para identificar las zonas con problemas recurrentes.',
    donde: 'Municipio u Operador › Historial por sector',
    ruta: '/municipio/historial',
    propuesta: true,
  },
  {
    hu: 10,
    sprint: 2,
    puntos: 2,
    titulo: 'Resumen semanal a la comunidad',
    texto:
      'Como vecino, quiero recibir un resumen semanal del estado del agua para estar informado de lo que pasa en mi comunidad.',
    donde: 'Resumen semanal público, Vecino › Inicio y Operador › Resumen semanal',
    ruta: '/resumen',
    propuesta: true,
  },
  {
    hu: 11,
    sprint: 2,
    puntos: 5,
    titulo: 'Métricas de tiempo de reparación',
    texto:
      'Como operador, quiero ver métricas de tiempo de reparación para saber si cumplimos la meta de atender las fugas en menos de 4 horas.',
    donde: 'Operador o Municipio › Tiempos de reparación',
    ruta: '/operador/metricas',
    propuesta: true,
  },
  {
    hu: 12,
    sprint: 2,
    puntos: 8,
    titulo: 'Tablero municipal de agua limpia',
    texto: 'Como municipio, quiero ver indicadores de la problemática de agua limpia para seguir su territorio.',
    donde: 'Municipio › Tablero de agua limpia',
    ruta: '/municipio',
  },
];

export default function Historias() {
  useTitulo('Historias de usuario');
  const total = HISTORIAS.reduce((s, h) => s + h.puntos, 0);
  return (
    <div className="app-movil" style={{ gridTemplateRows: 'auto 1fr' }}>
      <header className="barra-superior">
        <Link to="/" className="boton boton-fantasma boton-icono" aria-label="Volver al inicio">
          <ArrowLeft size={22} />
        </Link>
        <Link to="/" style={{ textDecoration: 'none' }}>
          <Marca />
        </Link>
      </header>
      <main className="contenido-movil" style={{ maxWidth: 980, paddingBottom: '2rem' }}>
        <div className="titulo-pagina">
          <h1>Historias de usuario</h1>
          <p>
            El backlog de FugaCero: {HISTORIAS.length} historias y {total} puntos en dos sprints. Cada una indica en qué pantalla
            se puede probar.
          </p>
        </div>
        {[1, 2].map((sprint) => (
          <section key={sprint} className="seccion">
            <div className="seccion-cabeza">
              <h2>Sprint {sprint}</h2>
              <p>{sprint === 1 ? '17 al 30 de noviembre de 2026' : '1 al 14 de diciembre de 2026'}</p>
            </div>
            <div className="hu-lista">
              {HISTORIAS.filter((h) => h.sprint === sprint).map((h) => (
                <article key={h.hu} className="hu">
                  <span className="hu-codigo">HU{h.hu}</span>
                  <div className="filas" style={{ gap: '0.2rem' }}>
                    <strong>{h.titulo}</strong>
                    <p>{h.texto}</p>
                    <span className="mini secundario">
                      {h.puntos} puntos. Dónde verla: {h.donde}
                      {h.propuesta ? '. Redacción propuesta a partir del título del backlog.' : '.'}
                    </span>
                  </div>
                  <Link className="boton" to={h.ruta}>
                    Abrir
                  </Link>
                </article>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
